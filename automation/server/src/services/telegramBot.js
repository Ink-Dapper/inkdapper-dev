import crypto from 'crypto';
import { CodCheck, ContentPost, Conversation, JobState, Ticket } from '../models/index.js';
import { getSettings, updateSettings, telegramConnectCode } from './settings.js';
import { tgApi, tgDownload, chunkText, inlineKeyboard } from './telegram.js';
import { aiAvailable, transcribeAudio } from './ai.js';
import { runAgent } from './agent.js';
import { sendOwnerReply } from './support.js';
import { escapeHtml } from './emailTemplate.js';
import { store, startOfDayIST } from '../store/index.js';
import { buildDailyReport } from '../automations/dailyReport.js';
import { nextSlot } from '../automations/instagramAutopost.js';
import { getAutomationState, runScheduled } from '../engine.js';

/**
 * Two-way Telegram assistant for the store owner (long polling — works on any
 * server, no webhook or public URL needed).
 *
 *  • Ask anything in English / Tamil / Tanglish, by text or VOICE NOTE
 *    → AI agent answers from live store data.
 *  • Send a photo → AI looks at it (e.g. "write a caption for this").
 *  • Buttons on alerts: approve Instagram posts, send AI support replies.
 *  • Commands work even without OpenAI: /today /pending /posts /tickets /report /trends
 *
 * Only the owner's chat (and extra chat ids from Integrations) get answers.
 */

const STATE_ID = 'sys:telegram-bot';
const MEMORY = 16;
const status = { state: 'stopped', detail: '', username: '', since: null };
let started = false;

export const telegramBotStatus = () => ({ ...status });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 12);
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const fmtTime = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

const allowedChats = (settings) =>
  new Set([settings.telegram.chatId, ...String(settings.telegram.extraChatIds || '').split(/[\s,]+/)].map((x) => String(x || '').trim()).filter(Boolean));

// ── sending helpers ─────────────────────────────────────────────────────────
const say = async (token, chatId, text, { html = false, buttons } = {}) => {
  const parts = chunkText(text);
  for (let i = 0; i < parts.length; i++) {
    await tgApi(token, 'sendMessage', {
      chat_id: chatId,
      text: parts[i] || '…',
      ...(html ? { parse_mode: 'HTML' } : {}),
      disable_web_page_preview: true,
      ...(i === parts.length - 1 && buttons ? { reply_markup: inlineKeyboard(buttons) } : {}),
    });
  }
};

const typing = (token, chatId) => tgApi(token, 'sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});

// ── commands (no AI needed) ─────────────────────────────────────────────────
const HELP = (brand) =>
  `<b>${escapeHtml(brand)} Autopilot assistant</b>\n\n` +
  'Ask me anything about your store — type or send a 🎙 voice note in English, Tamil or Tanglish:\n' +
  '• "Indha vaaram sales epdi?"\n• "Show today\'s COD orders"\n• "Order 3F9A21 status enna?"\n• "Which product sells most this month?"\n\n' +
  'Send a 📷 photo with a question, e.g. "write an Instagram caption for this".\n\n' +
  '<b>Commands</b>\n/today — today\'s sales\n/pending — things waiting for you\n/posts — Instagram drafts to approve\n/tickets — open customer chats\n/report — yesterday\'s full report\n/trends — run Trend Radar now\n/reset — clear chat memory';

const todayText = async () => {
  const from = startOfDayIST(Date.now());
  const s = await store.salesSummary(from, Date.now());
  return (
    `📊 <b>Today so far</b>\nOrders: <b>${s.orders}</b> · Revenue: <b>${inr(s.revenue)}</b>\nCOD ${s.cod} · Prepaid ${s.prepaid} · AOV ${inr(s.avgOrderValue)}\nNew signups: ${s.newUsers}` +
    (s.topProducts.length ? `\nTop: ${s.topProducts.slice(0, 3).map((p) => `${escapeHtml(p.name)} ×${p.qty}`).join(', ')}` : '')
  );
};

const pendingText = async () => {
  const [cod, tickets, drafts] = await Promise.all([
    CodCheck.countDocuments({ status: { $in: ['pending', 'no_response'] } }),
    Ticket.countDocuments({ status: 'open' }),
    ContentPost.countDocuments({ status: 'draft' }),
  ]);
  const urgent = await Ticket.countDocuments({ status: 'open', priority: { $in: ['high', 'urgent'] } });
  return `⏳ <b>Waiting for you</b>\n• COD orders not confirmed: <b>${cod}</b>\n• Open customer chats: <b>${tickets}</b>${urgent ? ` (${urgent} urgent/high)` : ''}\n• Instagram drafts to approve: <b>${drafts}</b>\n\n/posts · /tickets`;
};

const sendPosts = async (token, chatId) => {
  const posts = await ContentPost.find({ status: 'draft' }).sort({ createdAt: -1 }).limit(5).lean();
  if (!posts.length) return say(token, chatId, '📸 No Instagram drafts waiting. New products and Trend Radar ideas will show up here.');
  for (const p of posts) {
    await say(token, chatId, `📸 <b>${escapeHtml(p.productName || 'Instagram post')}</b>\n\n${escapeHtml(String(p.caption).slice(0, 900))}`, {
      html: true,
      buttons: [[{ text: '✅ Approve & schedule', data: `ig:ok:${p._id}` }, { text: '🗑 Reject', data: `ig:no:${p._id}` }]],
    });
  }
};

const sendTickets = async (token, chatId) => {
  const RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
  const list = (await Ticket.find({ status: 'open' }).sort({ lastMessageAt: -1 }).limit(30).lean())
    .sort((a, b) => (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2))
    .slice(0, 6);
  if (!list.length) return say(token, chatId, '💬 No open customer chats. 🎉');
  for (const t of list) {
    const last = [...t.messages].reverse().find((m) => m.role === 'customer')?.text || '';
    const canSend = Boolean(t.draftReply) && ['email', 'whatsapp'].includes(t.channel);
    await say(
      token,
      chatId,
      `💬 <b>${escapeHtml(t.name || t.from)}</b> · ${t.channel} · ${t.priority}\n<i>${escapeHtml(t.summary || '')}</i>\n“${escapeHtml(last.slice(0, 400))}”${
        t.draftReply ? `\n\n🤖 ${escapeHtml(t.draftReply.slice(0, 800))}` : ''
      }`,
      { html: true, buttons: [[...(canSend ? [{ text: '✅ Send reply', data: `tk:send:${t._id}` }] : []), { text: '✔️ Resolved', data: `tk:done:${t._id}` }]] }
    );
  }
};

// ── AI conversation ─────────────────────────────────────────────────────────
const askAgent = async (token, chatId, text, images = []) => {
  if (!(await aiAvailable())) {
    return say(token, chatId, 'Connect OpenAI in Autopilot → Integrations to chat with me. Commands already work: /today /pending /posts /tickets /report');
  }
  await typing(token, chatId);
  const convId = `telegram:${chatId}`;
  const conv = (await Conversation.findById(convId).lean()) || { messages: [] };
  const result = await runAgent({ persona: 'owner', history: conv.messages || [], input: { text, images } });
  const reply = result.reply || 'Sorry, I could not answer that. Try asking in a different way.';
  const messages = [...(conv.messages || []), { role: 'user', content: images.length ? `[photo] ${text}` : text }, { role: 'assistant', content: reply }].slice(-MEMORY);
  await Conversation.updateOne({ _id: convId }, { messages }, { upsert: true });
  await say(token, chatId, reply);
};

// ── callbacks (inline buttons) ──────────────────────────────────────────────
const handleCallback = async (token, cb, settings) => {
  const chatId = String(cb.message?.chat?.id || '');
  const answer = (text) => tgApi(token, 'answerCallbackQuery', { callback_query_id: cb.id, text: text.slice(0, 190) }).catch(() => {});
  if (!allowedChats(settings).has(chatId)) return answer('Not allowed');

  const [kind, action, id] = String(cb.data || '').split(':');
  const clearButtons = () => tgApi(token, 'editMessageReplyMarkup', { chat_id: chatId, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});

  try {
    if (kind === 'ig') {
      const post = await ContentPost.findById(id);
      if (!post) return answer('Post not found');
      if (!['draft', 'failed'].includes(post.status)) {
        await clearButtons();
        return answer(`Already ${post.status}`);
      }
      if (action === 'ok') {
        const st = await getAutomationState('instagram_autopost');
        post.scheduledAt = await nextSlot(st.config.postHour);
        post.status = 'scheduled';
        post.error = '';
        await post.save();
        await clearButtons();
        await answer('Scheduled ✅');
        return say(token, chatId, `✅ Scheduled for ${fmtTime(post.scheduledAt)}${settings.general.dryRun ? ' (test mode: it will be simulated)' : ''}`);
      }
      if (action === 'no') {
        await post.deleteOne();
        await clearButtons();
        return answer('Rejected 🗑');
      }
    }
    if (kind === 'tk') {
      const ticket = await Ticket.findById(id);
      if (!ticket) return answer('Chat not found');
      if (action === 'done') {
        ticket.status = 'resolved';
        ticket.unread = false;
        await ticket.save();
        await clearButtons();
        return answer('Marked resolved ✔️');
      }
      if (action === 'send') {
        const r = await sendOwnerReply(ticket._id, '', { useDraft: true });
        if (r.status === 'none') {
          await clearButtons();
          return answer('No draft to send (already replied?)');
        }
        await clearButtons();
        await answer(r.status === 'failed' ? 'Failed ❌' : 'Sent ✅');
        return say(token, chatId, `Reply to ${ticket.name || ticket.from}: ${r.status}${r.status === 'simulated' ? ' (test mode)' : ''}${r.reason ? ` — ${r.reason}` : ''}`);
      }
    }
    return answer('Unknown action');
  } catch (err) {
    return answer(`Error: ${err.message}`);
  }
};

// ── messages ────────────────────────────────────────────────────────────────
const strangerReplies = new Map();

const handleMessage = async (token, msg, settings) => {
  const chatId = String(msg.chat?.id || '');
  const text = String(msg.text || msg.caption || '').trim();
  const allowed = allowedChats(settings);

  // Linking the owner's chat: /connect <code shown in Integrations>
  const connect = text.match(/^\/connect(?:@\w+)?\s+(\d{6})$/i);
  if (connect) {
    if (connect[1] !== telegramConnectCode(settings.telegram.botToken)) return say(token, chatId, '❌ Wrong code. Copy the code from Autopilot → Integrations → Telegram.');
    if (!settings.telegram.chatId) await updateSettings({ telegram: { chatId, enabled: true } });
    else if (!allowed.has(chatId)) {
      await updateSettings({ telegram: { extraChatIds: [settings.telegram.extraChatIds, chatId].filter(Boolean).join(',') } });
    }
    return say(token, chatId, `✅ Connected! This chat now gets ${settings.general.brandName} alerts and can ask me anything.\n\nSend /help to see what I can do.`);
  }

  if (!allowed.has(chatId)) {
    const last = strangerReplies.get(chatId) || 0;
    if (Date.now() - last > 3600000) {
      strangerReplies.set(chatId, Date.now());
      await say(token, chatId, `This is the private assistant of ${settings.general.brandName}. If you are the owner, send the /connect code shown in Autopilot → Integrations → Telegram.`);
    }
    return;
  }

  const cmd = text.match(/^\/(\w+)(?:@\w+)?/)?.[1]?.toLowerCase();
  if (cmd) {
    if (cmd === 'start' || cmd === 'help') return say(token, chatId, HELP(settings.general.brandName), { html: true });
    if (cmd === 'today') return say(token, chatId, await todayText(), { html: true });
    if (cmd === 'pending') return say(token, chatId, await pendingText(), { html: true });
    if (cmd === 'posts') return sendPosts(token, chatId);
    if (cmd === 'tickets') return sendTickets(token, chatId);
    if (cmd === 'report') {
      await typing(token, chatId);
      const r = await buildDailyReport({ aiInsights: await aiAvailable() });
      return say(token, chatId, r.text, { html: true });
    }
    if (cmd === 'trends') {
      await say(token, chatId, '🔎 Researching what is trending… I will send the report here in a minute or two.');
      runScheduled('trend_radar', { manual: true }).catch((err) => say(token, chatId, `Trend Radar failed: ${err.message}`).catch(() => {}));
      return;
    }
    if (cmd === 'reset') {
      await Conversation.deleteOne({ _id: `telegram:${chatId}` });
      return say(token, chatId, '🧹 Memory cleared.');
    }
    return say(token, chatId, 'Unknown command. Send /help');
  }

  // Voice note / audio → text
  const audio = msg.voice || msg.audio;
  if (audio) {
    if (!(await aiAvailable())) return say(token, chatId, 'Connect OpenAI in Integrations so I can understand voice notes.');
    await typing(token, chatId);
    const { buffer } = await tgDownload(token, audio.file_id);
    const heard = await transcribeAudio(buffer, msg.voice ? 'voice.ogg' : audio.file_name || 'audio.mp3');
    if (!heard) return say(token, chatId, "I couldn't hear anything in that voice note. Please try again.");
    await say(token, chatId, `🎙 <i>${escapeHtml(heard)}</i>`, { html: true });
    return askAgent(token, chatId, heard);
  }

  // Photo → vision
  if (msg.photo?.length) {
    const best = msg.photo[msg.photo.length - 1];
    const { buffer } = await tgDownload(token, best.file_id);
    return askAgent(token, chatId, text || 'Describe this image and how I could use it for my store.', [`data:image/jpeg;base64,${buffer.toString('base64')}`]);
  }

  if (text) return askAgent(token, chatId, text);
};

// ── polling loop ────────────────────────────────────────────────────────────
const loop = async () => {
  let offset = 0;
  let currentToken = '';
  for (;;) {
    let settings;
    try {
      settings = await getSettings();
    } catch {
      await sleep(10000);
      continue;
    }
    const { botToken, assistant } = settings.telegram;
    if (!botToken || assistant === false) {
      Object.assign(status, { state: botToken ? 'off' : 'not configured', detail: '', username: '' });
      currentToken = '';
      await sleep(15000);
      continue;
    }

    if (botToken !== currentToken) {
      currentToken = botToken;
      const saved = (await JobState.findById(STATE_ID).lean())?.data;
      offset = saved?.token === tokenHash(botToken) ? saved.offset || 0 : 0;
      try {
        const me = await tgApi(botToken, 'getMe');
        Object.assign(status, { username: me.username || '', since: new Date() });
      } catch (err) {
        Object.assign(status, { state: 'error', detail: err.message });
        if (err.code === 401 || err.code === 404) {
          await sleep(60000);
          currentToken = '';
          continue;
        }
      }
    }

    try {
      const updates = await tgApi(botToken, 'getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, { timeoutMs: 40000 });
      Object.assign(status, { state: 'running', detail: '' });
      for (const u of updates || []) {
        offset = u.update_id + 1;
        await JobState.updateOne({ _id: STATE_ID }, { data: { token: tokenHash(botToken), offset } }, { upsert: true });
        const fresh = await getSettings();
        try {
          if (u.callback_query) await handleCallback(botToken, u.callback_query, fresh);
          else if (u.message) await handleMessage(botToken, u.message, fresh);
        } catch (err) {
          console.error('[telegram-bot] update failed:', err.message);
          const chat = u.message?.chat?.id;
          if (chat && allowedChats(fresh).has(String(chat))) await say(botToken, chat, `⚠️ ${err.message}`).catch(() => {});
        }
      }
    } catch (err) {
      if (err.code === 409) {
        // A webhook is set on this bot (e.g. an n8n Telegram trigger) — don't fight it
        Object.assign(status, { state: 'conflict', detail: 'Another program is reading this bot (a webhook such as an n8n Telegram trigger, or Autopilot running on another computer with the same token). Alerts still work; two-way chat retries every 5 minutes.' });
        await sleep(300000);
      } else if (err.code === 401 || err.code === 404) {
        Object.assign(status, { state: 'error', detail: 'Bot token is invalid' });
        currentToken = '';
        await sleep(60000);
      } else {
        Object.assign(status, { state: 'retrying', detail: err.message });
        await sleep(10000);
      }
    }
  }
};

export const startTelegramBot = () => {
  if (started) return;
  started = true;
  status.state = 'starting';
  loop().catch((err) => {
    started = false;
    console.error('[telegram-bot] stopped:', err);
  });
};

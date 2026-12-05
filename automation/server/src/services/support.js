import crypto from 'crypto';
import { InboundKey, OptOut, Ticket } from '../models/index.js';
import { getSettings } from './settings.js';
import { send, notifyOwner, normalizePhone, normalizeEmail, whatsappCloudReady } from './channels.js';
import { aiAvailable, completeJson } from './ai.js';
import { runAgent } from './agent.js';
import { emailLayout, escapeHtml, textToHtml } from './emailTemplate.js';
import { store } from '../store/index.js';
import { config } from '../config.js';

/**
 * AI customer support: every inbound customer message (WhatsApp, email, or any
 * channel relayed by n8n) becomes a ticket. The AI triages it, writes a reply
 * with live order/product data, and either sends it (auto), keeps it as a
 * draft for approval, or hands over to the owner.
 */

const AUTOMATION = 'support';
const MODES = ['auto', 'draft', 'off'];
const STOP_WORDS = /^\s*(stop|unsubscribe|stop all|optout|opt out)\s*[.!]*\s*$/i;
const START_WORDS = /^\s*(start|subscribe|unstop)\s*[.!]*\s*$/i;

export const SUPPORT_CATEGORIES = ['order_status', 'product', 'size', 'payment', 'return_exchange', 'complaint', 'bulk', 'custom_design', 'other'];

const normalizeFrom = (channel, from, settings) => {
  if (channel === 'whatsapp') return normalizePhone(from, settings.whatsapp.countryCode);
  if (channel === 'email') return normalizeEmail(from);
  return String(from || '').trim().slice(0, 120);
};

export const replyModeFor = (settings, channel) => {
  const raw = channel === 'email' ? settings.support.emailReplies : channel === 'whatsapp' ? settings.support.whatsappReplies : 'auto';
  return MODES.includes(raw) ? raw : 'draft';
};

/** Conversation → agent history + the newest customer text (all customer messages since the last reply). */
const splitConversation = (ticket) => {
  const msgs = ticket.messages.filter((m) => m.role !== 'note' && m.text);
  let lastReply = -1;
  msgs.forEach((m, i) => {
    if (m.role !== 'customer' && ['sent', 'simulated', 'relay'].includes(m.status)) lastReply = i;
  });
  const history = msgs
    .slice(0, lastReply + 1)
    .filter((m) => m.role === 'customer' || ['sent', 'simulated', 'relay'].includes(m.status))
    .map((m) => ({ role: m.role === 'customer' ? 'user' : 'assistant', content: m.text }));
  const pending = msgs.slice(lastReply + 1).filter((m) => m.role === 'customer').map((m) => m.text);
  return { history, input: pending.join('\n') };
};

const triage = async (ticket, text) =>
  completeJson({
    system:
      'Classify a customer support message for an Indian t-shirt store. Return {"category": one of ' +
      JSON.stringify(SUPPORT_CATEGORIES) +
      ', "priority": "low"|"normal"|"high"|"urgent", "sentiment": "positive"|"neutral"|"negative"|"angry", "language": e.g. "English"|"Tamil"|"Tanglish"|"Hindi", ' +
      '"summary": max 18 words in English, "needsHuman": true when it is a complaint, damaged/wrong item, refund, cancellation, payment problem, legal threat, or explicitly asks for a person}. ' +
      'urgent = angry customer, payment taken but no order, or public-escalation threat. high = complaint or refund. low = thanks / small talk.',
    prompt: `Channel: ${ticket.channel}\nSubject: ${ticket.subject || '-'}\nEarlier summary: ${ticket.summary || '-'}\nNew message:\n${text.slice(0, 3000)}`,
    maxTokens: 200,
    temperature: 0,
  });

/**
 * One conversation is handled at a time per customer (single-process scheduler),
 * so quick double messages, webhook retries and owner replies never race.
 */
const locks = new Map();
const withLock = async (key, fn) => {
  const prev = locks.get(key) || Promise.resolve();
  let release;
  const mine = new Promise((r) => (release = r));
  const chain = prev.then(() => mine);
  locks.set(key, chain);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chain) locks.delete(key);
  }
};
const lockKey = (ticket) => `${ticket.channel}:${ticket.from}`;

/** Dedupe key: one AI reply per customer message; identical owner replies within a minute are sent once (double taps). */
const replyKey = (ticket, role, text, inboundId) =>
  role === 'ai' && inboundId
    ? `${AUTOMATION}:${ticket._id}:in:${inboundId}`
    : `${AUTOMATION}:${ticket._id}:${role}:${crypto.createHash('sha1').update(text).digest('hex').slice(0, 12)}:${Math.floor(Date.now() / 60000)}`;

/**
 * Send a reply on the ticket's channel. Returns { status } —
 * sent | simulated | failed | skipped | relay (the caller, e.g. n8n, delivers it).
 */
export const deliverReply = async (ticket, text, { role = 'ai', allowRelay = false, inboundId = '' } = {}) => {
  const settings = await getSettings();
  const dedupeKey = replyKey(ticket, role, text, inboundId);
  let result;

  if (ticket.channel === 'email') {
    const subject = ticket.subject ? (/^re:/i.test(ticket.subject) ? ticket.subject : `Re: ${ticket.subject}`) : `Your message to ${settings.general.brandName}`;
    result = await send({
      channel: 'email',
      category: 'transactional',
      automation: AUTOMATION,
      to: ticket.from,
      customerName: ticket.name,
      dedupeKey,
      meta: { ticketId: String(ticket._id) },
      email: {
        subject,
        html: emailLayout({ brand: settings.general.brandName, bodyHtml: textToHtml(text) }),
        inReplyTo: ticket.email?.messageId || undefined,
        references: [ticket.email?.references, ticket.email?.messageId].filter(Boolean).join(' ') || undefined,
      },
    });
  } else if (ticket.channel === 'whatsapp' && whatsappCloudReady(settings)) {
    result = await send({
      channel: 'whatsapp',
      category: 'transactional',
      automation: AUTOMATION,
      to: ticket.from,
      customerName: ticket.name,
      dedupeKey,
      meta: { ticketId: String(ticket._id) },
      whatsapp: { text },
    });
  } else if (allowRelay) {
    result = { status: 'relay' };
  } else {
    const err = new Error(
      ticket.channel === 'whatsapp'
        ? 'WhatsApp Cloud API is not connected, so Autopilot cannot send free-text WhatsApp replies. Use "Open in WhatsApp" or connect it in Integrations.'
        : `Replies on ${ticket.channel} are delivered by your n8n workflow — reply there.`
    );
    err.status = 400;
    throw err;
  }

  ticket.messages.push({ role, text, status: result.status });
  ticket.lastMessageAt = new Date();
  if (['sent', 'simulated', 'relay'].includes(result.status)) {
    ticket.draftReply = '';
    if (ticket.status === 'open') ticket.status = 'waiting';
  }
  await ticket.save();
  return result;
};

const ownerAlert = async (ticket, { draft, reason }) => {
  const settings = await getSettings();
  const icon = { urgent: '🚨', high: '⚠️' }[ticket.priority] || '💬';
  const last = [...ticket.messages].reverse().find((m) => m.role === 'customer')?.text || '';
  const lines = [
    `${icon} <b>Support · ${escapeHtml(ticket.channel)}</b> — ${escapeHtml(ticket.name || ticket.from)}`,
    `${escapeHtml(ticket.category)} · ${escapeHtml(ticket.priority)} · ${escapeHtml(ticket.sentiment)}`,
    ticket.summary ? `<i>${escapeHtml(ticket.summary)}</i>` : '',
    `\n“${escapeHtml(last.slice(0, 500))}”`,
    reason ? `\nHandover: ${escapeHtml(reason)}` : '',
    draft ? `\n🤖 <b>Suggested reply:</b>\n${escapeHtml(draft.slice(0, 1200))}` : '',
  ].filter(Boolean);
  const buttons = [
    [
      ...(draft && (ticket.channel === 'email' || (ticket.channel === 'whatsapp' && whatsappCloudReady(settings))) ? [{ text: '✅ Send reply', data: `tk:send:${ticket._id}` }] : []),
      { text: '✔️ Resolved', data: `tk:done:${ticket._id}` },
    ],
    ...(ticket.channel === 'whatsapp' ? [[{ text: 'Open chat in WhatsApp', url: `https://wa.me/${ticket.from}${draft ? `?text=${encodeURIComponent(draft.slice(0, 1500))}` : ''}` }]] : []),
    [{ text: 'Open Support Inbox', url: `${config.publicUrl}/inbox?ticket=${ticket._id}` }],
  ];
  return notifyOwner(lines.join('\n'), {
    automation: AUTOMATION,
    dedupeKey: `${AUTOMATION}:alert:${ticket._id}:${ticket.messages.length}`,
    buttons: config.publicUrl.startsWith('https://') ? buttons : buttons.map((row) => row.filter((b) => !b.url || b.url.startsWith('https://wa.me'))).filter((r) => r.length),
  });
};

/**
 * Handle one inbound customer message.
 * @returns { ticketId, reply, delivery, mode, needsHuman, duplicate }
 */
export const handleInbound = async ({
  channel,
  from,
  name = '',
  text = '',
  media = '',
  images = [],
  subject = '',
  externalId = '',
  email = null,
  source = '',
  modeOverride,
  emitEvent,
}) => {
  const settings = await getSettings();
  const who = normalizeFrom(channel, from, settings);
  if (!who) {
    const err = new Error(`Invalid ${channel === 'email' ? 'email address' : channel === 'whatsapp' ? 'phone number' : 'sender'}`);
    err.status = 400;
    throw err;
  }

  // Providers retry webhooks — process each message only once
  if (externalId) {
    try {
      await InboundKey.create({ _id: `${channel}:${externalId}` });
    } catch (err) {
      if (err?.code === 11000) return { duplicate: true };
      throw err;
    }
  }

  return withLock(`${channel}:${who}`, () =>
    processInbound({ channel, who, name, text, media, images, subject, externalId, email, source, modeOverride, emitEvent, settings })
  );
};

const processInbound = async ({ channel, who, name, text, media, images, subject, externalId, email, source, modeOverride, emitEvent, settings }) => {
  const body = String(text || '').trim().slice(0, 8000);
  let ticket = await Ticket.findOne({ channel, from: who, status: { $ne: 'resolved' } }).sort({ lastMessageAt: -1 });
  const isNew = !ticket;
  if (!ticket) {
    const user = await store.findUserByContact(channel === 'email' ? { email: who } : channel === 'whatsapp' ? { phone: who } : {}).catch(() => null);
    ticket = new Ticket({ channel, from: who, name: name || user?.name || '', subject: subject.slice(0, 300), source });
  }
  if (name && !ticket.name) ticket.name = name;
  if (subject && !ticket.subject) ticket.subject = subject.slice(0, 300);
  if (email?.messageId) ticket.email = { messageId: email.messageId, references: email.references || '' };
  ticket.messages.push({ role: 'customer', text: body || (media ? `[${media}]` : ''), media, externalId });
  const inboundId = String(ticket.messages[ticket.messages.length - 1]._id);
  ticket.lastMessageAt = new Date();
  ticket.unread = true;
  if (ticket.status === 'waiting') ticket.status = 'open';
  await ticket.save();

  // STOP / START keywords (marketing opt-out) — no AI needed
  if (STOP_WORDS.test(body) || START_WORDS.test(body)) {
    const stop = STOP_WORDS.test(body);
    if (stop) await OptOut.updateOne({ identifier: who, channel: 'all' }, { $setOnInsert: { reason: `${channel} reply STOP` } }, { upsert: true });
    else await OptOut.deleteMany({ identifier: who });
    const reply = stop
      ? `You won't receive offers from ${settings.general.brandName} any more. Order updates will still reach you. Reply START to subscribe again.`
      : `Welcome back! You'll receive offers from ${settings.general.brandName} again.`;
    ticket.status = 'resolved';
    ticket.category = 'other';
    ticket.summary = stop ? 'Opted out of marketing messages' : 'Opted back in to marketing';
    await ticket.save();
    const delivery = await deliverReply(ticket, reply, { allowRelay: true, inboundId }).catch((err) => ({ status: 'failed', reason: err.message }));
    return { ticketId: String(ticket._id), reply, delivery: delivery.status, mode: 'auto', needsHuman: false };
  }

  let mode = modeOverride && MODES.includes(modeOverride) ? modeOverride : replyModeFor(settings, channel);
  if (!settings.support.enabled) mode = 'off';

  const aiOn = await aiAvailable();
  if (mode === 'off' || !aiOn) {
    if (isNew) await ownerAlert(ticket, { reason: aiOn ? '' : 'AI is not connected — reply manually' }).catch(() => {});
    emitEvent?.('support.message', { ticketId: String(ticket._id), channel, from: who, name: ticket.name, text: body, isNew });
    return { ticketId: String(ticket._id), reply: '', delivery: 'none', mode, needsHuman: true };
  }

  // Abuse / loop protection
  const hourAgo = Date.now() - 3600000;
  const recentAi = ticket.messages.filter((m) => m.role === 'ai' && new Date(m.at).getTime() > hourAgo).length;
  if (recentAi >= (Number(settings.support.maxAiRepliesPerHour) || 20)) mode = 'draft';

  const { history, input } = splitConversation(ticket);
  const identity = {
    channel,
    name: ticket.name,
    phone: channel === 'whatsapp' ? who : '',
    email: channel === 'email' ? who : '',
  };

  const [tri, agent] = await Promise.all([
    triage(ticket, input || body).catch(() => null),
    runAgent({ persona: 'customer', history, input: { text: input || body || 'The customer sent an attachment.', images }, identity }),
  ]);

  if (tri) {
    if (SUPPORT_CATEGORIES.includes(tri.category)) ticket.category = tri.category;
    if (['low', 'normal', 'high', 'urgent'].includes(tri.priority)) ticket.priority = tri.priority;
    if (tri.sentiment) ticket.sentiment = String(tri.sentiment).slice(0, 20);
    if (tri.language) ticket.language = String(tri.language).slice(0, 20);
    if (tri.summary) ticket.summary = String(tri.summary).slice(0, 200);
  }
  const handover = agent.actions.handover;
  if (handover?.urgent) ticket.priority = 'urgent';
  const needsHuman = Boolean(tri?.needsHuman || handover);
  ticket.needsHuman = ticket.needsHuman || needsHuman;
  if (agent.actions.leadId) ticket.category = 'bulk';

  const reply = agent.reply;
  let delivery = 'none';
  if (reply && mode === 'auto') {
    const r = await deliverReply(ticket, reply, { allowRelay: true, inboundId }).catch((err) => ({ status: 'failed', reason: err.message }));
    delivery = r.status;
    if (delivery === 'failed' || delivery === 'skipped') {
      ticket.draftReply = reply;
      await ticket.save();
    }
  } else {
    ticket.draftReply = reply;
    await ticket.save();
  }

  const alert = isNew || needsHuman || mode === 'draft' || ['high', 'urgent'].includes(ticket.priority) || delivery === 'failed';
  if (alert) {
    await ownerAlert(ticket, { draft: mode === 'auto' && delivery !== 'failed' ? '' : reply, reason: handover?.reason }).catch(() => {});
  }
  emitEvent?.('support.message', {
    ticketId: String(ticket._id),
    channel,
    from: who,
    name: ticket.name,
    text: body,
    reply,
    mode,
    delivery,
    priority: ticket.priority,
    category: ticket.category,
    needsHuman,
    isNew,
  });

  return { ticketId: String(ticket._id), reply, delivery, mode, needsHuman };
};

/**
 * Owner reply from the dashboard or Telegram. Loads the latest version of the
 * conversation under the per-customer lock. useDraft = send the current AI draft.
 */
export const sendOwnerReply = async (ticketId, text, { useDraft = false, resolve = false } = {}) => {
  const first = await Ticket.findById(ticketId).select('channel from').lean();
  if (!first) {
    const err = new Error('Conversation not found');
    err.status = 404;
    throw err;
  }
  return withLock(lockKey(first), async () => {
    const ticket = await Ticket.findById(ticketId);
    const body = String((useDraft ? ticket.draftReply : text) || '').trim();
    if (!body) return { status: 'none', ticket };
    const r = await deliverReply(ticket, body.slice(0, 5000), { role: 'owner' });
    if (resolve && r.status !== 'failed') {
      ticket.status = 'resolved';
      await ticket.save();
    }
    return { ...r, ticket };
  });
};

/** Re-write the AI draft for a ticket (dashboard "Regenerate"). */
export const regenerateDraft = async (ticketId, instruction = '') => {
  const first = await Ticket.findById(ticketId).select('channel from').lean();
  if (!first) {
    const err = new Error('Conversation not found');
    err.status = 404;
    throw err;
  }
  return withLock(lockKey(first), () => writeDraft(ticketId, instruction));
};

const writeDraft = async (ticketId, instruction) => {
  const ticket = await Ticket.findById(ticketId);
  const { history, input } = splitConversation(ticket);
  const lastCustomer = [...ticket.messages].reverse().find((m) => m.role === 'customer')?.text || '';
  const agent = await runAgent({
    persona: 'customer',
    history,
    input: { text: `${input || lastCustomer}${instruction ? `\n\n[Instruction from the store owner for this reply, do not quote it: ${instruction}]` : ''}` },
    identity: { channel: ticket.channel, name: ticket.name, phone: ticket.channel === 'whatsapp' ? ticket.from : '', email: ticket.channel === 'email' ? ticket.from : '' },
  });
  ticket.draftReply = agent.reply;
  await ticket.save();
  return ticket;
};

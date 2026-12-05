import express from 'express';
import { ah, HttpError } from '../middleware.js';
import { ContentPost, Insight, JobState, Ticket } from '../models/index.js';
import { handleInbound, sendOwnerReply, regenerateDraft, SUPPORT_CATEGORIES } from '../services/support.js';
import { runAgent } from '../services/agent.js';
import { generateCaption } from '../services/ai.js';
import { testEmailInbox } from '../services/emailInbox.js';
import { telegramBotStatus } from '../services/telegramBot.js';
import { getSettings, telegramConnectCode, whatsappVerifyToken, imapHostFor } from '../services/settings.js';
import { whatsappCloudReady } from '../services/channels.js';
import { emitInternal, runScheduled } from '../engine.js';
import { store, firstImage, escapeRegex } from '../store/index.js';
import { config } from '../config.js';

/** Support inbox, Trend Radar insights, owner agent chat, assistant status. Mounted under /api/app (session). */
const router = express.Router();

// ── Support inbox ───────────────────────────────────────────────────────────
const ticketListItem = (t) => {
  const last = t.messages?.[t.messages.length - 1];
  return {
    _id: t._id,
    channel: t.channel,
    from: t.from,
    name: t.name,
    subject: t.subject,
    status: t.status,
    priority: t.priority,
    category: t.category,
    sentiment: t.sentiment,
    summary: t.summary,
    needsHuman: t.needsHuman,
    unread: t.unread,
    hasDraft: Boolean(t.draftReply),
    lastMessageAt: t.lastMessageAt,
    lastText: String(last?.text || '').slice(0, 160),
    lastRole: last?.role,
    count: t.messages?.length || 0,
  };
};

router.get(
  '/tickets',
  ah(async (req, res) => {
    const { status = 'open', channel, q } = req.query;
    const filter = {};
    if (status !== 'all') filter.status = status === 'open' ? { $in: ['open', 'waiting'] } : status;
    if (channel) filter.channel = channel;
    if (q) {
      const rx = { $regex: escapeRegex(String(q).slice(0, 80)), $options: 'i' };
      filter.$or = [{ name: rx }, { from: rx }, { subject: rx }, { summary: rx }];
    }
    const [items, counts] = await Promise.all([
      Ticket.find(filter).sort({ lastMessageAt: -1 }).limit(200).lean(),
      Ticket.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);
    const settings = await getSettings();
    res.json({
      success: true,
      items: items.map(ticketListItem),
      counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
      canSend: { email: Boolean(settings.email.user && settings.email.pass), whatsapp: whatsappCloudReady(settings) },
    });
  })
);

router.get(
  '/tickets/:id',
  ah(async (req, res) => {
    const t = await Ticket.findByIdAndUpdate(req.params.id, { unread: false }, { new: true }).lean();
    if (!t) throw new HttpError(404, 'Conversation not found');
    res.json({ success: true, ticket: t });
  })
);

router.patch(
  '/tickets/:id',
  ah(async (req, res) => {
    const b = req.body || {};
    const update = {};
    if (['open', 'waiting', 'resolved'].includes(b.status)) update.status = b.status;
    if (['low', 'normal', 'high', 'urgent'].includes(b.priority)) update.priority = b.priority;
    if (SUPPORT_CATEGORIES.includes(b.category)) update.category = b.category;
    if (typeof b.draftReply === 'string') update.draftReply = b.draftReply.slice(0, 5000);
    if (typeof b.needsHuman === 'boolean') update.needsHuman = b.needsHuman;
    const t = await Ticket.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
    if (!t) throw new HttpError(404, 'Conversation not found');
    res.json({ success: true, ticket: t });
  })
);

router.post(
  '/tickets/:id/reply',
  ah(async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) throw new HttpError(400, 'Write a reply first');
    const r = await sendOwnerReply(req.params.id, text, { resolve: Boolean(req.body?.resolve) });
    if (r.status === 'failed') throw new HttpError(400, `Sending failed: ${r.reason || 'see Activity log'}`);
    res.json({ success: true, delivery: r.status, ticket: r.ticket.toObject() });
  })
);

router.post(
  '/tickets/:id/regenerate',
  ah(async (req, res) => {
    const t = await regenerateDraft(req.params.id, String(req.body?.instruction || '').slice(0, 500));
    res.json({ success: true, ticket: t.toObject() });
  })
);

router.post(
  '/tickets/:id/note',
  ah(async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) throw new HttpError(400, 'Write a note');
    const t = await Ticket.findByIdAndUpdate(req.params.id, { $push: { messages: { role: 'note', text: text.slice(0, 2000) } } }, { new: true }).lean();
    if (!t) throw new HttpError(404, 'Conversation not found');
    res.json({ success: true, ticket: t });
  })
);

router.delete(
  '/tickets/:id',
  ah(async (req, res) => {
    await Ticket.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  })
);

/** Try the support agent from the dashboard (respects test mode like a real message). */
router.post(
  '/support/simulate',
  ah(async (req, res) => {
    const b = req.body || {};
    const channel = ['whatsapp', 'email', 'instagram', 'website'].includes(b.channel) ? b.channel : 'whatsapp';
    if (!String(b.text || '').trim()) throw new HttpError(400, 'Type the customer message');
    if (!b.from) throw new HttpError(400, channel === 'email' ? 'Enter the customer email' : 'Enter the customer phone / handle');
    const r = await handleInbound({
      channel,
      from: b.from,
      name: b.name || '',
      text: b.text,
      subject: b.subject || (channel === 'email' ? 'Question' : ''),
      source: 'test',
      emitEvent: emitInternal,
    });
    res.json({ success: true, ...r });
  })
);

// ── Trend Radar insights ────────────────────────────────────────────────────
router.get(
  '/insights',
  ah(async (req, res) => {
    const [items, job] = await Promise.all([
      Insight.find({}).sort({ createdAt: -1 }).limit(20).lean(),
      JobState.findById('auto:trend_radar').lean(),
    ]);
    res.json({ success: true, items, running: runningResearch, lastRun: job ? { at: job.lastRunAt, note: job.lastNote, error: job.lastError } : null });
  })
);

let runningResearch = false;
router.post(
  '/insights/run',
  ah(async (req, res) => {
    if (runningResearch) return res.json({ success: true, started: false, message: 'Already researching…' });
    runningResearch = true;
    runScheduled('trend_radar', { manual: true })
      .catch((err) => console.error('[trends] run failed:', err.message))
      .finally(() => (runningResearch = false));
    res.json({ success: true, started: true });
  })
);

router.post(
  '/insights/:id/draft',
  ah(async (req, res) => {
    const insight = await Insight.findById(req.params.id);
    if (!insight) throw new HttpError(404, 'Report not found');
    const idx = Number(req.body?.index);
    const t = insight.items?.[idx];
    if (!t) throw new HttpError(400, 'Trend not found');
    const product = await store.getProduct(req.body?.productId || t.product?.id);
    if (!product) throw new HttpError(400, 'Choose a product for this idea');
    const imageUrl = firstImage(product);
    if (!imageUrl) throw new HttpError(400, 'This product has no image');
    const caption = await generateCaption({
      product,
      tone: 'hype',
      language: req.body?.language || 'english',
      extra: `Tie this post to a current trend: "${t.title}" — ${t.postIdea}. Start with: "${t.hook}". Hashtags to include: ${(t.hashtags || []).join(' ')}`,
    });
    const post = await ContentPost.create({ productId: String(product._id), productName: product.name, imageUrl, caption, status: 'draft', source: 'trend' });
    const items = [...insight.items];
    items[idx] = { ...t, postId: String(post._id), product: { id: String(product._id), name: product.name } };
    insight.items = items;
    insight.postIds = [...(insight.postIds || []), String(post._id)];
    insight.markModified('items');
    await insight.save();
    res.json({ success: true, post, insight });
  })
);

router.delete(
  '/insights/:id',
  ah(async (req, res) => {
    await Insight.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  })
);

// ── Owner agent ("Ask your store") ──────────────────────────────────────────
router.post(
  '/agent/chat',
  ah(async (req, res) => {
    const message = String(req.body?.message || '').trim();
    if (!message) throw new HttpError(400, 'Ask a question');
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
    const r = await runAgent({ persona: 'owner', history, input: { text: message.slice(0, 4000) } });
    res.json({ success: true, reply: r.reply || 'Sorry, I could not answer that — try rephrasing.', tools: r.tools });
  })
);

// ── AI assistants status (Integrations / Inbox pages) ──────────────────────
router.get(
  '/assistant/status',
  ah(async (req, res) => {
    const settings = await getSettings({ fresh: true });
    const inbox = await JobState.findById('sys:email-inbox').lean();
    res.json({
      success: true,
      telegram: { ...telegramBotStatus(), connectCode: settings.telegram.botToken ? telegramConnectCode(settings.telegram.botToken) : '', chatLinked: Boolean(settings.telegram.chatId) },
      whatsapp: {
        webhookUrl: `${config.publicUrl}/hooks/whatsapp`,
        verifyToken: whatsappVerifyToken(),
        cloudConnected: whatsappCloudReady(settings),
        publicReady: config.publicUrl.startsWith('https://'),
      },
      email: {
        inbox: settings.support.emailInbox,
        address: settings.email.user,
        imapHost: imapHostFor(settings),
        lastRunAt: inbox?.lastRunAt,
        lastNote: inbox?.lastNote ? String(inbox.lastNote).replace(/^"|"$/g, '') : '',
        lastError: inbox?.lastError || '',
      },
    });
  })
);

router.post(
  '/settings/test-inbox',
  ah(async (req, res) => {
    try {
      res.json({ success: true, message: await testEmailInbox() });
    } catch (err) {
      throw new HttpError(400, err.message);
    }
  })
);

export default router;

import express from 'express';
import { ah, HttpError, requireApiKey } from '../middleware.js';
import { send } from '../services/channels.js';
import { ingestEvent } from '../engine.js';
import { EVENT_TYPES } from '../automations/index.js';
import { store } from '../store/index.js';
import { autopilotStats } from '../services/metrics.js';
import { Insight, Lead, Ticket, Conversation } from '../models/index.js';
import { handleInbound } from '../services/support.js';
import { runAgent } from '../services/agent.js';
import { emitInternal } from '../engine.js';

/**
 * Public automation API for n8n / Zapier / Make.
 * Auth: header `x-api-key: <key from Integrations → n8n>`.
 * All sends go through the same safety rails (dry-run, opt-outs, quiet hours, caps, dedupe).
 */
const router = express.Router();
router.use(requireApiKey);

router.get('/ping', (req, res) => res.json({ success: true, service: 'inkdapper-autopilot', time: new Date() }));

/** Send a message. Body: { channel, to, category, dedupeKey, whatsapp:{campaignName,params}, email:{subject,html}, telegram:{text} } */
router.post(
  '/messages',
  ah(async (req, res) => {
    const b = req.body || {};
    if (!['whatsapp', 'email', 'telegram'].includes(b.channel)) throw new HttpError(400, 'channel must be whatsapp, email or telegram');
    const result = await send({
      channel: b.channel,
      to: b.to,
      category: ['transactional', 'marketing', 'internal'].includes(b.category) ? b.category : 'marketing',
      automation: `n8n${b.workflow ? `:${String(b.workflow).slice(0, 40)}` : ''}`,
      customerName: b.customerName,
      dedupeKey: b.dedupeKey ? `n8n:${b.dedupeKey}` : undefined,
      whatsapp: b.whatsapp,
      email: b.email,
      telegram: b.telegram,
    });
    res.json({ success: true, ...result });
  })
);

/** Inject an event as if it came from the store (triggers Autopilot automations). */
router.post(
  '/events',
  ah(async (req, res) => {
    const { type, payload } = req.body || {};
    if (!EVENT_TYPES[type]) throw new HttpError(400, `type must be one of: ${Object.keys(EVENT_TYPES).join(', ')}`);
    const e = await ingestEvent({ type, payload, source: 'api' });
    res.json({ success: true, id: e._id });
  })
);

/** Audience export. ?type=buyers|no_orders|inactive|all_customers|newsletter&inactiveDays=60 */
router.get(
  '/audience',
  ah(async (req, res) => {
    const list = await store.audience({ type: req.query.type || 'buyers', inactiveDays: Number(req.query.inactiveDays) || 60 });
    res.json({ success: true, count: list.length, items: list.slice(0, Number(req.query.limit) || 1000) });
  })
);

router.get(
  '/stats',
  ah(async (req, res) => {
    const days = Math.min(365, Number(req.query.days) || 1);
    const to = Date.now();
    const from = to - days * 86400000;
    const [sales, autopilot] = await Promise.all([store.salesSummary(from, to), autopilotStats(new Date(from), new Date(to))]);
    res.json({ success: true, days, sales, autopilot });
  })
);

/** Create a lead from any source (Instagram DM, website form, …). */
router.post(
  '/leads',
  ah(async (req, res) => {
    const b = req.body || {};
    if (!b.name || !b.phone) throw new HttpError(400, 'name and phone are required');
    const lead = await Lead.create({
      name: b.name,
      phone: b.phone,
      email: b.email,
      organization: b.organization,
      quantity: Number(b.quantity) || 0,
      productType: b.productType,
      message: b.message,
      source: String(b.source || 'n8n').slice(0, 40),
    });
    res.json({ success: true, id: lead._id });
  })
);

/**
 * Customer message from any channel (Instagram DM, website chat, Discord, Slack…) → AI support agent.
 * Body: { channel, from, name, text, subject, messageId, imageUrl, mode: auto|draft|off }
 * Returns { reply, ticketId, delivery, needsHuman } — for channels Autopilot cannot send to
 * (delivery = "relay"), your n8n workflow sends `reply` back to the customer.
 */
router.post(
  '/inbox',
  ah(async (req, res) => {
    const b = req.body || {};
    const channel = String(b.channel || 'other').toLowerCase().slice(0, 20);
    if (!b.from) throw new HttpError(400, 'from is required (phone, email or user handle)');
    if (!String(b.text || '').trim() && !b.imageUrl) throw new HttpError(400, 'text or imageUrl is required');
    const r = await handleInbound({
      channel,
      from: b.from,
      name: b.name || '',
      text: b.text || '',
      subject: b.subject || '',
      images: String(b.imageUrl || '').startsWith('https://') ? [String(b.imageUrl)] : [],
      media: b.imageUrl ? 'image' : '',
      externalId: b.messageId ? String(b.messageId).slice(0, 200) : '',
      source: 'n8n',
      modeOverride: b.mode,
      emitEvent: emitInternal,
    });
    res.json({ success: true, ...r });
  })
);

/** Ask the owner assistant (live store data). Body: { message, thread } — thread keeps memory. */
router.post(
  '/agent',
  ah(async (req, res) => {
    const message = String(req.body?.message || '').trim();
    if (!message) throw new HttpError(400, 'message is required');
    const thread = req.body?.thread ? `api:${String(req.body.thread).slice(0, 80)}` : '';
    const conv = thread ? (await Conversation.findById(thread).lean()) || { messages: [] } : { messages: [] };
    const r = await runAgent({ persona: 'owner', history: conv.messages, input: { text: message.slice(0, 4000) } });
    if (thread) {
      const messages = [...conv.messages, { role: 'user', content: message }, { role: 'assistant', content: r.reply }].slice(-16);
      await Conversation.updateOne({ _id: thread }, { messages }, { upsert: true });
    }
    res.json({ success: true, reply: r.reply, tools: r.tools });
  })
);

router.get(
  '/tickets',
  ah(async (req, res) => {
    const status = ['open', 'waiting', 'resolved'].includes(req.query.status) ? req.query.status : 'open';
    const items = await Ticket.find({ status: status === 'open' ? { $in: ['open', 'waiting'] } : status }).sort({ lastMessageAt: -1 }).limit(Math.min(100, Number(req.query.limit) || 50)).select('-messages').lean();
    res.json({ success: true, count: items.length, items });
  })
);

router.get(
  '/insights',
  ah(async (req, res) => {
    const items = await Insight.find({}).sort({ createdAt: -1 }).limit(Math.min(20, Number(req.query.limit) || 5)).lean();
    res.json({ success: true, items });
  })
);

export default router;

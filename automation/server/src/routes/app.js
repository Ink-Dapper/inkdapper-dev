import express from 'express';
import { ah, HttpError } from '../middleware.js';
import { Automation, CodCheck, Enrollment, Event, JobState, Message, OptOut } from '../models/index.js';
import { complete } from '../services/ai.js';
import { AUTOMATIONS, EVENT_TYPES, INTERNAL_EVENT_TYPES } from '../automations/index.js';
import { WA_TEMPLATES } from '../automations/templates.js';
import { getAutomationState, updateAutomation, runScheduled } from '../engine.js';
import { store, escapeRegex } from '../store/index.js';
import { autopilotStats, messageSeries } from '../services/metrics.js';
import { getPublicSettings, updateSettings, ensureApiKey, getSettings } from '../services/settings.js';
import { testChannel, normalizeEmail, normalizePhone } from '../services/channels.js';
import { testInstagram } from '../services/instagram.js';
import { buildDailyReport } from '../automations/dailyReport.js';
import { config } from '../config.js';
import { dbStatus } from '../db.js';

const router = express.Router();
const DAY = 86400000;

// ── Dashboard ───────────────────────────────────────────────────────────────
router.get(
  '/dashboard',
  ah(async (req, res) => {
    const now = Date.now();
    const [sales30, salesPrev30, series, ap30, ap7, msgSeries, counts, states, recent, settings, lastStoreEvent] = await Promise.all([
      store.salesSummary(now - 30 * DAY, now),
      store.salesSummary(now - 60 * DAY, now - 30 * DAY),
      store.dailySeries(30),
      autopilotStats(new Date(now - 30 * DAY), new Date(now)),
      autopilotStats(new Date(now - 7 * DAY), new Date(now)),
      messageSeries(14),
      store.counts(),
      Automation.find({}).select('key enabled').lean(),
      Message.find({ status: { $ne: 'pending' } }).sort({ createdAt: -1 }).limit(8).lean(),
      getSettings(),
      Event.findOne({ source: 'store' }).sort({ createdAt: -1 }).select('createdAt type').lean(),
    ]);
    const enabled = states.filter((s) => s.enabled).length;

    // Coupons referenced by switched-on automations must exist and be usable
    const enabledKeys = new Set(states.filter((s) => s.enabled).map((s) => s.key));
    const couponProblems = [];
    for (const def of AUTOMATIONS.filter((d) => enabledKeys.has(d.key))) {
      const st = await getAutomationState(def.key);
      for (const f of def.fields.filter((x) => /coupon/i.test(x.key))) {
        const cs = await store.couponStatus(st.config[f.key]);
        if (cs && !cs.usable) couponProblems.push(`${cs.code}: ${cs.problem}`);
      }
    }

    const checklist = [
      { key: 'events', label: 'Store is sending events to Autopilot', done: Boolean(lastStoreEvent), help: 'Restart the store backend — it connects to Autopilot automatically (same server, port 4100)' },
      { key: 'whatsapp', label: 'WhatsApp (AiSensy) connected', done: settings.whatsapp.enabled && Boolean(settings.whatsapp.apiKey) },
      { key: 'email', label: 'Email (SMTP) connected', done: settings.email.enabled && Boolean(settings.email.user && settings.email.pass) },
      { key: 'telegram', label: 'Telegram owner alerts connected', done: settings.telegram.enabled && Boolean(settings.telegram.botToken && settings.telegram.chatId) },
      { key: 'openai', label: 'OpenAI key added (AI captions, quotes, insights)', done: Boolean(settings.openai.apiKey) },
      { key: 'automation', label: 'At least one automation switched on', done: enabled > 0 },
      {
        key: 'coupons',
        label: 'Coupons used in messages exist in the store',
        done: enabled > 0 && !couponProblems.length,
        help: couponProblems.length ? `${[...new Set(couponProblems)].join(' · ')} — run: node backend/scripts/createAutopilotCoupons.js` : '',
      },
      { key: 'live', label: 'Test mode switched off (going live)', done: !settings.general.dryRun },
    ];

    res.json({
      success: true,
      store: { last30: sales30, prev30: salesPrev30, series, counts, lastEvent: lastStoreEvent },
      autopilot: { last30: ap30, last7: ap7, series: msgSeries, enabled, total: AUTOMATIONS.length },
      recent,
      checklist,
      dryRun: settings.general.dryRun,
    });
  })
);

// ── Automations ─────────────────────────────────────────────────────────────
const describe = async (def) => {
  const state = await getAutomationState(def.key);
  const job = await JobState.findById(`auto:${def.key}`).lean();
  const since = new Date(Date.now() - 30 * DAY);
  const [sent, conv] = await Promise.all([
    Message.countDocuments({ automation: def.key, status: { $in: ['sent', 'simulated'] }, createdAt: { $gte: since } }),
    Enrollment.aggregate([
      { $match: { automation: def.key, status: 'converted', convertedAt: { $gte: since } } },
      { $group: { _id: null, n: { $sum: 1 }, revenue: { $sum: '$revenue' } } },
    ]),
  ]);
  // Check every coupon the automation will put in its messages
  const couponChecks = {};
  for (const f of def.fields.filter((x) => /coupon/i.test(x.key))) {
    const st = await store.couponStatus(state.config[f.key]);
    if (st) couponChecks[f.key] = st;
  }
  return {
    key: def.key,
    name: def.name,
    couponChecks,
    waTemplates: WA_TEMPLATES[def.key] || {},
    description: def.description,
    category: def.category,
    impact: def.impact,
    icon: def.icon,
    channels: def.channels,
    events: def.events,
    scheduled: Boolean(def.onSchedule),
    schedule: def.schedule ? def.schedule(state.config) : null,
    fields: def.fields,
    defaults: def.defaults,
    enabled: state.enabled,
    config: state.config,
    stats: {
      ...state.stats,
      sent30: sent,
      conversions30: conv[0]?.n || 0,
      revenue30: Math.round(conv[0]?.revenue || 0),
      lastNote: job?.lastNote || '',
      lastJobError: job?.lastError || '',
    },
  };
};

router.get(
  '/automations',
  ah(async (req, res) => {
    res.json({ success: true, automations: await Promise.all(AUTOMATIONS.map(describe)), eventTypes: EVENT_TYPES });
  })
);

router.get(
  '/automations/:key',
  ah(async (req, res) => {
    const def = AUTOMATIONS.find((a) => a.key === req.params.key);
    if (!def) throw new HttpError(404, 'Automation not found');
    const messages = await Message.find({ automation: def.key, status: { $ne: 'pending' } }).sort({ createdAt: -1 }).limit(25).lean();
    res.json({ success: true, automation: await describe(def), messages });
  })
);

router.patch(
  '/automations/:key',
  ah(async (req, res) => {
    await updateAutomation(req.params.key, req.body || {});
    const def = AUTOMATIONS.find((a) => a.key === req.params.key);
    res.json({ success: true, automation: await describe(def) });
  })
);

router.post(
  '/automations/:key/run',
  ah(async (req, res) => {
    const result = await runScheduled(req.params.key, { manual: true });
    res.json({ success: true, result });
  })
);

// ── Activity ────────────────────────────────────────────────────────────────
router.get(
  '/messages',
  ah(async (req, res) => {
    const { channel, status, automation, q, page = 1 } = req.query;
    const filter = { status: { $ne: 'pending' } };
    if (channel) filter.channel = channel;
    if (status) filter.status = status;
    if (automation) filter.automation = automation;
    if (q) {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter.$or = [{ to: rx }, { customerName: rx }, { title: rx }];
    }
    const limit = 50;
    const skip = (Math.max(1, Number(page)) - 1) * limit;
    const [items, total] = await Promise.all([
      Message.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Message.countDocuments(filter),
    ]);
    res.json({ success: true, items, total, page: Number(page), pages: Math.ceil(total / limit) });
  })
);

router.get(
  '/events',
  ah(async (req, res) => {
    const { type, page = 1 } = req.query;
    const filter = type ? { type } : {};
    const limit = 50;
    const skip = (Math.max(1, Number(page)) - 1) * limit;
    const [items, total] = await Promise.all([
      Event.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Event.countDocuments(filter),
    ]);
    res.json({ success: true, items, total, page: Number(page), pages: Math.ceil(total / limit), eventTypes: { ...EVENT_TYPES, ...INTERNAL_EVENT_TYPES } });
  })
);

// ── COD checks ──────────────────────────────────────────────────────────────
router.get(
  '/cod',
  ah(async (req, res) => {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const [items, counts] = await Promise.all([
      CodCheck.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
      CodCheck.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);
    res.json({
      success: true,
      items: items.map(({ token, ...rest }) => ({ ...rest, link: `${config.publicUrl}/c/${token}` })),
      counts: Object.fromEntries(counts.map((c) => [c._id, c.n])),
    });
  })
);

router.patch(
  '/cod/:id',
  ah(async (req, res) => {
    const { status } = req.body || {};
    if (!['pending', 'confirmed', 'cancelled', 'no_response'].includes(status)) throw new HttpError(400, 'Invalid status');
    const item = await CodCheck.findByIdAndUpdate(req.params.id, { status, respondedAt: new Date() }, { new: true });
    if (!item) throw new HttpError(404, 'Not found');
    res.json({ success: true });
  })
);

// ── Settings & integrations ─────────────────────────────────────────────────
router.get(
  '/settings',
  ah(async (req, res) => {
    await ensureApiKey();
    const pub = await getPublicSettings();
    const full = await getSettings();
    res.json({
      success: true,
      ...pub,
      apiKey: full.api.key,
      endpoints: {
        publicUrl: config.publicUrl,
        ingest: `${config.publicUrl}/api/events/ingest`,
        v1: `${config.publicUrl}/api/v1`,
        storeApi: config.storeApiUrl,
      },
    });
  })
);

router.patch(
  '/settings',
  ah(async (req, res) => {
    const patch = { ...(req.body || {}) };
    delete patch.api; // API key only via the rotate endpoint
    await updateSettings(patch);
    res.json({ success: true, ...(await getPublicSettings()) });
  })
);

router.post(
  '/settings/rotate-api-key',
  ah(async (req, res) => {
    res.json({ success: true, apiKey: await ensureApiKey({ rotate: true }) });
  })
);

router.post(
  '/settings/test/:channel',
  ah(async (req, res) => {
    const { target, campaignName } = req.body || {};
    const ch = req.params.channel;
    try {
      let message;
      if (ch === 'instagram') message = await testInstagram();
      else if (ch === 'openai') {
        message = `OpenAI connected: “${(await complete({ prompt: 'Reply with exactly: Autopilot AI is ready', maxTokens: 20, temperature: 0 })).slice(0, 80)}”`;
      } else if (ch === 'n8n') {
        const s = await getSettings({ fresh: true });
        if (!s.n8n.webhookUrl) throw new Error('Add the n8n webhook URL first');
        const r = await fetch(s.n8n.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'autopilot.test', payload: { hello: 'from Ink Dapper Autopilot' }, sentAt: new Date().toISOString() }),
          signal: AbortSignal.timeout(10000),
        });
        if (!r.ok) throw new Error(`n8n responded ${r.status}`);
        message = 'n8n webhook received the test event';
      } else message = await testChannel(ch, target, campaignName);
      res.json({ success: true, message });
    } catch (err) {
      res.status(400).json({ success: false, message: err.message });
    }
  })
);

router.get(
  '/status',
  ah(async (req, res) => {
    let storeApi = 'unreachable';
    try {
      const r = await fetch(`${config.storeApiUrl}/api/test`, { signal: AbortSignal.timeout(4000) });
      storeApi = r.ok ? 'ok' : `error ${r.status}`;
    } catch {
      /* unreachable */
    }
    const [jobs, lastEvent, events24h] = await Promise.all([
      JobState.find({}).lean(),
      Event.findOne({ source: 'store' }).sort({ createdAt: -1 }).lean(),
      Event.countDocuments({ source: 'store', createdAt: { $gte: new Date(Date.now() - DAY) } }),
    ]);
    res.json({ success: true, db: dbStatus(), storeApi, jobs, lastStoreEvent: lastEvent?.createdAt || null, events24h, serverTime: new Date() });
  })
);

router.get(
  '/report/preview',
  ah(async (req, res) => {
    const report = await buildDailyReport({ aiInsights: false });
    res.json({ success: true, ...report });
  })
);

// ── Opt-outs ────────────────────────────────────────────────────────────────
router.get(
  '/optouts',
  ah(async (req, res) => res.json({ success: true, items: await OptOut.find({}).sort({ createdAt: -1 }).limit(500).lean() }))
);

router.post(
  '/optouts',
  ah(async (req, res) => {
    const raw = String(req.body?.identifier || '').trim();
    const s = await getSettings();
    const identifier = raw.includes('@') ? normalizeEmail(raw) : normalizePhone(raw, s.whatsapp.countryCode);
    if (!identifier) throw new HttpError(400, 'Enter a valid email or phone number');
    await OptOut.updateOne({ identifier, channel: 'all' }, { $setOnInsert: { reason: 'added by admin' } }, { upsert: true });
    res.json({ success: true });
  })
);

router.delete(
  '/optouts/:id',
  ah(async (req, res) => {
    await OptOut.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  })
);

export default router;

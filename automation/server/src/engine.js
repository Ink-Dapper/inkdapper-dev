import { Automation, Event, JobState } from './models/index.js';
import { AUTOMATIONS, getDefinition } from './automations/index.js';
import { getSettings } from './services/settings.js';
import { signOutgoing } from './services/tokens.js';
import { runCampaigns } from './services/campaigns.js';
import { publishDuePosts } from './services/instagram.js';
import { pollEmailInbox } from './services/emailInbox.js';
import { istHour, startOfDayIST } from './store/index.js';

// ── automation state ────────────────────────────────────────────────────────
export const getAutomationState = async (key) => {
  const def = getDefinition(key);
  if (!def) return null;
  const doc = await Automation.findOne({ key }).lean();
  return { def, enabled: Boolean(doc?.enabled), config: { ...def.defaults, ...(doc?.config || {}) }, stats: doc?.stats || {} };
};

export const updateAutomation = async (key, { enabled, config }) => {
  const def = getDefinition(key);
  if (!def) throw new Error('Unknown automation');
  const update = {};
  if (typeof enabled === 'boolean') update.enabled = enabled;
  if (config && typeof config === 'object') {
    const clean = {};
    for (const f of def.fields) {
      if (!(f.key in config)) continue;
      let v = config[f.key];
      if (f.type === 'number') {
        v = Number(v);
        if (!Number.isFinite(v)) continue;
        if (f.min != null) v = Math.max(f.min, v);
        if (f.max != null) v = Math.min(f.max, v);
      } else if (f.type === 'boolean') v = Boolean(v);
      else if (f.type === 'select') {
        const opt = f.options.find((o) => String(o.value) === String(v));
        if (!opt) continue;
        v = opt.value;
      } else v = String(v ?? '').trim().slice(0, 4000);
      clean[f.key] = v;
    }
    const existing = (await Automation.findOne({ key }).lean())?.config || {};
    update.config = { ...existing, ...clean };
  }
  await Automation.updateOne({ key }, { $set: update }, { upsert: true });
  return getAutomationState(key);
};

const recordRun = async (key, { error, note, durationMs }) => {
  await Automation.updateOne(
    { key },
    {
      $inc: { 'stats.runs': 1 },
      $set: { 'stats.lastRunAt': new Date(), ...(error ? { 'stats.lastError': error, 'stats.lastErrorAt': new Date() } : {}) },
    },
    { upsert: true }
  );
  await JobState.updateOne(
    { _id: `auto:${key}` },
    { lastRunAt: new Date(), lastDurationMs: durationMs, lastNote: note || '', lastError: error || '' },
    { upsert: true }
  );
};

// ── events ──────────────────────────────────────────────────────────────────
let queue = Promise.resolve();

/** Persist an event and process it in the background (sequentially). */
export const ingestEvent = async ({ type, payload = {}, source = 'store', occurredAt }) => {
  const event = await Event.create({ type, payload, source, occurredAt: occurredAt ? new Date(occurredAt) : new Date() });
  queue = queue.then(() => processEvent(event._id)).catch((err) => console.error('[engine] event error', err));
  return event;
};

export const processEvent = async (eventId) => {
  const event = await Event.findById(eventId);
  if (!event || event.processedAt) return;
  const settings = await getSettings();
  const results = [];
  const evt = { id: String(event._id), type: event.type, payload: event.payload || {}, source: event.source };

  for (const def of AUTOMATIONS) {
    if (!def.onEvent || !def.events.includes(event.type)) continue;
    const state = await getAutomationState(def.key);
    if (!state.enabled) continue;
    const started = Date.now();
    try {
      const r = (await def.onEvent(evt, { config: state.config, settings })) || {};
      if (r.status !== 'ignored') results.push({ automation: def.key, status: r.status || 'ok', note: r.note || '' });
      await recordRun(def.key, { note: r.note, durationMs: Date.now() - started });
    } catch (err) {
      console.error(`[engine] ${def.key} failed on ${event.type}:`, err);
      results.push({ automation: def.key, status: 'error', note: err.message });
      await recordRun(def.key, { error: err.message, durationMs: Date.now() - started });
    }
  }

  event.results = results;
  event.processedAt = new Date();
  event.forwardedToN8n = await forwardToN8n(settings, evt);
  await event.save();
};

const forwardToN8n = async (settings, evt) => {
  const { enabled, webhookUrl, secret } = settings.n8n;
  if (!enabled || !webhookUrl) return 'no';
  try {
    const body = JSON.stringify({ id: evt.id, type: evt.type, payload: evt.payload, source: evt.source, sentAt: new Date().toISOString() });
    const headers = { 'Content-Type': 'application/json' };
    if (secret) {
      const { ts, sig } = signOutgoing(secret, body);
      headers['x-autopilot-timestamp'] = ts;
      headers['x-autopilot-signature'] = sig;
    }
    const res = await fetch(webhookUrl, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) });
    return res.ok ? 'ok' : 'failed';
  } catch (err) {
    console.warn('[n8n] forward failed:', err.message);
    return 'failed';
  }
};

// ── scheduled work ──────────────────────────────────────────────────────────
const running = new Set();

/** Run an automation's scheduled job now. Used by the scheduler and "Run now". */
export const runScheduled = async (key, { manual = false } = {}) => {
  const state = await getAutomationState(key);
  if (!state?.def.onSchedule) throw new Error('This automation has no scheduled job — it runs on events');
  if (!manual && !state.enabled) return { skipped: true };
  if (running.has(key)) return { note: 'already running' };
  running.add(key);
  const started = Date.now();
  try {
    const settings = await getSettings();
    const r = (await state.def.onSchedule({ config: state.config, settings, manual })) || {};
    await recordRun(key, { note: r.note, durationMs: Date.now() - started });
    return r;
  } catch (err) {
    console.error(`[engine] scheduled ${key} failed:`, err);
    await recordRun(key, { error: err.message, durationMs: Date.now() - started });
    throw err;
  } finally {
    running.delete(key);
  }
};

const isDue = (sched, lastRunAt, now) => {
  if (!sched) return false;
  const last = lastRunAt ? new Date(lastRunAt).getTime() : 0;
  if (sched.everyMinutes) return now - last >= sched.everyMinutes * 60000 - 5000;
  if (Number.isFinite(sched.dailyHour)) {
    // optional weekly schedule: only on this IST weekday (0 = Sunday)
    if (Number.isFinite(sched.weekday) && new Date(now + 330 * 60000).getUTCDay() !== sched.weekday) return false;
    const slot = startOfDayIST(now) + sched.dailyHour * 3600000;
    return now >= slot && last < slot;
  }
  return false;
};

const systemJob = async (id, everyMs, fn) => {
  if (running.has(id)) return;
  const st = await JobState.findById(id).lean();
  if (st?.lastRunAt && Date.now() - new Date(st.lastRunAt).getTime() < everyMs - 5000) return;
  running.add(id);
  const started = Date.now();
  try {
    const r = await fn();
    await JobState.updateOne({ _id: id }, { lastRunAt: new Date(), lastDurationMs: Date.now() - started, lastNote: JSON.stringify(r ?? ''), lastError: '' }, { upsert: true });
  } catch (err) {
    console.error(`[scheduler] ${id} failed:`, err.message);
    await JobState.updateOne({ _id: id }, { lastRunAt: new Date(), lastError: err.message }, { upsert: true });
  } finally {
    running.delete(id);
  }
};

const tick = async () => {
  const now = Date.now();
  for (const def of AUTOMATIONS) {
    if (!def.onSchedule || !def.schedule) continue;
    try {
      const state = await getAutomationState(def.key);
      if (!state.enabled) continue;
      const job = await JobState.findById(`auto:${def.key}`).lean();
      if (isDue(def.schedule(state.config), job?.lastRunAt, now)) {
        runScheduled(def.key).catch(() => {});
      }
    } catch (err) {
      console.error('[scheduler] tick error', def.key, err.message);
    }
  }
  systemJob('sys:campaigns', 60000, runCampaigns);
  systemJob('sys:instagram', 60000, publishDuePosts);
  systemJob('sys:email-inbox', 120000, () => pollEmailInbox({ emitEvent: emitInternal }));
};

/** Autopilot's own events (support messages, trend reports) — logged and forwarded to n8n. */
export const emitInternal = (type, payload) => ingestEvent({ type, payload, source: 'autopilot' }).catch(() => {});

/**
 * First start only: switch every automation on. Safe because the app starts in
 * test mode (customer messages are simulated), and it means everything is
 * already running the moment the owner presses "Go live".
 */
export const seedAutomations = async () => {
  if ((await Automation.estimatedDocumentCount()) > 0) return;
  await Automation.insertMany(AUTOMATIONS.map((a) => ({ key: a.key, enabled: true, config: {} })), { ordered: false }).catch(() => {});
  console.log(`[engine] first start — ${AUTOMATIONS.length} automations switched on (test mode)`);
};

export const startScheduler = async () => {
  // Recover events that were received but not processed (e.g. crash/restart)
  const pending = await Event.find({ processedAt: null, createdAt: { $gte: new Date(Date.now() - 86400000) } }).select('_id').lean();
  for (const e of pending) queue = queue.then(() => processEvent(e._id)).catch(() => {});
  if (pending.length) console.log(`[engine] re-processing ${pending.length} pending event(s)`);

  setTimeout(tick, 5000);
  setInterval(tick, 60000);
  console.log(`[scheduler] started (IST hour now: ${istHour()})`);
};

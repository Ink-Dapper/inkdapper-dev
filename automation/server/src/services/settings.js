import crypto from 'crypto';
import { Setting } from '../models/index.js';
import { config } from '../config.js';

/**
 * Settings = defaults ← env ← saved (UI).
 * Secret fields are AES-256-GCM encrypted at rest and never returned to the UI.
 */

export const SECRET_FIELDS = [
  'whatsapp.apiKey',
  'whatsapp.cloudToken',
  'whatsapp.appSecret',
  'email.pass',
  'telegram.botToken',
  'instagram.accessToken',
  'openai.apiKey',
  'n8n.secret',
  'api.key',
];

// Channels whose credentials already exist in the environment (e.g. reused from
// backend/.env) start switched on. Test mode still keeps customer messages simulated.
const envReady = {
  whatsapp: Boolean(config.envDefaults.whatsapp.apiKey),
  email: Boolean(config.envDefaults.email.user && config.envDefaults.email.pass),
  telegram: Boolean(config.envDefaults.telegram.botToken && config.envDefaults.telegram.chatId),
  instagram: Boolean(config.envDefaults.instagram.accessToken && config.envDefaults.instagram.igUserId),
};

const defaults = () => ({
  general: {
    brandName: 'Ink Dapper',
    dryRun: true, // SAFE DEFAULT: nothing is really sent until switched off
    quietHoursStart: 21, // IST hour — marketing messages pause from 9 PM…
    quietHoursEnd: 9, // …until 9 AM
    maxMarketingPerDay: 1, // per customer, across all channels
    instagramHandle: '@inkdapper',
  },
  // apiKey = AiSensy (template messages). cloud* = optional Meta WhatsApp Cloud API number used
  // to receive customer messages and send free-text AI support replies.
  whatsapp: { enabled: envReady.whatsapp, provider: 'aisensy', apiKey: '', countryCode: '91', cloudPhoneNumberId: '', cloudToken: '', appSecret: '' },
  email: { enabled: envReady.email, host: '', port: 465, user: '', pass: '', fromName: 'Ink Dapper', fromEmail: '' },
  // assistant = two-way owner bot (questions, voice notes, approve buttons)
  telegram: { enabled: envReady.telegram, botToken: '', chatId: '', assistant: true, extraChatIds: '' },
  instagram: { enabled: envReady.instagram, accessToken: '', igUserId: '', graphVersion: 'v21.0' },
  openai: { apiKey: '', model: 'gpt-4o-mini' },
  n8n: { enabled: false, webhookUrl: '', secret: '' },
  // AI customer support (WhatsApp / email inbox → tickets → AI replies)
  support: {
    enabled: true,
    whatsappReplies: 'auto', // auto | draft | off
    emailReplies: 'draft', // auto | draft | off — drafts wait for approval in Support Inbox / Telegram
    emailInbox: envReady.email, // read new emails over IMAP (same Gmail app password)
    imapHost: '',
    imapPort: 993,
    knowledge: '', // extra FAQ / policy text the AI may use
    maxAiRepliesPerHour: 20, // per customer, protects against loops and abuse
  },
  api: { key: '' },
});

// ── encryption ──────────────────────────────────────────────────────────────
const KEY = crypto.createHash('sha256').update(`autopilot-settings:${config.sessionSecret}`).digest();

const encrypt = (plain) => {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `enc:v1:${Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64')}`;
};

const decrypt = (value) => {
  if (!value || typeof value !== 'string' || !value.startsWith('enc:v1:')) return value || '';
  try {
    const raw = Buffer.from(value.slice(7), 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    console.warn('[settings] could not decrypt a saved secret (session secret changed?) — treating as empty');
    return '';
  }
};

// ── helpers ─────────────────────────────────────────────────────────────────
const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setPath = (obj, path, value) => {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys.at(-1)] = value;
};

const deepMerge = (base, over) => {
  const out = structuredClone(base);
  for (const [section, values] of Object.entries(over || {})) {
    if (values && typeof values === 'object' && !Array.isArray(values)) {
      out[section] = { ...(out[section] || {}), ...values };
    }
  }
  return out;
};

const withoutEmpty = (obj) =>
  Object.fromEntries(
    Object.entries(obj).map(([section, values]) => [
      section,
      Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '' && v != null)),
    ])
  );

let cache = null;
let cacheAt = 0;

/** Full, decrypted settings for internal use. */
export const getSettings = async ({ fresh = false } = {}) => {
  if (!fresh && cache && Date.now() - cacheAt < 15000) return cache;
  const doc = await Setting.findById('global').lean();
  const saved = structuredClone(doc?.data || {});
  for (const path of SECRET_FIELDS) {
    const v = getPath(saved, path);
    if (v) setPath(saved, path, decrypt(v));
  }
  cache = deepMerge(deepMerge(defaults(), withoutEmpty(config.envDefaults)), saved);
  cacheAt = Date.now();
  return cache;
};

/** Settings safe to send to the browser — secrets replaced with a boolean. */
export const getPublicSettings = async () => {
  const s = structuredClone(await getSettings({ fresh: true }));
  const secretsSet = {};
  for (const path of SECRET_FIELDS) {
    const v = getPath(s, path);
    secretsSet[path] = Boolean(v);
    setPath(s, path, v ? `••••${String(v).slice(-4)}` : '');
  }
  return { settings: s, secretsSet };
};

/**
 * Patch settings. For secret fields: '' / undefined / masked value = keep,
 * null = clear, anything else = replace.
 */
export const updateSettings = async (patch = {}) => {
  const allowed = defaults();
  const doc = (await Setting.findById('global').lean()) || { data: {} };
  const data = structuredClone(doc.data || {});

  for (const [section, values] of Object.entries(patch)) {
    if (!allowed[section] || !values || typeof values !== 'object') continue;
    for (const [field, value] of Object.entries(values)) {
      if (!(field in allowed[section])) continue;
      const path = `${section}.${field}`;
      if (SECRET_FIELDS.includes(path)) {
        if (value === null) setPath(data, path, '');
        else if (typeof value === 'string' && value && !value.startsWith('••••')) setPath(data, path, encrypt(value.trim()));
        continue;
      }
      const type = typeof allowed[section][field];
      let v = value;
      if (type === 'number') v = Number(value);
      if (type === 'boolean') v = Boolean(value);
      if (type === 'string') v = String(value ?? '').trim();
      if (type === 'number' && !Number.isFinite(v)) continue;
      setPath(data, path, v);
    }
  }

  await Setting.findByIdAndUpdate('global', { data }, { upsert: true });
  cache = null;
  return getSettings({ fresh: true });
};

/** Ensure an API key exists for n8n / external callers. */
export const ensureApiKey = async ({ rotate = false } = {}) => {
  const s = await getSettings({ fresh: true });
  if (s.api.key && !rotate) return s.api.key;
  const key = `apk_${crypto.randomBytes(24).toString('hex')}`;
  await updateSettings({ api: { key } });
  return key;
};

/** IMAP host for the support inbox: explicit, or derived from the SMTP host (smtp.gmail.com → imap.gmail.com). */
export const imapHostFor = (settings) =>
  settings.support.imapHost || (settings.email.host ? settings.email.host.replace(/^smtp./, 'imap.') : 'imap.gmail.com');

/** Zero-config secrets shown in Integrations (derived, never stored). */
export const derivedToken = (purpose, length = 24) =>
  crypto.createHash('sha256').update(`autopilot:${purpose}:${config.sessionSecret}`).digest('hex').slice(0, length);

export const whatsappVerifyToken = () => derivedToken('wa-verify');
/** 6-digit code the owner sends to the Telegram bot (/connect 123456) to link their chat. */
export const telegramConnectCode = (botToken = '') =>
  String(parseInt(derivedToken(`tg-connect:${botToken}`, 10), 16) % 1000000).padStart(6, '0');

export const isQuietHours = (settings, hour) => {
  const { quietHoursStart: s, quietHoursEnd: e } = settings.general;
  if (s === e) return false;
  return s > e ? hour >= s || hour < e : hour >= s && hour < e;
};

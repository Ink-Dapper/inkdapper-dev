import nodemailer from 'nodemailer';
import { Message, OptOut } from '../models/index.js';
import { getSettings, isQuietHours } from './settings.js';
import { signLinkToken } from './tokens.js';
import { htmlToText } from './emailTemplate.js';
import { config } from '../config.js';
import { istHour } from '../store/index.js';
import { tgApi, inlineKeyboard } from './telegram.js';

/**
 * Single entry point for every outbound customer / owner message.
 *
 * Guarantees, in order:
 *  1. Marketing respects opt-outs, quiet hours (deferred) and a per-customer daily cap.
 *  2. A dedupeKey is reserved BEFORE sending, so the same message never goes twice.
 *  3. Dry-run mode simulates customer messages (logged, not sent).
 *  4. Every attempt is written to the Message log.
 *
 * Returns { status } — sent | simulated | failed | skipped | duplicate | deferred
 */

export const normalizePhone = (phone, countryCode = '91') => {
  let d = String(phone ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `${countryCode}${d}`;
  return d.length >= 11 && d.length <= 15 ? d : '';
};

export const normalizeEmail = (email) => {
  const e = String(email || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : '';
};

export const unsubscribeUrl = (identifier) => `${config.publicUrl}/u/${signLinkToken({ id: identifier })}`;

// ── adapters ────────────────────────────────────────────────────────────────
const sendWhatsApp = async (settings, to, { campaignName, params = [], userName, media }) => {
  if (!settings.whatsapp.apiKey) throw new Error('AiSensy API key missing');
  if (!campaignName) throw new Error('AiSensy campaign name missing for this message');
  const res = await fetch('https://backend.aisensy.com/campaign/t1/api/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      apiKey: settings.whatsapp.apiKey,
      campaignName,
      destination: to,
      userName: userName || 'Customer',
      templateParams: params.map((p) => String(p ?? '')),
      source: 'inkdapper-autopilot',
      media: media || {},
      buttons: [],
      carouselCards: [],
      location: {},
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`AiSensy ${res.status}: ${text.slice(0, 300)}`);
  return { provider: text.slice(0, 300) };
};

/** Free-text WhatsApp reply through the Meta WhatsApp Cloud API (only inside the 24h customer-service window). */
export const whatsappCloudReady = (settings) => Boolean(settings.whatsapp.cloudToken && settings.whatsapp.cloudPhoneNumberId);

const sendWhatsAppCloud = async (settings, to, { text }) => {
  const { cloudToken, cloudPhoneNumberId } = settings.whatsapp;
  if (!whatsappCloudReady(settings)) throw new Error('WhatsApp Cloud API number is not connected');
  const res = await fetch(`${config.graphApiBase}/v21.0/${cloudPhoneNumberId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cloudToken}` },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: true, body: String(text).slice(0, 4096) } }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(`WhatsApp Cloud: ${json.error?.message || res.status}`);
  return { provider: json.messages?.[0]?.id || '' };
};

let transport = null;
let transportKey = '';
const getTransport = (s) => {
  const key = `${s.host}|${s.port}|${s.user}|${s.pass}`;
  if (!transport || key !== transportKey) {
    transport = nodemailer.createTransport({
      host: s.host || 'smtp.gmail.com',
      port: Number(s.port) || 465,
      secure: Number(s.port) === 465,
      auth: { user: s.user, pass: s.pass },
    });
    transportKey = key;
  }
  return transport;
};

const sendEmail = async (settings, to, { subject, html, text, headers, inReplyTo, references }) => {
  const s = settings.email;
  if (!s.user || !s.pass) throw new Error('SMTP username/password missing');
  const from = `"${s.fromName || settings.general.brandName}" <${s.fromEmail || s.user}>`;
  const info = await getTransport(s).sendMail({ from, to, subject, html, text: text || htmlToText(html), headers, inReplyTo, references });
  return { provider: info.messageId };
};

const sendTelegram = async (settings, chatId, { text, buttons }) => {
  const { botToken } = settings.telegram;
  if (!botToken || !chatId) throw new Error('Telegram bot token / chat id missing');
  const result = await tgApi(botToken, 'sendMessage', {
    chat_id: chatId,
    text: text.slice(0, 4000),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: inlineKeyboard(buttons),
  });
  return { provider: String(result?.message_id || '') };
};

// ── main API ────────────────────────────────────────────────────────────────
export const send = async (msg) => {
  const settings = await getSettings();
  const {
    channel,
    category = 'transactional',
    automation = '',
    campaignId = '',
    customerId = '',
    customerName = '',
    dedupeKey,
    ignoreQuietHours = false,
    meta,
  } = msg;

  // Resolve recipient
  let to = '';
  if (channel === 'whatsapp') to = normalizePhone(msg.to, settings.whatsapp.countryCode);
  else if (channel === 'email') to = normalizeEmail(msg.to);
  // Owner alerts: when Telegram isn't set up yet they are still logged (simulated) as "owner"
  else if (channel === 'telegram') to = String(msg.to || settings.telegram.chatId || 'owner');

  const base = { channel, category, to, customerId, customerName, automation, campaignId, meta };
  const title =
    channel === 'email'
      ? msg.email?.subject
      : channel === 'whatsapp'
        ? msg.whatsapp?.text
          ? 'support reply'
          : `template: ${msg.whatsapp?.campaignName || '—'}`
        : 'alert';
  const preview =
    channel === 'email'
      ? htmlToText(msg.email?.html || msg.email?.text || '').slice(0, 600)
      : channel === 'whatsapp'
        ? (msg.whatsapp?.text || msg.whatsapp?.preview || (msg.whatsapp?.params || []).join(' | ')).slice(0, 600)
        : String(msg.telegram?.text || '').replace(/<[^>]+>/g, '').slice(0, 600);

  const log = (status, extra = {}) => Message.create({ ...base, title, preview, status, ...extra }).catch(() => {});

  if (!to) {
    await log('skipped', { error: `No valid ${channel === 'email' ? 'email address' : channel === 'whatsapp' ? 'phone number' : 'chat id'}` });
    return { status: 'skipped', reason: 'no recipient' };
  }

  const isMarketing = category === 'marketing';

  if (isMarketing) {
    const optedOut = await OptOut.exists({ identifier: to.replace(/^\+/, ''), channel: { $in: ['all', channel] } });
    if (optedOut) {
      await log('skipped', { error: 'Customer opted out', dedupeKey: undefined });
      return { status: 'skipped', reason: 'opted out' };
    }
    if (!ignoreQuietHours && isQuietHours(settings, istHour())) {
      return { status: 'deferred', reason: 'quiet hours' };
    }
    const cap = Number(settings.general.maxMarketingPerDay) || 0;
    if (cap > 0) {
      const recent = await Message.countDocuments({
        to,
        category: 'marketing',
        status: { $in: ['sent', 'simulated'] },
        createdAt: { $gte: new Date(Date.now() - 86400000) },
      });
      if (recent >= cap) {
        await log('skipped', { error: `Daily marketing limit (${cap}) reached for this customer` });
        return { status: 'skipped', reason: 'frequency cap' };
      }
    }
  }

  // Reserve the dedupe key first so concurrent runs can't double-send.
  let record;
  try {
    record = await Message.create({ ...base, title, preview, status: 'pending', dedupeKey: dedupeKey || undefined });
  } catch (err) {
    if (err?.code === 11000) return { status: 'duplicate' };
    throw err;
  }

  const waText = channel === 'whatsapp' && Boolean(msg.whatsapp?.text);
  const channelReady =
    (waText && whatsappCloudReady(settings)) ||
    (channel === 'whatsapp' && !waText && settings.whatsapp.enabled) ||
    (channel === 'email' && settings.email.enabled) ||
    (channel === 'telegram' && settings.telegram.enabled);

  // Owner alerts (internal) go out for real whenever Telegram is configured;
  // customer messages are simulated while dry-run is on.
  const simulate = category === 'internal' ? !channelReady : settings.general.dryRun;

  if (simulate) {
    record.status = 'simulated';
    if (!channelReady) record.error = `${channel} channel not connected (dry-run)`;
    await record.save();
    return { status: 'simulated' };
  }

  if (!channelReady) {
    record.status = 'skipped';
    record.error = `${channel} channel is not enabled — turn it on in Integrations`;
    await record.save();
    return { status: 'skipped', reason: 'channel disabled' };
  }

  try {
    let result;
    if (waText) result = await sendWhatsAppCloud(settings, to, msg.whatsapp);
    else if (channel === 'whatsapp') result = await sendWhatsApp(settings, to, { userName: customerName, ...msg.whatsapp });
    else if (channel === 'email') {
      const headers = isMarketing ? { 'List-Unsubscribe': `<${unsubscribeUrl(to)}>` } : undefined;
      result = await sendEmail(settings, to, { ...msg.email, headers });
    } else if (channel === 'telegram') result = await sendTelegram(settings, to, msg.telegram);
    else throw new Error(`Unknown channel ${channel}`);

    record.status = 'sent';
    record.meta = { ...(meta || {}), provider: result?.provider };
    await record.save();
    return { status: 'sent' };
  } catch (err) {
    record.status = 'failed';
    record.error = err.message?.slice(0, 500);
    await record.save();
    console.error(`[channels] ${channel} → ${to} failed:`, err.message);
    return { status: 'failed', reason: err.message };
  }
};

/** Convenience: alert the store owner on Telegram. */
export const notifyOwner = (text, { automation = '', dedupeKey, buttons } = {}) =>
  send({ channel: 'telegram', category: 'internal', automation, dedupeKey, telegram: { text, buttons } });

/** Direct connectivity checks used by the Integrations page "Test" buttons. */
export const testChannel = async (channel, target, campaignName) => {
  const settings = await getSettings({ fresh: true });
  if (channel === 'telegram') {
    await sendTelegram(settings, target || settings.telegram.chatId, {
      text: `✅ <b>${settings.general.brandName} Autopilot</b>\nTelegram alerts are connected.`,
    });
    return 'Test message sent to Telegram';
  }
  if (channel === 'email') {
    const to = normalizeEmail(target || settings.email.user);
    if (!to) throw new Error('Enter a valid email address');
    await getTransport(settings.email).verify();
    await sendEmail(settings, to, {
      subject: `${settings.general.brandName} Autopilot — email test`,
      html: '<p>Your Autopilot email channel is connected. 🎉</p>',
    });
    return `Test email sent to ${to}`;
  }
  if (channel === 'whatsapp') {
    const to = normalizePhone(target, settings.whatsapp.countryCode);
    if (!to) throw new Error('Enter a valid phone number');
    if (!campaignName) throw new Error('Enter an AiSensy campaign name to test with');
    await sendWhatsApp(settings, to, { campaignName, params: ['Test'], userName: 'Test' });
    return `Test WhatsApp sent to ${to}`;
  }
  throw new Error('Unknown channel');
};

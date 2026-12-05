import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { JobState } from '../models/index.js';
import { getSettings, imapHostFor } from './settings.js';
import { handleInbound } from './support.js';
import { htmlToText } from './emailTemplate.js';

/**
 * Support inbox over IMAP (Gmail: same address + app password used for sending).
 * Only NEW emails are processed: on the first connection the current position is
 * remembered and older mail is never touched. Read/unread flags are not changed,
 * so the owner's Gmail looks exactly the same.
 */

const CURSOR_ID = 'sys:email-inbox-cursor';
const AUTO_SENDER = /(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounce|notifications?@|alerts?@|newsletter)/i;

const connect = async (settings) => {
  const client = new ImapFlow({
    host: imapHostFor(settings),
    port: Number(settings.support.imapPort) || 993,
    secure: true,
    auth: { user: settings.email.user, pass: settings.email.pass },
    logger: false,
    socketTimeout: 60000,
  });
  client.on('error', () => {}); // socket errors surface through the awaited calls
  await client.connect();
  return client;
};

/** Remove quoted earlier messages so the AI sees only what the customer just wrote. */
export const stripQuoted = (text) => {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const line of lines) {
    if (/^On .{5,200}wrote:\s*$/i.test(line.trim()) || /^-{2,}\s*Original Message\s*-{2,}/i.test(line.trim()) || /^From: .+/.test(line) && out.length > 2) break;
    if (line.trim().startsWith('>')) continue;
    out.push(line);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

/** Decide whether an email is from a real customer, then hand it to the support agent. */
export const processRawEmail = async (source, { settings, emitEvent, uid } = {}) => {
  const s = settings || (await getSettings());
  const mail = await simpleParser(source);
  const sender = mail.from?.value?.[0];
  const from = String(sender?.address || '').toLowerCase();
  const own = [s.email.user, s.email.fromEmail].filter(Boolean).map((x) => x.toLowerCase());
  const h = mail.headers;
  const autoSubmitted = String(h.get('auto-submitted') || 'no').toLowerCase();
  const precedence = String(h.get('precedence') || '').toLowerCase();

  let skip = '';
  if (!from) skip = 'no sender';
  else if (own.includes(from)) skip = 'sent by the store itself';
  else if (AUTO_SENDER.test(from)) skip = 'automatic sender';
  else if (autoSubmitted !== 'no') skip = 'auto-submitted';
  else if (['bulk', 'list', 'junk'].includes(precedence) || h.has('list') || h.has('list-id') || h.has('list-unsubscribe')) skip = 'newsletter / mailing list';
  if (skip) return { skipped: skip };

  const text = stripQuoted(mail.text || htmlToText(mail.html || ''));
  const images = (mail.attachments || [])
    .filter((a) => /^image\/(jpe?g|png|webp|gif)$/i.test(a.contentType) && a.size < 4 * 1024 * 1024)
    .slice(0, 2)
    .map((a) => `data:${a.contentType};base64,${a.content.toString('base64')}`);
  const refs = Array.isArray(mail.references) ? mail.references.join(' ') : mail.references || '';

  return handleInbound({
    channel: 'email',
    from,
    name: sender?.name || '',
    text: text || (images.length ? '(photo attached)' : ''),
    media: images.length ? 'image' : '',
    images,
    subject: mail.subject || '',
    externalId: mail.messageId || (uid ? `uid:${uid}` : ''),
    email: { messageId: mail.messageId || '', references: refs },
    source: 'imap',
    emitEvent,
  });
};

/** Scheduler job (every 2 minutes). */
export const pollEmailInbox = async ({ emitEvent } = {}) => {
  const settings = await getSettings();
  if (!settings.support.enabled || !settings.support.emailInbox) return 'off';
  if (!settings.email.user || !settings.email.pass) return 'email address / app password missing';

  const client = await connect(settings);
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const uidValidity = String(client.mailbox.uidValidity);
      const top = Number(client.mailbox.uidNext) - 1;
      const cursor = (await JobState.findById(CURSOR_ID).lean())?.data;

      if (!cursor || cursor.uidValidity !== uidValidity) {
        await JobState.updateOne({ _id: CURSOR_ID }, { data: { uidValidity, lastUid: top } }, { upsert: true });
        return 'connected — watching for new emails';
      }
      if (top <= cursor.lastUid) return '0 new';

      const end = Math.min(top, cursor.lastUid + 20);
      const batch = [];
      for await (const msg of client.fetch(`${cursor.lastUid + 1}:${end}`, { uid: true, source: true }, { uid: true })) {
        if (msg.uid > cursor.lastUid) batch.push(msg);
      }
      let handled = 0;
      let lastUid = cursor.lastUid;
      for (const msg of batch.sort((a, b) => a.uid - b.uid)) {
        try {
          const r = await processRawEmail(msg.source, { settings, emitEvent, uid: msg.uid });
          if (!r.skipped && !r.duplicate) handled++;
        } catch (err) {
          console.error('[email-inbox] message failed:', err.message);
        }
        lastUid = msg.uid;
      }
      if (!batch.length) lastUid = end; // gaps (deleted mail)
      await JobState.updateOne({ _id: CURSOR_ID }, { data: { uidValidity, lastUid } }, { upsert: true });
      return `${batch.length} new, ${handled} customer email(s)`;
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
};

/** Integrations → "Test inbox". */
export const testEmailInbox = async () => {
  const settings = await getSettings({ fresh: true });
  if (!settings.email.user || !settings.email.pass) throw new Error('Add the email address and app password in Email · SMTP first');
  const client = await connect(settings).catch((err) => {
    throw new Error(
      `${imapHostFor(settings)}: ${err.authenticationFailed ? 'login failed — check the app password (Gmail: IMAP must be allowed)' : err.responseText || err.message}`
    );
  });
  try {
    const st = await client.status('INBOX', { messages: true, unseen: true });
    return `Connected to ${settings.email.user} — inbox has ${st.messages} emails (${st.unseen} unread). Only new emails will be handled.`;
  } finally {
    await client.logout().catch(() => {});
  }
};

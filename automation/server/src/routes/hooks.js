import crypto from 'crypto';
import express from 'express';
import { getSettings, whatsappVerifyToken } from '../services/settings.js';
import { handleInbound } from '../services/support.js';
import { aiAvailable, transcribeAudio } from '../services/ai.js';
import { emitInternal } from '../engine.js';
import { config } from '../config.js';

/**
 * Meta WhatsApp Cloud API webhook — customers' WhatsApp messages → AI support agent.
 * Callback URL: https://autopilot.inkdapper.com/hooks/whatsapp
 * Verify token: shown in Integrations → AI customer support.
 */
const router = express.Router();

router.get('/whatsapp', (req, res) => {
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === whatsappVerifyToken()) {
    return res.type('text/plain').send(String(req.query['hub.challenge'] || ''));
  }
  res.sendStatus(403);
});

const validSignature = (req, appSecret) => {
  if (!appSecret) return true; // optional extra check when the Meta app secret is saved
  const given = String(req.headers['x-hub-signature-256'] || '');
  const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(req.rawBody || '').digest('hex')}`;
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
};

const downloadMedia = async (settings, mediaId) => {
  const auth = { Authorization: `Bearer ${settings.whatsapp.cloudToken}` };
  const meta = await fetch(`${config.graphApiBase}/v21.0/${mediaId}`, { headers: auth, signal: AbortSignal.timeout(15000) }).then((r) => r.json());
  if (!meta?.url) throw new Error(meta?.error?.message || 'media url missing');
  const res = await fetch(meta.url, { headers: auth, signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`media download ${res.status}`);
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: meta.mime_type || res.headers.get('content-type') || '' };
};

/** One Cloud API message → { text, media, images } */
const readMessage = async (settings, m) => {
  const canFetch = Boolean(settings.whatsapp.cloudToken);
  switch (m.type) {
    case 'text':
      return { text: m.text?.body || '' };
    case 'button':
      return { text: m.button?.text || m.button?.payload || '' };
    case 'interactive':
      return { text: m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || '' };
    case 'audio': {
      if (!canFetch || !(await aiAvailable())) return { text: '[voice note]', media: 'voice' };
      try {
        const { buffer } = await downloadMedia(settings, m.audio.id);
        const heard = await transcribeAudio(buffer, 'voice.ogg');
        return { text: heard ? `🎙 ${heard}` : '[voice note — could not understand]', media: 'voice' };
      } catch {
        return { text: '[voice note — could not download]', media: 'voice' };
      }
    }
    case 'image': {
      const caption = m.image?.caption || '';
      if (!canFetch) return { text: caption || '[photo]', media: 'image' };
      try {
        const { buffer, mime } = await downloadMedia(settings, m.image.id);
        return { text: caption || '(customer sent a photo)', media: 'image', images: [`data:${mime || 'image/jpeg'};base64,${buffer.toString('base64')}`] };
      } catch {
        return { text: caption || '[photo — could not download]', media: 'image' };
      }
    }
    case 'video':
      return { text: m.video?.caption || '[video]', media: 'video' };
    case 'document':
      return { text: m.document?.caption || `[document: ${m.document?.filename || 'file'}]`, media: 'document' };
    case 'location':
      return { text: `[location: ${m.location?.name || ''} ${m.location?.address || ''}]`.trim() };
    case 'sticker':
    case 'reaction':
      return { text: '' };
    default:
      return { text: `[${m.type || 'message'}]` };
  }
};

router.post('/whatsapp', async (req, res) => {
  const settings = await getSettings().catch(() => null);
  if (!settings) return res.sendStatus(503);
  if (!validSignature(req, settings.whatsapp.appSecret)) return res.sendStatus(401);
  res.sendStatus(200); // acknowledge fast; Meta retries slow webhooks

  for (const entry of req.body?.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const names = Object.fromEntries((value.contacts || []).map((c) => [c.wa_id, c.profile?.name || '']));
      for (const m of value.messages || []) {
        try {
          const content = await readMessage(settings, m);
          if (!content.text && !content.images?.length) continue;
          await handleInbound({
            channel: 'whatsapp',
            from: m.from,
            name: names[m.from] || '',
            ...content,
            externalId: m.id,
            source: 'meta',
            emitEvent: emitInternal,
          });
        } catch (err) {
          console.error('[whatsapp-hook] message failed:', err.message);
        }
      }
    }
  }
});

export default router;

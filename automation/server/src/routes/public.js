import express from 'express';
import mongoose from 'mongoose';
import { ah, rateLimit } from '../middleware.js';
import { CodCheck, ContentPost, OptOut } from '../models/index.js';
import { verifyLinkToken } from '../services/tokens.js';
import { notifyOwner } from '../services/channels.js';
import { getSettings } from '../services/settings.js';
import { renderPostJpeg } from '../services/instagram.js';
import { escapeHtml as esc } from '../services/emailTemplate.js';
import { config } from '../config.js';

const router = express.Router();
const limiter = rateLimit({ windowMs: 60000, max: 30 });

const page = (brand, title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · ${esc(brand)}</title>
<style>
  *{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#f4f4f5;color:#18181b}
  .wrap{max-width:440px;margin:0 auto;padding:28px 16px}
  .brand{font-weight:800;font-size:20px;margin-bottom:18px}.brand span{color:#f97316}
  .card{background:#fff;border-radius:16px;padding:22px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
  h1{font-size:20px;margin:0 0 6px}p{color:#52525b;line-height:1.5;margin:0 0 14px}
  .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f4f4f5;font-size:14px}
  .row b{font-weight:600}.total{font-size:16px;font-weight:700;padding-top:12px;display:flex;justify-content:space-between}
  button{width:100%;border:0;border-radius:12px;padding:14px;font-size:16px;font-weight:700;cursor:pointer;margin-top:10px}
  .ok{background:#f97316;color:#fff}.ghost{background:#fff;color:#71717a;border:1px solid #e4e4e7}
  .badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:13px;font-weight:600}
  .g{background:#dcfce7;color:#166534}.r{background:#fee2e2;color:#991b1b}
  select,textarea{width:100%;border:1px solid #e4e4e7;border-radius:10px;padding:10px;font:inherit;margin-top:6px}
  details{margin-top:8px}summary{color:#71717a;font-size:14px;cursor:pointer;text-align:center;padding:8px}
  a{color:#f97316}
</style></head><body><div class="wrap"><div class="brand">${esc(brand)}<span>.</span></div><div class="card">${body}</div></div></body></html>`;

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

// ── COD confirmation ────────────────────────────────────────────────────────
const codBody = (c) => {
  const items = (c.items || [])
    .map((i) => `<div class="row"><span>${esc(i.name)} ${i.size ? `· ${esc(i.size)}` : ''} × ${esc(i.quantity || 1)}</span><b>${inr((i.price || 0) * (i.quantity || 1))}</b></div>`)
    .join('');
  const header = `<p style="margin-bottom:4px">Order <b>#${esc(c.orderId.slice(-6).toUpperCase())}</b> · Cash on Delivery</p>${items}<div class="total"><span>To pay on delivery</span><span>${inr(c.amount)}</span></div>`;

  if (c.status === 'confirmed') {
    return `<span class="badge g">Confirmed</span><h1 style="margin-top:12px">Thank you, ${esc(c.customerName || '')}! 🎉</h1><p>Your order is confirmed and will be packed shortly. We'll keep you posted.</p>${header}`;
  }
  if (c.status === 'cancelled') {
    return `<span class="badge r">Cancelled</span><h1 style="margin-top:12px">Order cancelled</h1><p>No problem — this order won't be shipped. Changed your mind? Just place a new order on our website.</p>${header}`;
  }
  return `<h1>Confirm your order</h1><p>Hi ${esc(c.customerName || 'there')}, please confirm your Cash-on-Delivery order so we can ship it right away.</p>${header}
    <form method="post"><input type="hidden" name="action" value="confirm"><button class="ok" type="submit">✅ Yes, confirm my order</button></form>
    <details><summary>I want to cancel this order</summary>
      <form method="post"><input type="hidden" name="action" value="cancel">
        <select name="reason"><option>I ordered by mistake</option><option>I don't want it anymore</option><option>I want to change size / item</option><option>I didn't place this order</option><option>Other</option></select>
        <button class="ghost" type="submit">Cancel order</button></form>
    </details>`;
};

router.get(
  '/c/:token',
  ah(async (req, res) => {
    const s = await getSettings();
    const c = await CodCheck.findOne({ token: req.params.token }).lean();
    if (!c) return res.status(404).send(page(s.general.brandName, 'Not found', '<h1>Link not valid</h1><p>This confirmation link is invalid or has expired.</p>'));
    res.send(page(s.general.brandName, 'Confirm your order', codBody(c)));
  })
);

router.post(
  '/c/:token',
  limiter,
  express.urlencoded({ extended: false }),
  ah(async (req, res) => {
    const s = await getSettings();
    const action = req.body?.action;
    if (!['confirm', 'cancel'].includes(action)) return res.redirect(303, req.originalUrl);
    const c = await CodCheck.findOneAndUpdate(
      { token: req.params.token, status: { $in: ['pending', 'no_response'] } },
      {
        status: action === 'confirm' ? 'confirmed' : 'cancelled',
        respondedAt: new Date(),
        cancelReason: action === 'cancel' ? String(req.body?.reason || '').slice(0, 200) : undefined,
      },
      { new: true }
    ).lean();
    if (c) {
      await notifyOwner(
        action === 'confirm'
          ? `✅ COD order #${c.orderId.slice(-6).toUpperCase()} confirmed by ${esc(c.customerName || 'customer')} (${inr(c.amount)}) — ready to ship.`
          : `❌ <b>COD order #${c.orderId.slice(-6).toUpperCase()} cancelled</b> by customer (${inr(c.amount)})\nReason: ${esc(c.cancelReason || '-')}\nMark it cancelled in Admin → Orders.`,
        { automation: 'cod_confirmation', dedupeKey: `cod_confirmation:response:${c.orderId}` }
      );
    }
    const fresh = await CodCheck.findOne({ token: req.params.token }).lean();
    if (!fresh) return res.status(404).send(page(s.general.brandName, 'Not found', '<h1>Link not valid</h1>'));
    res.send(page(s.general.brandName, 'Your order', codBody(fresh)));
  })
);

// ── Unsubscribe ─────────────────────────────────────────────────────────────
router.get(
  '/u/:token',
  ah(async (req, res) => {
    const s = await getSettings();
    const data = verifyLinkToken(req.params.token);
    if (!data?.id) return res.status(400).send(page(s.general.brandName, 'Invalid link', '<h1>Invalid link</h1><p>This unsubscribe link is not valid.</p>'));
    const already = await OptOut.exists({ identifier: data.id, channel: 'all' });
    res.send(
      page(
        s.general.brandName,
        'Unsubscribe',
        already
          ? `<h1>You're unsubscribed</h1><p>You won't receive marketing messages from us anymore. Order updates will still reach you.</p>`
          : `<h1>Unsubscribe?</h1><p>You'll stop receiving offers and reminders from ${esc(s.general.brandName)}. Order updates will still reach you.</p>
             <form method="post"><button class="ok" type="submit">Unsubscribe me</button></form>
             <p style="margin-top:14px;text-align:center"><a href="${esc(config.siteUrl)}">Back to the store</a></p>`
      )
    );
  })
);

router.post(
  '/u/:token',
  limiter,
  ah(async (req, res) => {
    const s = await getSettings();
    const data = verifyLinkToken(req.params.token);
    if (!data?.id) return res.status(400).send(page(s.general.brandName, 'Invalid link', '<h1>Invalid link</h1>'));
    await OptOut.updateOne({ identifier: data.id, channel: 'all' }, { $setOnInsert: { reason: 'unsubscribe link' } }, { upsert: true });
    res.send(page(s.general.brandName, 'Unsubscribed', `<h1>Done — you're unsubscribed</h1><p>Sorry to see you go. You can still shop any time at <a href="${esc(config.siteUrl)}">${esc(config.siteUrl.replace(/^https?:\/\//, ''))}</a>.</p>`));
  })
);

// ── Instagram image proxy (JPEG 1080×1350) ─────────────────────────────────
const cache = new Map();
router.get(
  '/media/post/:id.jpg',
  ah(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).end();
    const post = await ContentPost.findById(id).select('imageUrl updatedAt').lean();
    if (!post) return res.status(404).end();
    const key = `${id}:${post.imageUrl}`;
    let buf = cache.get(key);
    if (!buf) {
      try {
        buf = await renderPostJpeg(post.imageUrl);
      } catch (err) {
        return res.status(502).send(`Could not load image: ${err.message}`);
      }
      cache.set(key, buf);
      if (cache.size > 30) cache.delete(cache.keys().next().value);
    }
    res.set('Content-Type', 'image/jpeg').set('Cache-Control', 'public, max-age=3600').send(buf);
  })
);

export default router;

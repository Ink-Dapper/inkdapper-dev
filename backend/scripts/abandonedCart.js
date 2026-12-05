/**
 * abandonedCart.js — recover abandoned carts over WhatsApp (AiSensy).
 *
 * Finds users who added to their cart but did not check out, and sends them a
 * reminder. Designed to be run on a schedule (e.g. an hourly cron):
 *
 *   node scripts/abandonedCart.js
 *
 * SAFETY: it does NOT message anyone unless ABANDONED_CART_ENABLED=true is set
 * in the environment. With the flag off (the default) it runs in DRY-RUN mode
 * and only logs who WOULD be contacted — so you can verify the targeting on a
 * live database before any real message goes out.
 *
 * Required env to actually send:
 *   ABANDONED_CART_ENABLED=true
 *   AISENSY_API_KEY=...
 *   AISENSY_ABANDONED_CAMPAIGN=<your AiSensy campaign name for cart reminders>
 * Optional:
 *   PHONE_COUNTRY_CODE=91
 *   ABANDONED_CART_COUPON=COMEBACK10   (shown in the message as an incentive)
 *   SITE_URL=https://www.inkdapper.com
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import userModel from '../models/userModel.js';

dotenv.config();

// AI Autopilot (automation/) now runs abandoned-cart recovery with a 3-step
// sequence. Running this legacy script as well would message customers twice,
// so it refuses to run unless explicitly forced.
if (!process.argv.includes('--force') && (process.env.AUTOPILOT_URL || '').toLowerCase() !== 'off') {
  console.log('Abandoned-cart recovery is handled by AI Autopilot (Admin → AI Autopilot → Automations).');
  console.log('This legacy script is disabled to avoid double messages. Use --force only if Autopilot is not running.');
  process.exit(0);
}

const ENABLED = process.env.ABANDONED_CART_ENABLED === 'true';
const COUNTRY_CODE = process.env.PHONE_COUNTRY_CODE || '91';
const COUPON = process.env.ABANDONED_CART_COUPON || '';
const SITE_URL = process.env.SITE_URL || 'https://www.inkdapper.com';

// A cart is "abandoned" if it was last touched between 1 and 24 hours ago.
const MIN_AGE_MS = 1 * 60 * 60 * 1000;   // at least 1 hour old
const MAX_AGE_MS = 24 * 60 * 60 * 1000;  // no older than 24 hours

const cartItemCount = (cartData = {}) => {
  let count = 0;
  for (const sizes of Object.values(cartData)) {
    for (const qty of Object.values(sizes || {})) count += Number(qty) || 0;
  }
  return count;
};

const sendWhatsAppReminder = async (user, itemCount) => {
  const destination = `${COUNTRY_CODE}${user.phone}`;
  const templateParams = [
    user.name || 'there',
    String(itemCount),
    COUPON || 'your cart',
    SITE_URL,
  ];

  const payload = {
    apiKey: process.env.AISENSY_API_KEY,
    campaignName: process.env.AISENSY_ABANDONED_CAMPAIGN,
    destination,
    userName: user.name || 'Customer',
    templateParams,
    source: 'abandoned-cart',
    media: {},
    buttons: [],
    carouselCards: [],
    location: {},
  };

  const response = await fetch('https://backend.aisensy.com/campaign/t1/api/v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(JSON.stringify(result));
  return result;
};

const run = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
  await mongoose.connect(`${mongoUri}/inkdapper`);
  console.log(`MongoDB connected. Mode: ${ENABLED ? 'SEND' : 'DRY-RUN'}`);

  const now = Date.now();
  const windowStart = new Date(now - MAX_AGE_MS);
  const windowEnd = new Date(now - MIN_AGE_MS);

  // Candidates: cart touched inside the window, and not already reminded for
  // this cart activity.
  const candidates = await userModel.find({
    cartUpdatedAt: { $gte: windowStart, $lte: windowEnd },
    phone: { $exists: true, $ne: null },
  });

  let targeted = 0;
  let sent = 0;

  for (const user of candidates) {
    const items = cartItemCount(user.cartData);
    if (items < 1) continue;

    // Skip if we already notified since the last cart change.
    if (user.abandonedCartNotifiedAt && user.cartUpdatedAt &&
        user.abandonedCartNotifiedAt >= user.cartUpdatedAt) {
      continue;
    }

    targeted++;

    if (!ENABLED) {
      console.log(`[DRY-RUN] Would remind ${user.name} (${user.phone}) — ${items} item(s) in cart`);
      continue;
    }

    try {
      await sendWhatsAppReminder(user, items);
      user.abandonedCartNotifiedAt = new Date();
      await user.save();
      sent++;
      console.log(`Reminder sent to ${user.name} (${user.phone})`);
    } catch (err) {
      console.error(`Failed to remind ${user.phone}:`, err.message);
    }
  }

  console.log(`\nDone. Candidates in window: ${candidates.length}, with items: ${targeted}, messaged: ${sent}.`);
  await mongoose.connection.close();
  process.exit(0);
};

run().catch(async (err) => {
  console.error('Abandoned-cart job failed:', err);
  try { await mongoose.connection.close(); } catch (_) {}
  process.exit(1);
});

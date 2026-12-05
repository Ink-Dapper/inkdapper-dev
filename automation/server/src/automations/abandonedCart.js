import { Enrollment } from '../models/index.js';
import { store, cartItemCount, productUrl, firstImage } from '../store/index.js';
import { reachCustomer, convertEnrollments, toCustomer, CHANNEL_MODE_OPTIONS, siteLink } from './helpers.js';
import { config } from '../config.js';

const KEY = 'abandoned_cart';
const MAX_AGE_HOURS = 96;

export default {
  key: KEY,
  name: 'Abandoned Cart Recovery',
  category: 'Sales',
  impact: 'high',
  icon: 'ShoppingCart',
  description:
    'Brings back shoppers who added items to cart but did not check out — 3 timed reminders, the last one with a coupon. Stops automatically when they order.',
  channels: ['whatsapp', 'email'],
  events: ['order.placed'],
  schedule: () => ({ everyMinutes: 15 }),
  defaults: {
    firstDelayHours: 1,
    secondDelayHours: 24,
    thirdDelayHours: 48,
    couponCode: config.storeDefaults.abandonedCoupon,
    firstChannel: 'whatsapp_else_email',
    secondChannel: 'email',
    thirdChannel: 'whatsapp_else_email',
    // Reuses the store's existing AiSensy abandoned-cart campaign, if configured
    reminderCampaign: config.storeDefaults.abandonedCampaign,
    finalCampaign: '',
  },
  fields: [
    { key: 'firstDelayHours', label: 'Reminder 1 after (hours)', type: 'number', min: 1 },
    { key: 'firstChannel', label: 'Reminder 1 channel', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'secondDelayHours', label: 'Reminder 2 after (hours)', type: 'number', min: 2 },
    { key: 'secondChannel', label: 'Reminder 2 channel', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'thirdDelayHours', label: 'Final reminder after (hours)', type: 'number', min: 3 },
    { key: 'thirdChannel', label: 'Final reminder channel', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'couponCode', label: 'Coupon in final reminder', type: 'text' },
    {
      key: 'reminderCampaign',
      label: 'AiSensy campaign — reminder',
      type: 'text',
      help: 'Template vars (same as the old abandoned-cart template): {{1}} name, {{2}} item count, {{3}} coupon code (or "your cart"), {{4}} cart link',
    },
    {
      key: 'finalCampaign',
      label: 'AiSensy campaign — final + coupon',
      type: 'text',
      help: 'Same 4 variables. Leave blank to reuse the reminder campaign for the final message.',
    },
  ],

  async onEvent(event) {
    if (event.type !== 'order.placed' || !event.payload.userId) return { status: 'ignored' };
    const n = await convertEnrollments(KEY, event.payload.userId, event.payload.amount, 7);
    return n ? { status: 'converted', note: `Recovered cart — ${n} sequence(s) marked converted` } : { status: 'ignored' };
  },

  async onSchedule({ config, settings }) {
    const now = Date.now();
    const d1 = Math.max(1, Number(config.firstDelayHours) || 1) * 3600000;
    const d2 = Math.max(Number(config.secondDelayHours) || 24, 2) * 3600000;
    const d3 = Math.max(Number(config.thirdDelayHours) || 48, 3) * 3600000;

    const candidates = await store.usersWithCartUpdatedBetween(new Date(now - MAX_AGE_HOURS * 3600000), new Date(now - d1));
    let sent = 0;
    let processed = 0;

    for (const user of candidates) {
      const items = cartItemCount(user.cartData);
      const key = new Date(user.cartUpdatedAt).toISOString();
      const userId = String(user._id);

      // New cart activity replaces any older running sequence for this user
      await Enrollment.updateMany(
        { automation: KEY, subjectId: userId, status: 'active', key: { $ne: key } },
        { status: 'cancelled', nextAt: null }
      );

      let enr = await Enrollment.findOne({ automation: KEY, subjectId: userId, key });
      if (enr && enr.status !== 'active') continue;

      if (!items) {
        if (enr) await Enrollment.updateOne({ _id: enr._id }, { status: 'cancelled' });
        continue;
      }

      const order = await store.hasOrderSince(userId, user.cartUpdatedAt);
      if (order) {
        if (enr) await Enrollment.updateOne({ _id: enr._id }, { status: 'converted', convertedAt: new Date(), revenue: order.amount || 0 });
        continue;
      }

      if (!enr) {
        try {
          enr = await Enrollment.create({ automation: KEY, subjectId: userId, key, step: 0, data: { items } });
        } catch (err) {
          if (err.code === 11000) continue; // created concurrently
          throw err;
        }
      }

      const age = now - new Date(user.cartUpdatedAt).getTime();
      const step = enr.step;
      const due = (step === 0 && age >= d1) || (step === 1 && age >= d2) || (step === 2 && age >= d3);
      if (!due) continue;
      processed++;

      const productIds = Object.keys(user.cartData || {});
      const products = (await store.getProductsByIds(productIds)).map((p) => ({
        name: p.name,
        price: p.price,
        image: firstImage(p),
        url: productUrl(p),
      }));
      const cartUrl = siteLink('/cart');
      const customer = toCustomer(user);
      const coupon = config.couponCode || '';
      const isFinal = step === 2;

      const result = await reachCustomer({
        automation: KEY,
        settings,
        customer,
        category: 'marketing',
        mode: [config.firstChannel, config.secondChannel, config.thirdChannel][step],
        dedupeKey: `${KEY}:${userId}:${key}:${step}`,
        vars: { coupon, items },
        whatsapp: {
          campaignName: isFinal ? config.finalCampaign || config.reminderCampaign : config.reminderCampaign,
          // Same order as the store's original abandoned-cart template: name, items, coupon, link
          params: [customer.name || 'there', String(items), coupon || 'your cart', cartUrl],
          preview: isFinal
            ? 'Hi {{name}}, last call! Use {{coupon}} to complete your order.'
            : 'Hi {{name}}, your {{items}} item(s) are still waiting in your cart.',
        },
        email: {
          subject: isFinal
            ? coupon
              ? `Last call, {{name}} — ${coupon} inside 🎁`
              : 'Last call — your cart is about to expire'
            : step === 0
              ? 'You left something behind 👀'
              : 'Still thinking it over, {{name}}?',
          heading: isFinal ? 'Your cart is about to expire' : 'Your cart misses you',
          text: isFinal
            ? `Hi {{name}},\n\nWe saved your picks one last time.${coupon ? ` Use code ${coupon} at checkout for an extra discount — valid for a short time only.` : ''}\n\nSizes sell out fast, so grab them while they last.`
            : `Hi {{name}},\n\nYou left ${items} item(s) in your cart. They're still here — but popular sizes don't stay for long.\n\nCash on delivery and easy returns available.`,
          cta: { label: isFinal ? 'Claim my discount' : 'Complete my order', url: cartUrl },
          products,
        },
      });

      if (result.status === 'deferred') continue; // quiet hours — retry next tick
      const nextStep = step + 1;
      await Enrollment.updateOne(
        { _id: enr._id },
        { step: nextStep, status: nextStep >= 3 ? 'completed' : 'active', $set: { [`data.step${step}`]: result.status } }
      );
      if (result.status === 'sent' || result.status === 'simulated') sent++;
    }

    return { note: `${candidates.length} carts checked, ${processed} due, ${sent} reminders sent` };
  },
};

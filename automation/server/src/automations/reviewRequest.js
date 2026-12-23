import { Enrollment } from '../models/index.js';
import { store, productUrl, firstImage } from '../store/index.js';
import { reachCustomer, toCustomer, delivered, siteLink, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'review_request';

export default {
  key: KEY,
  name: 'Review & UGC Requests',
  category: 'Retention',
  impact: 'medium',
  icon: 'Star',
  description:
    'A few days after delivery, asks every customer for a review and to tag you on Instagram — more social proof on product pages, free content for your UGC wall, and (with a Google review link set) more Google reviews for your Business Profile.',
  channels: ['whatsapp', 'email'],
  events: ['order.status_changed'],
  schedule: () => ({ everyMinutes: 60 }),
  defaults: {
    delayDays: 3,
    channelMode: 'whatsapp_else_email',
    whatsappCampaign: '',
    googleReviewUrl: '',
    incentiveText: 'Post a photo review and tag us on Instagram for a surprise discount on your next order!',
  },
  fields: [
    { key: 'delayDays', label: 'Ask after delivery (days)', type: 'number', min: 1 },
    { key: 'channelMode', label: 'Send via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'whatsappCampaign', label: 'AiSensy campaign', type: 'text', help: 'Template vars: {{1}} name, {{2}} product name, {{3}} review link' },
    { key: 'googleReviewUrl', label: 'Google review link (optional)', type: 'text', help: 'Google Business Profile → "Ask for reviews" → copy the g.page/r/…/review link. Added to the email with no incentive attached, as Google requires.' },
    { key: 'incentiveText', label: 'Incentive line (email, site/Instagram reviews only)', type: 'textarea' },
  ],

  async onEvent(event, { config }) {
    if (event.type !== 'order.status_changed' || event.payload.status !== 'Delivered') return { status: 'ignored' };
    const { orderId } = event.payload;
    const order = await store.getOrder(orderId);
    if (!order) return { status: 'skipped', note: 'order not found' };
    try {
      await Enrollment.create({
        automation: KEY,
        subjectId: String(orderId),
        key: 'delivered',
        nextAt: new Date(Date.now() + Math.max(1, Number(config.delayDays) || 3) * 86400000),
        data: { userId: String(order.userId) },
      });
      return { status: 'scheduled', note: `review request in ${config.delayDays} day(s)` };
    } catch (err) {
      if (err.code === 11000) return { status: 'ignored', note: 'already scheduled' };
      throw err;
    }
  },

  async onSchedule({ config, settings }) {
    const due = await Enrollment.find({ automation: KEY, status: 'active', nextAt: { $lte: new Date() } }).limit(100);
    let sent = 0;
    for (const enr of due) {
      const order = await store.getOrder(enr.subjectId);
      const user = order && (await store.getUser(order.userId));
      if (!order || !user || /cancel|return/i.test(order.status || '') || /requested|approved|completed/i.test(order.returnOrderStatus || '')) {
        await Enrollment.updateOne({ _id: enr._id }, { status: 'cancelled', nextAt: null });
        continue;
      }
      const productIds = (order.items || []).map((i) => i._id).filter(Boolean);
      const products = await store.getProductsByIds(productIds);
      const main = products[0];
      const reviewUrl = main ? `${productUrl(main)}#reviews` : siteLink('/orders');
      const customer = toCustomer(user);

      const result = await reachCustomer({
        automation: KEY,
        settings,
        customer,
        mode: config.channelMode,
        category: 'marketing',
        dedupeKey: `${KEY}:${enr.subjectId}`,
        vars: { product: main?.name || 'your order' },
        whatsapp: {
          campaignName: config.whatsappCampaign,
          params: [customer.name || 'there', main?.name || 'your order', reviewUrl],
          preview: 'Hi {{name}}, how do you like {{product}}? Leave a quick review!',
        },
        email: {
          subject: 'How are you liking {{product}}, {{name}}?',
          heading: 'Loving your new fit?',
          text: `Hi {{name}},\n\nIt's been a few days since your order arrived. We'd love to know what you think — your review helps other shoppers pick the right size and style.\n\n${config.googleReviewUrl ? `Got one more minute? Your honest rating of Ink Dapper on Google helps a small brand get found: ${config.googleReviewUrl}\n\n` : ''}${config.incentiveText || ''}`,
          cta: { label: 'Write a review', url: reviewUrl },
          products: products.slice(0, 3).map((p) => ({ name: p.name, image: firstImage(p), url: `${productUrl(p)}#reviews` })),
        },
      });
      if (result.status === 'deferred') continue;
      await Enrollment.updateOne({ _id: enr._id }, { status: 'completed', nextAt: null, step: 1, 'data.result': result.status });
      if (delivered(result.status)) sent++;
    }
    return { note: `${due.length} due, ${sent} review requests sent` };
  },
};

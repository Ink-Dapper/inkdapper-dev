import { Enrollment } from '../models/index.js';
import { store } from '../store/index.js';
import { reachCustomer, toCustomer, convertEnrollments, siteLink, delivered, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'welcome_series';

export default {
  key: KEY,
  name: 'Welcome & First-Order Nudge',
  category: 'Sales',
  impact: 'medium',
  icon: 'PartyPopper',
  description:
    'Welcomes every new signup with a first-order coupon, then nudges them once more after a few days if they still have not ordered.',
  channels: ['whatsapp', 'email'],
  events: ['user.registered', 'order.placed'],
  schedule: () => ({ everyMinutes: 30 }),
  defaults: {
    couponCode: 'WELCOME10',
    welcomeChannel: 'email',
    welcomeCampaign: '',
    reminderDays: 3,
    reminderChannel: 'whatsapp_else_email',
    reminderCampaign: '',
  },
  fields: [
    { key: 'couponCode', label: 'First-order coupon', type: 'text' },
    { key: 'welcomeChannel', label: 'Welcome message via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'welcomeCampaign', label: 'AiSensy campaign — welcome', type: 'text', help: 'Template vars: {{1}} name, {{2}} coupon, {{3}} shop link' },
    { key: 'reminderDays', label: 'Nudge after (days, if no order)', type: 'number', min: 1 },
    { key: 'reminderChannel', label: 'Nudge via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'reminderCampaign', label: 'AiSensy campaign — nudge', type: 'text', help: 'Template vars: {{1}} name, {{2}} coupon, {{3}} shop link' },
  ],

  async onEvent(event, { config, settings }) {
    if (event.type === 'order.placed') {
      const n = await convertEnrollments(KEY, event.payload.userId, event.payload.amount, 30);
      return n ? { status: 'converted', note: 'first order after welcome series' } : { status: 'ignored' };
    }
    if (event.type !== 'user.registered') return { status: 'ignored' };

    const user = await store.getUser(event.payload.userId);
    if (!user) return { status: 'skipped', note: 'user not found' };

    let enr;
    try {
      enr = await Enrollment.create({
        automation: KEY,
        subjectId: String(user._id),
        key: 'signup',
        step: 1,
        nextAt: new Date(Date.now() + Math.max(1, Number(config.reminderDays) || 3) * 86400000),
      });
    } catch (err) {
      if (err.code === 11000) return { status: 'ignored', note: 'already enrolled' };
      throw err;
    }

    const customer = toCustomer(user);
    const coupon = config.couponCode || '';
    const shop = siteLink('/collection');
    const result = await reachCustomer({
      automation: KEY,
      settings,
      customer,
      mode: config.welcomeChannel,
      category: 'transactional',
      dedupeKey: `${KEY}:${customer.id}:welcome`,
      vars: { coupon },
      whatsapp: {
        campaignName: config.welcomeCampaign,
        params: [customer.name || 'there', coupon, shop],
        preview: 'Welcome to the crew, {{name}}! Use {{coupon}} on your first order.',
      },
      email: {
        subject: coupon ? 'Welcome to {{brand}}, {{name}} — {{coupon}} inside 🎁' : 'Welcome to {{brand}}, {{name}}!',
        heading: 'Welcome to the crew!',
        text: `Hi {{name}},\n\nThanks for joining {{brand}} — oversized tees, acid-wash drops and custom designs you can create with AI.\n\n${coupon ? `Here's a little welcome gift: use code ${coupon} on your first order.` : 'Have a look at our latest drops.'}`,
        cta: { label: 'Start shopping', url: shop },
      },
    });
    await Enrollment.updateOne({ _id: enr._id }, { 'data.welcome': result.status });
    return { status: result.status, note: 'welcome sent' };
  },

  async onSchedule({ config, settings }) {
    const due = await Enrollment.find({ automation: KEY, status: 'active', step: 1, nextAt: { $lte: new Date() } }).limit(200);
    let sent = 0;
    for (const enr of due) {
      if ((await store.orderCount(enr.subjectId)) > 0) {
        await Enrollment.updateOne({ _id: enr._id }, { status: 'converted', convertedAt: new Date(), nextAt: null });
        continue;
      }
      const user = await store.getUser(enr.subjectId);
      if (!user) {
        await Enrollment.updateOne({ _id: enr._id }, { status: 'cancelled', nextAt: null });
        continue;
      }
      const customer = toCustomer(user);
      const coupon = config.couponCode || '';
      const shop = siteLink('/collection');
      const result = await reachCustomer({
        automation: KEY,
        settings,
        customer,
        mode: config.reminderChannel,
        category: 'marketing',
        dedupeKey: `${KEY}:${customer.id}:nudge`,
        vars: { coupon },
        whatsapp: {
          campaignName: config.reminderCampaign,
          params: [customer.name || 'there', coupon, shop],
          preview: 'Hi {{name}}, your welcome code {{coupon}} is still waiting!',
        },
        email: {
          subject: coupon ? 'Your {{coupon}} code is still waiting, {{name}}' : "Found something you like, {{name}}?",
          heading: 'Your welcome gift is still here',
          text: `Hi {{name}},\n\nJust a reminder — ${coupon ? `your first-order code ${coupon} is still active.` : 'our newest drops just landed.'}\n\nFree-size guide, COD and easy returns on every order.`,
          cta: { label: 'Shop new arrivals', url: shop },
        },
      });
      if (result.status === 'deferred') continue;
      await Enrollment.updateOne({ _id: enr._id }, { status: 'completed', step: 2, nextAt: null, 'data.nudge': result.status });
      if (delivered(result.status)) sent++;
    }
    return { note: `${due.length} due, ${sent} nudges sent` };
  },
};

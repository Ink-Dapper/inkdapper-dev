import { Enrollment, Message } from '../models/index.js';
import { store, istDateKey } from '../store/index.js';
import { reachCustomer, toCustomer, convertEnrollments, siteLink, delivered, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'win_back';

export default {
  key: KEY,
  name: 'Win-Back Lapsed Customers',
  category: 'Retention',
  impact: 'medium',
  icon: 'RotateCcw',
  description:
    'Every day, finds past buyers who have not ordered for a while and sends them a personal "we miss you" offer. Each customer is contacted at most once per cooldown period.',
  channels: ['whatsapp', 'email'],
  events: ['order.placed'],
  schedule: (cfg) => ({ dailyHour: Number(cfg.runHour) || 11 }),
  defaults: {
    inactiveDays: 60,
    cooldownDays: 45,
    couponCode: 'MISSYOU15',
    channelMode: 'whatsapp_else_email',
    whatsappCampaign: '',
    maxPerRun: 100,
    runHour: 11,
  },
  fields: [
    { key: 'inactiveDays', label: 'Customer is lapsed after (days without order)', type: 'number', min: 14 },
    { key: 'cooldownDays', label: 'Do not contact again for (days)', type: 'number', min: 7 },
    { key: 'couponCode', label: 'Win-back coupon', type: 'text' },
    { key: 'channelMode', label: 'Send via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'whatsappCampaign', label: 'AiSensy campaign', type: 'text', help: 'Template vars: {{1}} name, {{2}} coupon, {{3}} shop link' },
    { key: 'maxPerRun', label: 'Max customers per day', type: 'number', min: 1 },
    { key: 'runHour', label: 'Run daily at (hour, IST 0-23)', type: 'number', min: 0, max: 23 },
  ],

  async onEvent(event) {
    if (event.type !== 'order.placed') return { status: 'ignored' };
    const n = await convertEnrollments(KEY, event.payload.userId, event.payload.amount, 14);
    return n ? { status: 'converted', note: 'customer came back after win-back offer' } : { status: 'ignored' };
  },

  async onSchedule({ config, settings }) {
    const inactiveDays = Math.max(14, Number(config.inactiveDays) || 60);
    const cooldown = Math.max(7, Number(config.cooldownDays) || 45) * 86400000;
    const max = Math.max(1, Number(config.maxPerRun) || 100);
    const lapsed = await store.lapsedCustomers(inactiveDays, max * 5);

    const coupon = config.couponCode || '';
    const shop = siteLink('/collection');
    const today = istDateKey(Date.now());
    let sent = 0;
    let considered = 0;

    for (const row of lapsed) {
      if (sent >= max) break;
      const customer = toCustomer(row.user);
      const contactedRecently = await Message.exists({
        automation: KEY,
        customerId: customer.id,
        status: { $in: ['sent', 'simulated'] },
        createdAt: { $gte: new Date(Date.now() - cooldown) },
      });
      if (contactedRecently) continue;
      considered++;

      const result = await reachCustomer({
        automation: KEY,
        settings,
        customer,
        mode: config.channelMode,
        category: 'marketing',
        dedupeKey: `${KEY}:${customer.id}:${today}`,
        vars: { coupon },
        whatsapp: {
          campaignName: config.whatsappCampaign,
          params: [customer.name || 'there', coupon, shop],
          preview: 'Hi {{name}}, we miss you! Here is {{coupon}} for your next order.',
        },
        email: {
          subject: coupon ? 'We miss you, {{name}} — {{coupon}} is yours' : 'We miss you, {{name}}!',
          heading: "It's been a while 👋",
          text: `Hi {{name}},\n\nWe've dropped a lot of new styles since your last order — fresh oversized fits, acid-wash colours and custom AI designs.\n\n${coupon ? `Come back with code ${coupon} for something extra off.` : 'Come take a look!'}`,
          cta: { label: 'See what is new', url: shop },
        },
      });
      if (delivered(result.status)) {
        sent++;
        await Enrollment.create({ automation: KEY, subjectId: customer.id, key: today, status: 'active' }).catch(() => {});
      }
      if (result.status === 'deferred') break; // quiet hours — try again tomorrow
    }
    return { note: `${lapsed.length} lapsed customers, ${considered} eligible, ${sent} contacted` };
  },
};

import { CodCheck } from '../models/index.js';
import { store } from '../store/index.js';
import { randomToken } from '../services/tokens.js';
import { notifyOwner } from '../services/channels.js';
import { config } from '../config.js';
import { reachCustomer, toCustomer, shortId, inr, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'cod_confirmation';

export const codConfirmUrl = (token) => `${config.publicUrl}/c/${token}`;

export default {
  key: KEY,
  name: 'COD Order Verification',
  category: 'Sales',
  impact: 'high',
  icon: 'ShieldCheck',
  description:
    'Every Cash-on-Delivery order gets a one-tap "Confirm / Cancel" link. Unconfirmed orders are flagged to you on Telegram before you ship — cuts fake orders and RTO losses.',
  channels: ['whatsapp', 'email', 'telegram'],
  events: ['order.placed'],
  schedule: () => ({ everyMinutes: 30 }),
  defaults: {
    channelMode: 'whatsapp_else_email',
    whatsappCampaign: '',
    escalateAfterHours: 6,
    expireAfterHours: 48,
  },
  fields: [
    { key: 'channelMode', label: 'Send confirmation via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'whatsappCampaign', label: 'AiSensy campaign', type: 'text', help: 'Template vars: {{1}} name, {{2}} order no., {{3}} amount, {{4}} confirm link' },
    { key: 'escalateAfterHours', label: 'Alert me if not confirmed within (hours)', type: 'number', min: 1 },
    { key: 'expireAfterHours', label: 'Mark "no response" after (hours)', type: 'number', min: 2 },
  ],

  async onEvent(event, { config: cfg, settings }) {
    const p = event.payload;
    if (event.type !== 'order.placed' || String(p.paymentMethod).toUpperCase() !== 'COD' || !p.orderId) return { status: 'ignored' };

    const exists = await CodCheck.exists({ orderId: String(p.orderId) });
    if (exists) return { status: 'ignored', note: 'already created' };

    const user = await store.getUser(p.userId);
    const order = await store.getOrder(p.orderId);
    const customer = user ? toCustomer(user) : { id: p.userId, name: order?.address?.firstName || '', phone: order?.address?.phone, email: order?.address?.email };
    if (!customer.phone && order?.address?.phone) customer.phone = order.address.phone;
    if (!customer.email && order?.address?.email) customer.email = order.address.email;

    const amount = Number(p.amount ?? order?.amount ?? 0);
    const items = (order?.items || p.items || []).map((i) => ({ name: i.name || 'Custom Design', size: i.size, quantity: i.quantity, price: i.price }));

    const check = await CodCheck.create({
      orderId: String(p.orderId),
      userId: String(p.userId || ''),
      customerName: customer.name,
      phone: customer.phone,
      email: customer.email,
      amount,
      items,
      token: randomToken(),
    });

    const link = codConfirmUrl(check.token);
    const result = await reachCustomer({
      automation: KEY,
      settings,
      customer,
      mode: cfg.channelMode,
      category: 'transactional',
      dedupeKey: `${KEY}:${p.orderId}`,
      vars: { order: shortId(p.orderId), amount: inr(amount) },
      whatsapp: {
        campaignName: cfg.whatsappCampaign,
        params: [customer.name || 'there', `#${shortId(p.orderId)}`, inr(amount), link],
        preview: 'Hi {{name}}, please confirm your COD order {{order}} ({{amount}}).',
      },
      email: {
        subject: 'Please confirm your order #{{order}}',
        heading: 'One tap to confirm your order',
        text: `Hi {{name}},\n\nThanks for ordering with us! Your Cash-on-Delivery order #{{order}} for {{amount}} is ready to be packed.\n\nPlease confirm it so we can ship it right away. Didn't place this order? You can cancel it from the same page.`,
        cta: { label: 'Confirm my order', url: link },
      },
    });
    return { status: result.status, note: `COD check created (${result.status})` };
  },

  async onSchedule({ config: cfg }) {
    const now = Date.now();
    const escalateMs = Math.max(1, Number(cfg.escalateAfterHours) || 6) * 3600000;
    const expireMs = Math.max(2, Number(cfg.expireAfterHours) || 48) * 3600000;

    const toEscalate = await CodCheck.find({
      status: 'pending',
      escalatedAt: null,
      createdAt: { $lte: new Date(now - escalateMs) },
    }).limit(50);

    for (const c of toEscalate) {
      await notifyOwner(
        `⚠️ <b>COD order not confirmed</b>\nOrder #${shortId(c.orderId)} · ${inr(c.amount)}\n${c.customerName || 'Customer'} · ${c.phone || 'no phone'}\nNo response for ${cfg.escalateAfterHours}h — call before shipping.`,
        { automation: KEY, dedupeKey: `${KEY}:escalate:${c.orderId}` }
      );
      c.escalatedAt = new Date();
      await c.save();
    }

    const expired = await CodCheck.updateMany(
      { status: 'pending', createdAt: { $lte: new Date(now - expireMs) } },
      { status: 'no_response' }
    );

    return { note: `${toEscalate.length} escalated, ${expired.modifiedCount || 0} marked no-response` };
  },
};

import { Lead } from '../models/index.js';
import { notifyOwner } from '../services/channels.js';
import { aiAvailable, generateBulkQuote } from '../services/ai.js';
import { escapeHtml } from '../services/emailTemplate.js';
import { reachCustomer, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'bulk_leads';

export default {
  key: KEY,
  name: 'Bulk Order Lead Assistant',
  category: 'Sales',
  impact: 'high',
  icon: 'Briefcase',
  description:
    'Every bulk / corporate enquiry becomes a lead: instant Telegram alert to you, an automatic "we got your request" reply, an AI-drafted quote ready to send, and a reminder if nobody follows up.',
  channels: ['telegram', 'email', 'whatsapp'],
  events: ['bulk.enquiry'],
  schedule: () => ({ everyMinutes: 60 }),
  defaults: {
    sendAcknowledgement: true,
    ackChannel: 'email',
    ackCampaign: '',
    autoDraftQuote: true,
    priceHint: '',
    followUpHours: 24,
  },
  fields: [
    { key: 'sendAcknowledgement', label: 'Auto-reply to the customer', type: 'boolean' },
    { key: 'ackChannel', label: 'Auto-reply via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'ackCampaign', label: 'AiSensy campaign — auto-reply', type: 'text', help: 'Template vars: {{1}} name, {{2}} quantity' },
    { key: 'autoDraftQuote', label: 'Draft a quote with AI', type: 'boolean' },
    { key: 'priceHint', label: 'Pricing guidance for AI quotes', type: 'textarea', help: 'e.g. "₹349/pc for 50-99 pcs, ₹299/pc for 100+, single-colour front print". Leave blank and AI will not quote prices.' },
    { key: 'followUpHours', label: 'Remind me if lead still "new" after (hours)', type: 'number', min: 1 },
  ],

  async onEvent(event, { config, settings }) {
    if (event.type !== 'bulk.enquiry') return { status: 'ignored' };
    const p = event.payload;
    const lead = await Lead.create({
      name: p.name,
      phone: p.phone,
      email: p.email,
      organization: p.organization,
      quantity: Number(p.quantity) || 0,
      productType: p.productType,
      message: String(p.message || '').slice(0, 2000),
    });

    await notifyOwner(
      `💼 <b>New bulk enquiry</b>\n${escapeHtml(lead.name)}${lead.organization ? ` · ${escapeHtml(lead.organization)}` : ''}\n` +
        `Qty: <b>${lead.quantity}</b> · ${escapeHtml(lead.productType || 'any')}\n📞 ${escapeHtml(lead.phone)}${lead.email ? `\n✉️ ${escapeHtml(lead.email)}` : ''}\n` +
        `${lead.message ? `\n“${escapeHtml(lead.message.slice(0, 300))}”` : ''}`,
      { automation: KEY, dedupeKey: `${KEY}:alert:${lead._id}` }
    );

    if (config.sendAcknowledgement) {
      await reachCustomer({
        automation: KEY,
        settings,
        customer: { id: '', name: lead.name, phone: lead.phone, email: lead.email },
        mode: config.ackChannel,
        category: 'transactional',
        dedupeKey: `${KEY}:ack:${lead._id}`,
        vars: { qty: lead.quantity },
        whatsapp: {
          campaignName: config.ackCampaign,
          params: [lead.name || 'there', String(lead.quantity)],
          preview: 'Hi {{name}}, we received your bulk enquiry for {{qty}} pcs.',
        },
        email: {
          subject: 'We received your bulk order request 👕',
          heading: 'Thanks for reaching out!',
          text: `Hi {{name}},\n\nWe've received your enquiry for {{qty}} pieces. Our team will get back to you with a quote shortly — usually within a few working hours.\n\nTo speed things up, reply with your logo/design files, the size split and your required delivery date.`,
        },
      });
    }

    if (config.autoDraftQuote && (await aiAvailable())) {
      // Draft in the background — the lead is already saved.
      generateBulkQuote(lead, config.priceHint)
        .then((q) => Lead.updateOne({ _id: lead._id }, { aiQuote: q }))
        .catch((err) => console.warn('[bulk_leads] AI quote failed:', err.message));
    }

    return { status: 'sent', note: `lead ${lead._id} created` };
  },

  async onSchedule({ config }) {
    const hours = Math.max(1, Number(config.followUpHours) || 24);
    const stale = await Lead.find({ status: 'new', followUps: 0, createdAt: { $lte: new Date(Date.now() - hours * 3600000) } }).limit(20);
    for (const lead of stale) {
      await notifyOwner(
        `⏰ <b>Bulk lead waiting ${hours}h+</b>\n${escapeHtml(lead.name)} · ${lead.quantity} pcs · 📞 ${escapeHtml(lead.phone)}\nOpen Autopilot → Leads to send the AI quote.`,
        { automation: KEY, dedupeKey: `${KEY}:followup:${lead._id}` }
      );
      lead.followUps = 1;
      await lead.save();
    }
    return { note: `${stale.length} follow-up reminder(s)` };
  },
};

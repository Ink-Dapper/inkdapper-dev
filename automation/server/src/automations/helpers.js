import { Enrollment } from '../models/index.js';
import { send, unsubscribeUrl, normalizeEmail } from '../services/channels.js';
import { emailLayout, fillPlaceholders, textToHtml } from '../services/emailTemplate.js';
import { config } from '../config.js';

export const CHANNEL_MODE_OPTIONS = [
  { value: 'whatsapp_else_email', label: 'WhatsApp (email if not possible)' },
  { value: 'whatsapp', label: 'WhatsApp only' },
  { value: 'email', label: 'Email only' },
  { value: 'both', label: 'WhatsApp + Email' },
];

export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';
export const shortId = (id) => String(id || '').slice(-6).toUpperCase();
export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
export const siteLink = (path = '') => `${config.siteUrl}${path}`;

const RANK = { sent: 5, simulated: 4, deferred: 3, failed: 2, skipped: 1, duplicate: 0 };

/**
 * Reach a customer on WhatsApp and/or email according to `mode`.
 *
 *  whatsapp: { campaignName, params, preview }   — skipped when campaignName is blank
 *  email:    { subject, heading, text | bodyHtml, cta, products }
 *
 * Returns the best status across channels (sent > simulated > deferred > failed > skipped).
 */
export const reachCustomer = async ({
  automation,
  mode = 'whatsapp_else_email',
  customer, // { id, name, phone, email }
  category = 'transactional',
  dedupeKey,
  whatsapp,
  email,
  settings,
  vars = {},
}) => {
  const allVars = { name: firstName(customer.name), brand: settings.general.brandName, ...vars };
  const waPossible = Boolean(whatsapp?.campaignName && customer.phone);
  const emailPossible = Boolean(email?.subject && normalizeEmail(customer.email));

  const useWa = mode === 'whatsapp' || mode === 'both' || (mode === 'whatsapp_else_email' && waPossible);
  const useEmail = mode === 'email' || mode === 'both' || (mode === 'whatsapp_else_email' && !waPossible);

  const results = [];
  const common = { category, automation, customerId: customer.id ? String(customer.id) : '', customerName: customer.name || '' };

  if (useWa && whatsapp?.campaignName) {
    results.push(
      await send({
        ...common,
        channel: 'whatsapp',
        to: customer.phone,
        dedupeKey: dedupeKey ? `${dedupeKey}:wa` : undefined,
        whatsapp: {
          campaignName: whatsapp.campaignName,
          params: whatsapp.params,
          preview: whatsapp.preview ? fillPlaceholders(whatsapp.preview, allVars) : undefined,
          media: whatsapp.media,
        },
      })
    );
  }

  if (useEmail && emailPossible) {
    const to = normalizeEmail(customer.email);
    const bodyHtml = email.bodyHtml ? fillPlaceholders(email.bodyHtml, allVars) : textToHtml(fillPlaceholders(email.text, allVars));
    results.push(
      await send({
        ...common,
        channel: 'email',
        to,
        dedupeKey: dedupeKey ? `${dedupeKey}:email` : undefined,
        email: {
          subject: fillPlaceholders(email.subject, allVars),
          html: emailLayout({
            brand: settings.general.brandName,
            heading: email.heading ? fillPlaceholders(email.heading, allVars) : '',
            bodyHtml,
            cta: email.cta,
            products: email.products || [],
            footerNote: email.footerNote || '',
            unsubscribeUrl: category === 'marketing' ? unsubscribeUrl(to) : '',
          }),
        },
      })
    );
  }

  if (!results.length) {
    return { status: 'skipped', reason: waPossible || emailPossible ? 'no channel for this mode' : 'no WhatsApp template / email for customer' };
  }
  return results.reduce((best, r) => (RANK[r.status] > RANK[best.status] ? r : best), results[0]);
};

export const delivered = (status) => status === 'sent' || status === 'simulated';

/** Attribute an order to active enrollments of an automation (conversion tracking). */
export const convertEnrollments = async (automation, userId, amount, withinDays = 14) => {
  const since = new Date(Date.now() - withinDays * 86400000);
  const res = await Enrollment.updateMany(
    { automation, subjectId: String(userId), status: { $in: ['active', 'completed'] }, createdAt: { $gte: since } },
    { status: 'converted', convertedAt: new Date(), revenue: Number(amount) || 0, nextAt: null }
  );
  return res.modifiedCount || 0;
};

/** Customer record from a store user document. */
export const toCustomer = (u) => ({ id: String(u._id), name: u.name || '', phone: u.phone ? String(u.phone) : '', email: u.email || '' });

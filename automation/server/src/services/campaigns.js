import { Campaign, CampaignRecipient } from '../models/index.js';
import { store } from '../store/index.js';
import { send, normalizeEmail, normalizePhone, unsubscribeUrl } from './channels.js';
import { getSettings } from './settings.js';
import { emailLayout, fillPlaceholders, textToHtml } from './emailTemplate.js';
import { config } from '../config.js';

const BATCH = 40;

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';

/** Parse the "test recipients" textarea: one email or phone per line, optional ", Name". */
const parseTestRecipients = (text) =>
  String(text || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, ...rest] = line.split(',');
      const v = id.trim();
      return { customerId: '', name: rest.join(',').trim(), email: v.includes('@') ? v : '', phone: v.includes('@') ? '' : v };
    });

export const resolveAudience = async (campaign) => {
  const { type, inactiveDays, testRecipients } = campaign.audience || {};
  const people = type === 'test' ? parseTestRecipients(testRecipients) : await store.audience({ type, inactiveDays });
  const settings = await getSettings();
  const seen = new Set();
  const out = [];
  for (const p of people) {
    const to = campaign.channel === 'email' ? normalizeEmail(p.email) : normalizePhone(p.phone, settings.whatsapp.countryCode);
    if (!to || seen.has(to)) continue;
    seen.add(to);
    out.push({ to, name: p.name, customerId: p.customerId });
  }
  return out;
};

/** Called by the scheduler every minute. */
export const runCampaigns = async () => {
  // 1. Start due scheduled campaigns
  const due = await Campaign.find({ status: 'scheduled', scheduledAt: { $lte: new Date() } }).limit(5);
  for (const c of due) {
    const claimed = await Campaign.findOneAndUpdate({ _id: c._id, status: 'scheduled' }, { status: 'sending', startedAt: new Date() }, { new: true });
    if (!claimed) continue;
    try {
      const recipients = await resolveAudience(claimed);
      if (recipients.length) {
        await CampaignRecipient.insertMany(
          recipients.map((r) => ({ ...r, campaignId: String(claimed._id) })),
          { ordered: false }
        ).catch((err) => {
          if (err.code !== 11000 && !err.writeErrors) throw err;
        });
      }
      claimed.stats.targeted = recipients.length;
      if (!recipients.length) {
        claimed.status = 'sent';
        claimed.completedAt = new Date();
        claimed.error = 'No recipients matched this audience';
      }
      await claimed.save();
    } catch (err) {
      claimed.status = 'failed';
      claimed.error = err.message;
      await claimed.save();
    }
  }

  // 2. Send the next batch for every campaign in progress
  const sending = await Campaign.find({ status: 'sending' });
  const settings = await getSettings();
  for (const c of sending) {
    const batch = await CampaignRecipient.find({ campaignId: String(c._id), status: 'pending' }).limit(BATCH);
    if (!batch.length) {
      await Campaign.updateOne({ _id: c._id }, { status: 'sent', completedAt: new Date() });
      continue;
    }
    const inc = { sent: 0, simulated: 0, failed: 0, skipped: 0 };
    for (const r of batch) {
      const vars = { name: firstName(r.name), brand: settings.general.brandName, site: config.siteUrl };
      const common = {
        category: 'marketing',
        automation: 'campaign',
        campaignId: String(c._id),
        customerId: r.customerId,
        customerName: r.name,
        to: r.to,
        dedupeKey: `campaign:${c._id}:${r.to}`,
      };
      const res =
        c.channel === 'email'
          ? await send({
              ...common,
              channel: 'email',
              email: {
                subject: fillPlaceholders(c.subject, vars),
                html: emailLayout({
                  brand: settings.general.brandName,
                  bodyHtml: textToHtml(fillPlaceholders(c.body, vars)),
                  cta: { label: 'Shop now', url: config.siteUrl },
                  unsubscribeUrl: unsubscribeUrl(r.to),
                }),
              },
            })
          : await send({
              ...common,
              channel: 'whatsapp',
              whatsapp: {
                campaignName: c.whatsappCampaign,
                params: [r.name || 'there', ...(c.whatsappParams || []).map((p) => fillPlaceholders(p, vars))],
                preview: fillPlaceholders(c.body || '', vars),
              },
            });

      if (res.status === 'deferred') {
        // Quiet hours — leave the rest pending; resumes automatically.
        break;
      }
      const bucket = res.status === 'duplicate' ? 'skipped' : res.status;
      if (bucket in inc) inc[bucket]++;
      await CampaignRecipient.updateOne({ _id: r._id }, { status: 'done', result: res.status });
    }
    const remaining = await CampaignRecipient.countDocuments({ campaignId: String(c._id), status: 'pending' });
    await Campaign.updateOne(
      { _id: c._id, status: 'sending' },
      {
        $inc: { 'stats.sent': inc.sent, 'stats.simulated': inc.simulated, 'stats.failed': inc.failed, 'stats.skipped': inc.skipped },
        ...(remaining ? {} : { $set: { status: 'sent', completedAt: new Date() } }),
      }
    );
  }
  return { started: due.length, running: sending.length };
};

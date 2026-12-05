import express from 'express';
import { ah, HttpError } from '../middleware.js';
import { Campaign, CampaignRecipient, ContentPost, Lead } from '../models/index.js';
import { store, firstImage } from '../store/index.js';
import { resolveAudience } from '../services/campaigns.js';
import { publishPost, publicImageUrl } from '../services/instagram.js';
import { send } from '../services/channels.js';
import { getSettings } from '../services/settings.js';
import { emailLayout, textToHtml } from '../services/emailTemplate.js';
import { aiAvailable, complete, generateBulkQuote, generateCampaignCopy, generateCaption, generateReviewReply } from '../services/ai.js';
import { fallbackCaption, nextSlot } from '../automations/instagramAutopost.js';
import { getAutomationState } from '../engine.js';
import { autopilotStats } from '../services/metrics.js';

const router = express.Router();
const DAY = 86400000;

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

// ── Campaigns ───────────────────────────────────────────────────────────────
const CAMPAIGN_FIELDS = ['name', 'channel', 'audience', 'subject', 'body', 'whatsappCampaign', 'whatsappParams'];

const validateCampaign = (c) => {
  if (!c.name?.trim()) throw new HttpError(400, 'Give the campaign a name');
  if (!['email', 'whatsapp'].includes(c.channel)) throw new HttpError(400, 'Channel must be email or whatsapp');
  if (c.channel === 'email' && (!c.subject?.trim() || !c.body?.trim())) throw new HttpError(400, 'Email campaigns need a subject and a message');
  if (c.channel === 'whatsapp' && !c.whatsappCampaign?.trim()) throw new HttpError(400, 'WhatsApp campaigns need an approved AiSensy campaign name');
  if (c.audience?.type === 'test' && !c.audience.testRecipients?.trim()) throw new HttpError(400, 'Add at least one test recipient');
};

router.get(
  '/campaigns',
  ah(async (req, res) => res.json({ success: true, items: await Campaign.find({}).sort({ createdAt: -1 }).limit(200).lean() }))
);

router.post(
  '/campaigns',
  ah(async (req, res) => {
    const data = pick(req.body || {}, CAMPAIGN_FIELDS);
    if (!data.name) data.name = 'Untitled campaign';
    const c = await Campaign.create({ ...data, status: 'draft' });
    res.json({ success: true, campaign: c });
  })
);

router.get(
  '/campaigns/:id',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id).lean();
    if (!c) throw new HttpError(404, 'Campaign not found');
    const pending = await CampaignRecipient.countDocuments({ campaignId: String(c._id), status: 'pending' });
    res.json({ success: true, campaign: c, pending });
  })
);

router.patch(
  '/campaigns/:id',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id);
    if (!c) throw new HttpError(404, 'Campaign not found');
    if (!['draft', 'scheduled'].includes(c.status)) throw new HttpError(400, 'Only draft or scheduled campaigns can be edited');
    Object.assign(c, pick(req.body || {}, CAMPAIGN_FIELDS));
    await c.save();
    res.json({ success: true, campaign: c });
  })
);

router.post(
  '/campaigns/preview-audience',
  ah(async (req, res) => {
    const { channel = 'email', audience = {} } = req.body || {};
    const list = await resolveAudience({ channel, audience });
    res.json({ success: true, count: list.length, sample: list.slice(0, 5) });
  })
);

router.post(
  '/campaigns/:id/schedule',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id);
    if (!c) throw new HttpError(404, 'Campaign not found');
    if (!['draft', 'scheduled'].includes(c.status)) throw new HttpError(400, `Campaign is already ${c.status}`);
    validateCampaign(c);
    const when = req.body?.now ? new Date() : new Date(req.body?.scheduledAt);
    if (Number.isNaN(when.getTime())) throw new HttpError(400, 'Pick a valid date & time');
    c.scheduledAt = when;
    c.status = 'scheduled';
    c.error = '';
    await c.save();
    res.json({ success: true, campaign: c });
  })
);

router.post(
  '/campaigns/:id/cancel',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id);
    if (!c) throw new HttpError(404, 'Campaign not found');
    if (c.status === 'scheduled') c.status = 'draft';
    else if (c.status === 'sending') {
      c.status = 'cancelled';
      await CampaignRecipient.updateMany({ campaignId: String(c._id), status: 'pending' }, { status: 'done', result: 'cancelled' });
    } else throw new HttpError(400, `Cannot cancel a ${c.status} campaign`);
    await c.save();
    res.json({ success: true, campaign: c });
  })
);

router.post(
  '/campaigns/:id/duplicate',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id).lean();
    if (!c) throw new HttpError(404, 'Campaign not found');
    const copy = await Campaign.create({ ...pick(c, CAMPAIGN_FIELDS), name: `${c.name} (copy)`, status: 'draft' });
    res.json({ success: true, campaign: copy });
  })
);

router.delete(
  '/campaigns/:id',
  ah(async (req, res) => {
    const c = await Campaign.findById(req.params.id);
    if (!c) throw new HttpError(404, 'Campaign not found');
    if (c.status === 'sending') throw new HttpError(400, 'Cancel the campaign before deleting it');
    await CampaignRecipient.deleteMany({ campaignId: String(c._id) });
    await c.deleteOne();
    res.json({ success: true });
  })
);

// ── Instagram content queue ────────────────────────────────────────────────
router.get(
  '/products',
  ah(async (req, res) => {
    const items = await store.listProducts({ search: req.query.search || '', limit: 40 });
    res.json({ success: true, items: items.map((p) => ({ ...p, imageUrl: firstImage(p) })) });
  })
);

router.get(
  '/content',
  ah(async (req, res) => {
    const filter = req.query.status ? { status: req.query.status } : {};
    const items = await ContentPost.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ success: true, items: items.map((p) => ({ ...p, previewUrl: publicImageUrl(p) })) });
  })
);

router.post(
  '/content',
  ah(async (req, res) => {
    const { productId, imageUrl, caption } = req.body || {};
    let product = null;
    if (productId) product = await store.getProduct(productId);
    const img = imageUrl || firstImage(product);
    if (!img) throw new HttpError(400, 'Choose a product or paste an image URL');
    if (!/^https?:\/\//.test(img)) throw new HttpError(400, 'Image URL must start with http(s)://');
    const post = await ContentPost.create({
      productId: product ? String(product._id) : '',
      productName: product?.name || '',
      imageUrl: img,
      caption: caption || (product ? fallbackCaption(product, await getSettings()) : ''),
      status: 'draft',
      source: 'manual',
    });
    res.json({ success: true, post });
  })
);

router.patch(
  '/content/:id',
  ah(async (req, res) => {
    const post = await ContentPost.findById(req.params.id);
    if (!post) throw new HttpError(404, 'Post not found');
    if (['publishing', 'published'].includes(post.status)) throw new HttpError(400, 'Published posts cannot be edited');
    if (req.body.caption !== undefined) post.caption = String(req.body.caption).slice(0, 2200);
    if (req.body.imageUrl) post.imageUrl = req.body.imageUrl;
    await post.save();
    res.json({ success: true, post });
  })
);

router.post(
  '/content/:id/schedule',
  ah(async (req, res) => {
    const post = await ContentPost.findById(req.params.id);
    if (!post) throw new HttpError(404, 'Post not found');
    if (['publishing', 'published'].includes(post.status)) throw new HttpError(400, 'Already published');
    if (req.body?.unschedule) {
      post.status = 'draft';
      post.scheduledAt = undefined;
    } else {
      let when = req.body?.scheduledAt ? new Date(req.body.scheduledAt) : null;
      if (!when) {
        const st = await getAutomationState('instagram_autopost');
        when = await nextSlot(st.config.postHour);
      }
      if (Number.isNaN(when.getTime())) throw new HttpError(400, 'Invalid date');
      post.scheduledAt = when;
      post.status = 'scheduled';
      post.error = '';
    }
    await post.save();
    res.json({ success: true, post });
  })
);

router.post(
  '/content/:id/publish',
  ah(async (req, res) => {
    try {
      const post = await publishPost(req.params.id);
      res.json({ success: true, post });
    } catch (err) {
      throw new HttpError(400, err.message);
    }
  })
);

router.delete(
  '/content/:id',
  ah(async (req, res) => {
    await ContentPost.deleteOne({ _id: req.params.id, status: { $ne: 'publishing' } });
    res.json({ success: true });
  })
);

// ── Leads ───────────────────────────────────────────────────────────────────
router.get(
  '/leads',
  ah(async (req, res) => {
    const filter = req.query.status ? { status: req.query.status } : {};
    const [items, counts] = await Promise.all([
      Lead.find(filter).sort({ createdAt: -1 }).limit(300).lean(),
      Lead.aggregate([{ $group: { _id: '$status', n: { $sum: 1 }, value: { $sum: '$value' } } }]),
    ]);
    res.json({ success: true, items, counts: Object.fromEntries(counts.map((c) => [c._id, { n: c.n, value: c.value }])) });
  })
);

router.post(
  '/leads',
  ah(async (req, res) => {
    const data = pick(req.body || {}, ['name', 'phone', 'email', 'organization', 'quantity', 'productType', 'message', 'value', 'notes']);
    if (!data.name || !data.phone) throw new HttpError(400, 'Name and phone are required');
    res.json({ success: true, lead: await Lead.create({ ...data, source: 'manual' }) });
  })
);

router.patch(
  '/leads/:id',
  ah(async (req, res) => {
    const data = pick(req.body || {}, ['status', 'notes', 'value', 'aiQuote', 'name', 'phone', 'email', 'organization', 'quantity', 'productType']);
    if (data.status && !['new', 'contacted', 'quoted', 'won', 'lost'].includes(data.status)) throw new HttpError(400, 'Invalid status');
    if (data.status && data.status !== 'new') data.lastContactAt = new Date();
    const lead = await Lead.findByIdAndUpdate(req.params.id, data, { new: true });
    if (!lead) throw new HttpError(404, 'Lead not found');
    res.json({ success: true, lead });
  })
);

router.post(
  '/leads/:id/quote',
  ah(async (req, res) => {
    const lead = await Lead.findById(req.params.id);
    if (!lead) throw new HttpError(404, 'Lead not found');
    const st = await getAutomationState('bulk_leads');
    lead.aiQuote = await generateBulkQuote(lead, req.body?.priceHint ?? st.config.priceHint);
    await lead.save();
    res.json({ success: true, lead });
  })
);

router.post(
  '/leads/:id/send-quote',
  ah(async (req, res) => {
    const lead = await Lead.findById(req.params.id);
    if (!lead) throw new HttpError(404, 'Lead not found');
    const text = String(req.body?.text || lead.aiQuote || '').trim();
    if (!text) throw new HttpError(400, 'Write or generate a quote first');
    if (!lead.email) throw new HttpError(400, 'This lead has no email address — call or WhatsApp them instead');
    const settings = await getSettings();
    const r = await send({
      channel: 'email',
      category: 'transactional',
      automation: 'bulk_leads',
      to: lead.email,
      customerName: lead.name,
      email: {
        subject: `Your bulk order quote — ${settings.general.brandName}`,
        html: emailLayout({ brand: settings.general.brandName, bodyHtml: textToHtml(text) }),
      },
    });
    if (r.status === 'failed') throw new HttpError(400, `Email failed: ${r.reason}`);
    lead.aiQuote = text;
    lead.status = 'quoted';
    lead.lastContactAt = new Date();
    await lead.save();
    res.json({ success: true, lead, delivery: r.status });
  })
);

router.delete(
  '/leads/:id',
  ah(async (req, res) => {
    await Lead.deleteOne({ _id: req.params.id });
    res.json({ success: true });
  })
);

// ── AI studio ───────────────────────────────────────────────────────────────
router.get('/ai/status', ah(async (req, res) => res.json({ success: true, available: await aiAvailable() })));

router.post(
  '/ai/caption',
  ah(async (req, res) => {
    const { productId, tone, language, extra } = req.body || {};
    const product = await store.getProduct(productId);
    if (!product) throw new HttpError(400, 'Choose a product');
    res.json({ success: true, caption: await generateCaption({ product, tone, language, extra }) });
  })
);

router.post(
  '/ai/campaign-copy',
  ah(async (req, res) => {
    const { goal } = req.body || {};
    if (!goal?.trim()) throw new HttpError(400, 'Describe the goal of the message');
    res.json({ success: true, copy: await generateCampaignCopy(req.body) });
  })
);

router.get('/reviews/recent', ah(async (req, res) => res.json({ success: true, items: await store.recentReviews(25) })));

router.post(
  '/ai/review-reply',
  ah(async (req, res) => {
    const { rating, title, text, customer, language } = req.body || {};
    if (!text && !title) throw new HttpError(400, 'Paste the review text');
    res.json({ success: true, reply: await generateReviewReply({ rating: Number(rating) || 3, title, text, customer, language }) });
  })
);

router.post(
  '/ai/advisor',
  ah(async (req, res) => {
    const question = String(req.body?.question || '').trim();
    if (!question) throw new HttpError(400, 'Ask a question');
    const now = Date.now();
    const [last30, prev30, last7, ap30, counts] = await Promise.all([
      store.salesSummary(now - 30 * DAY, now),
      store.salesSummary(now - 60 * DAY, now - 30 * DAY),
      store.salesSummary(now - 7 * DAY, now),
      autopilotStats(new Date(now - 30 * DAY), new Date(now)),
      store.counts(),
    ]);
    const answer = await complete({
      system:
        'You are a practical D2C e-commerce growth advisor for a small Indian brand. Use ONLY the numbers provided; if data is missing, say so. ' +
        'Give specific, prioritised actions the owner can do this week (bullets), mention which Autopilot automation or campaign to use where relevant. Keep it under 250 words. Answer in the same language the question is asked in (English, Tamil or Tanglish).',
      prompt: `Store data (INR):\n${JSON.stringify({ last30, prev30, last7, autopilot30: ap30, totals: counts })}\n\nQuestion: ${question}`,
      maxTokens: 600,
      temperature: 0.5,
    });
    res.json({ success: true, answer });
  })
);

export default router;

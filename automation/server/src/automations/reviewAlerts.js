import { notifyOwner } from '../services/channels.js';
import { aiAvailable, generateReviewReply } from '../services/ai.js';
import { escapeHtml } from '../services/emailTemplate.js';
import { store } from '../store/index.js';

const KEY = 'review_alerts';

export default {
  key: KEY,
  name: 'Review Watchdog',
  category: 'Operations',
  impact: 'medium',
  icon: 'MessageSquareWarning',
  description:
    'Pings you on Telegram the moment a low-star review comes in, with an AI-suggested reply, so you can fix the problem before it costs more sales.',
  channels: ['telegram'],
  events: ['review.posted'],
  defaults: { threshold: 2, notifyFiveStar: false, aiSuggestReply: true },
  fields: [
    { key: 'threshold', label: 'Alert for ratings at or below', type: 'number', min: 1, max: 4 },
    { key: 'notifyFiveStar', label: 'Also celebrate 5-star reviews', type: 'boolean' },
    { key: 'aiSuggestReply', label: 'Include an AI-suggested reply', type: 'boolean' },
  ],

  async onEvent(event, { config }) {
    const r = event.payload;
    const rating = Number(r.rating) || 0;
    const low = rating <= (Number(config.threshold) || 2);
    const five = rating === 5 && config.notifyFiveStar;
    if (!low && !five) return { status: 'ignored' };

    const product = await store.getProduct(r.productId);
    let suggestion = '';
    if (low && config.aiSuggestReply && (await aiAvailable())) {
      suggestion = await generateReviewReply({ rating, title: r.reviewSub, text: r.reviewDesc, customer: r.usersName }).catch(() => '');
    }

    const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
    const text =
      `${low ? '🚨 <b>Low review</b>' : '🌟 <b>5-star review</b>'} ${stars}\n` +
      `<b>${escapeHtml(product?.name || 'Product')}</b> — by ${escapeHtml(r.usersName || 'customer')}\n` +
      `“${escapeHtml(r.reviewSub || '')}” ${escapeHtml(String(r.reviewDesc || '').slice(0, 500))}` +
      (suggestion ? `\n\n💡 <i>Suggested reply:</i>\n${escapeHtml(suggestion)}` : '');

    const res = await notifyOwner(text, { automation: KEY, dedupeKey: `${KEY}:${r.reviewId || event.id}` });
    return { status: res.status, note: `${rating}★ alert` };
  },
};

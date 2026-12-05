import { ContentPost } from '../models/index.js';
import { store, firstImage, startOfDayIST } from '../store/index.js';
import { aiAvailable, generateCaption } from '../services/ai.js';
import { notifyOwner } from '../services/channels.js';
import { escapeHtml } from '../services/emailTemplate.js';
import { inr } from './helpers.js';

const KEY = 'instagram_autopost';

export const fallbackCaption = (product, settings) =>
  `New drop alert 🔥\n\n${product.name} — now live at ${inr(product.price)}${product.beforePrice > product.price ? ` (was ${inr(product.beforePrice)})` : ''}.\n\nTap the link in bio to shop before your size sells out. 🛒\n\n` +
  `#${settings.general.brandName.replace(/\s+/g, '').toLowerCase()} #streetwear #oversizedtshirt #indianstreetwear #ootd #tshirtdesign #newdrop #fashionindia`;

/** Next free daily slot at `hour` IST (at most one auto post per day). */
export const nextSlot = async (hour) => {
  const h = Math.min(23, Math.max(0, Number(hour) || 19));
  let day = startOfDayIST(Date.now());
  for (let i = 0; i < 30; i++, day += 86400000) {
    const slot = new Date(day + h * 3600000);
    if (slot.getTime() < Date.now() + 10 * 60000) continue;
    const taken = await ContentPost.exists({
      status: { $in: ['scheduled', 'published', 'publishing'] },
      scheduledAt: { $gte: new Date(day), $lt: new Date(day + 86400000) },
    });
    if (!taken) return slot;
  }
  return new Date(Date.now() + 86400000);
};

export default {
  key: KEY,
  name: 'Instagram Auto-Post New Products',
  category: 'Marketing',
  impact: 'medium',
  icon: 'Instagram',
  description:
    'When you add a product in Admin, AI writes the caption and hashtags and drops it into your Instagram content queue — as a draft for approval, or auto-scheduled to your best posting time.',
  channels: ['instagram'],
  events: ['product.created'],
  defaults: { autoSchedule: false, postHour: 19, tone: 'hype', language: 'english' },
  fields: [
    { key: 'autoSchedule', label: 'Auto-schedule (skip approval)', type: 'boolean', help: 'Off = posts wait as drafts in Instagram → Content queue.' },
    { key: 'postHour', label: 'Posting time (hour, IST)', type: 'number', min: 0, max: 23 },
    {
      key: 'tone',
      label: 'Caption tone',
      type: 'select',
      options: [
        { value: 'hype', label: 'Hype / streetwear' },
        { value: 'minimal', label: 'Minimal & classy' },
        { value: 'funny', label: 'Funny / meme-y' },
        { value: 'story', label: 'Storytelling' },
      ],
    },
    {
      key: 'language',
      label: 'Caption language',
      type: 'select',
      options: [
        { value: 'english', label: 'English' },
        { value: 'tanglish', label: 'Tanglish' },
        { value: 'tamil', label: 'Tamil' },
        { value: 'hinglish', label: 'Hinglish' },
      ],
    },
  ],

  async onEvent(event, { config, settings }) {
    if (event.type !== 'product.created') return { status: 'ignored' };
    const product = await store.getProduct(event.payload.productId);
    if (!product) return { status: 'skipped', note: 'product not found' };
    const imageUrl = firstImage(product);
    if (!imageUrl) return { status: 'skipped', note: 'product has no image' };
    if (await ContentPost.exists({ productId: String(product._id), source: 'auto' })) return { status: 'ignored', note: 'already queued' };

    let caption = '';
    if (await aiAvailable()) {
      caption = await generateCaption({ product, tone: config.tone, language: config.language }).catch(() => '');
    }
    if (!caption) caption = fallbackCaption(product, settings);

    const scheduledAt = config.autoSchedule ? await nextSlot(config.postHour) : undefined;
    const post = await ContentPost.create({
      productId: String(product._id),
      productName: product.name,
      imageUrl,
      caption,
      status: scheduledAt ? 'scheduled' : 'draft',
      scheduledAt,
      source: 'auto',
    });

    await notifyOwner(
      `📸 <b>Instagram post ${scheduledAt ? 'scheduled' : 'ready for review'}</b>\n${escapeHtml(product.name)}${
        scheduledAt ? `\nGoes live: ${scheduledAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}` : '\nApprove it in Autopilot → Instagram.'
      }`,
      { automation: KEY, dedupeKey: `${KEY}:${post._id}` }
    );
    return { status: 'sent', note: `post ${post.status}` };
  },
};

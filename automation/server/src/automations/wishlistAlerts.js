import { Enrollment } from '../models/index.js';
import { store, productUrl, firstImage } from '../store/index.js';
import { reachCustomer, toCustomer, inr, delivered, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'wishlist_alerts';

const alertUser = async ({ user, product, kind, oldPrice, newPrice, eventId, config, settings }) => {
  const isDrop = kind === 'drop';
  const customer = toCustomer(user);
  const url = productUrl(product);
  const card = [{ name: product.name, price: product.price, image: firstImage(product), url }];
  return reachCustomer({
    automation: KEY,
    settings,
    customer,
    mode: config.channelMode,
    category: 'marketing',
    dedupeKey: isDrop ? `${KEY}:drop:${product._id}:${newPrice}:${customer.id}` : `${KEY}:stock:${product._id}:${eventId}:${customer.id}`,
    vars: { product: product.name, price: inr(product.price), oldPrice: inr(oldPrice) },
    whatsapp: isDrop
      ? {
          campaignName: config.priceDropCampaign,
          params: [customer.name || 'there', product.name, inr(newPrice), inr(oldPrice), url],
          preview: 'Hi {{name}}, {{product}} on your wishlist just dropped to {{price}}!',
        }
      : {
          campaignName: config.backInStockCampaign,
          params: [customer.name || 'there', product.name, url],
          preview: 'Hi {{name}}, {{product}} is back in stock!',
        },
    email: isDrop
      ? {
          subject: 'Price drop on your wishlist: {{product}} 🔥',
          heading: 'The price just dropped',
          text: `Hi {{name}},\n\nGood news — {{product}} from your wishlist is now {{price}} (was {{oldPrice}}).\n\nPrice drops like this don't last long.`,
          cta: { label: 'Grab it now', url },
          products: card,
        }
      : {
          subject: "It's back: {{product}} ✨",
          heading: 'Back in stock',
          text: `Hi {{name}},\n\n{{product}} from your wishlist is back in stock. Popular sizes go first, so don't wait too long!`,
          cta: { label: 'Shop now', url },
          products: card,
        },
  });
};

export default {
  key: KEY,
  name: 'Wishlist Price-Drop & Back-in-Stock',
  category: 'Sales',
  impact: 'high',
  icon: 'Heart',
  description:
    'When you lower the price of a product or mark it back in stock, everyone who wishlisted it gets an instant alert. These are the warmest buyers you have.',
  channels: ['whatsapp', 'email'],
  events: ['product.price_dropped', 'product.back_in_stock'],
  schedule: () => ({ everyMinutes: 30 }), // retries alerts deferred by quiet hours
  defaults: {
    notifyPriceDrop: true,
    notifyBackInStock: true,
    minDropPercent: 5,
    channelMode: 'whatsapp_else_email',
    priceDropCampaign: '',
    backInStockCampaign: '',
    maxRecipients: 1000,
  },
  fields: [
    { key: 'notifyPriceDrop', label: 'Alert on price drop', type: 'boolean' },
    { key: 'minDropPercent', label: 'Minimum price drop (%)', type: 'number', min: 1 },
    { key: 'notifyBackInStock', label: 'Alert when back in stock', type: 'boolean' },
    { key: 'channelMode', label: 'Send via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'priceDropCampaign', label: 'AiSensy campaign — price drop', type: 'text', help: 'Template vars: {{1}} name, {{2}} product, {{3}} new price, {{4}} old price, {{5}} product link' },
    { key: 'backInStockCampaign', label: 'AiSensy campaign — back in stock', type: 'text', help: 'Template vars: {{1}} name, {{2}} product, {{3}} product link' },
    { key: 'maxRecipients', label: 'Max customers per alert', type: 'number', min: 1 },
  ],

  async onEvent(event, { config, settings }) {
    const { productId } = event.payload;
    const oldPrice = Number(event.payload.oldPrice) || 0;
    const newPrice = Number(event.payload.newPrice) || 0;
    const kind = event.type === 'product.price_dropped' ? 'drop' : 'stock';
    if (kind === 'drop' && !config.notifyPriceDrop) return { status: 'ignored', note: 'price-drop alerts off' };
    if (kind === 'stock' && !config.notifyBackInStock) return { status: 'ignored', note: 'back-in-stock alerts off' };

    const product = await store.getProduct(productId);
    if (!product) return { status: 'skipped', note: 'product not found' };
    if (product.soldout) return { status: 'ignored', note: 'product is sold out' };

    if (kind === 'drop') {
      const pct = oldPrice > 0 ? ((oldPrice - newPrice) / oldPrice) * 100 : 0;
      if (pct < (Number(config.minDropPercent) || 0)) return { status: 'ignored', note: `drop ${pct.toFixed(1)}% below threshold` };
    }

    const users = (await store.usersWithWishlistItem(productId)).slice(0, Number(config.maxRecipients) || 1000);
    let sent = 0;
    let deferred = 0;
    for (const user of users) {
      const result = await alertUser({ user, product, kind, oldPrice, newPrice, eventId: event.id, config, settings });
      if (delivered(result.status)) sent++;
      if (result.status === 'deferred') {
        deferred++;
        await Enrollment.create({
          automation: KEY,
          subjectId: String(user._id),
          key: `${kind}:${productId}:${event.id}`,
          nextAt: new Date(Date.now() + 30 * 60000),
          data: { kind, productId, oldPrice, newPrice, eventId: event.id },
        }).catch(() => {});
      }
    }
    return {
      status: sent ? 'sent' : deferred ? 'deferred' : 'skipped',
      note: `${users.length} wishlisters, ${sent} alerted${deferred ? `, ${deferred} queued until quiet hours end` : ''}`,
    };
  },

  async onSchedule({ config, settings }) {
    const due = await Enrollment.find({ automation: KEY, status: 'active', nextAt: { $lte: new Date() } }).limit(300);
    let sent = 0;
    for (const enr of due) {
      const [user, product] = await Promise.all([store.getUser(enr.subjectId), store.getProduct(enr.data.productId)]);
      if (!user || !product || product.soldout) {
        await Enrollment.updateOne({ _id: enr._id }, { status: 'cancelled', nextAt: null });
        continue;
      }
      const result = await alertUser({ user, product, ...enr.data, config, settings });
      if (result.status === 'deferred') continue;
      await Enrollment.updateOne({ _id: enr._id }, { status: 'completed', nextAt: null, 'data.result': result.status });
      if (delivered(result.status)) sent++;
    }
    return { note: due.length ? `${due.length} queued alerts processed, ${sent} sent` : 'nothing queued' };
  },
};

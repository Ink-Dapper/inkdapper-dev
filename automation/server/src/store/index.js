/**
 * Read-only access to the Ink Dapper store database.
 *
 * Schemas are intentionally loose (strict: false) so Autopilot keeps working
 * when the store adds fields. Autopilot NEVER writes to these collections —
 * the store stays the single source of truth.
 */
import mongoose from 'mongoose';
import { storeDb } from '../db.js';
import { config } from '../config.js';

// strictQuery: false is essential — with an empty schema, strict queries would
// silently drop every filter field and match ALL documents.
const loose = (collection) => new mongoose.Schema({}, { strict: false, strictQuery: false, collection });

const StoreUser = storeDb.model('StoreUser', loose('users'));
const StoreOrder = storeDb.model('StoreOrder', loose('orders'));
const StoreProduct = storeDb.model('StoreProduct', loose('products'));
const StoreReview = storeDb.model('StoreReview', loose('reviews'));
const StoreNewsletter = storeDb.model('StoreNewsletter', loose('newsletters'));
const StoreCoupon = storeDb.model('StoreCoupon', loose('coupons'));

const isObjectId = (id) => mongoose.isValidObjectId(id) && String(id).length === 24;

const USER_FIELDS = 'name email phone cartData cartUpdatedAt wishlistData referralCode creditPoints createdAt';

export const store = {
  async getUser(id) {
    if (!isObjectId(id)) return null;
    return StoreUser.findById(id).select(USER_FIELDS).lean();
  },

  async getUsersByIds(ids) {
    const valid = ids.filter(isObjectId);
    if (!valid.length) return [];
    return StoreUser.find({ _id: { $in: valid } }).select(USER_FIELDS).lean();
  },

  async getOrder(id) {
    if (!isObjectId(id)) return null;
    return StoreOrder.findById(id).lean();
  },

  async getProduct(id) {
    if (!isObjectId(id)) return null;
    return StoreProduct.findById(id).lean();
  },

  async getProductsByIds(ids) {
    const valid = ids.filter(isObjectId);
    if (!valid.length) return [];
    return StoreProduct.find({ _id: { $in: valid } })
      .select('name price beforePrice image slug soldout category subCategory description')
      .lean();
  },

  async listProducts({ search = '', limit = 50 } = {}) {
    const q = search ? { name: { $regex: escapeRegex(search), $options: 'i' } } : {};
    return StoreProduct.find(q)
      .select('name price beforePrice image slug soldout category subCategory date')
      .sort({ date: -1 })
      .limit(limit)
      .lean();
  },

  /** Users whose cart was touched inside [from, to] — abandoned-cart candidates. */
  async usersWithCartUpdatedBetween(from, to) {
    return StoreUser.find({ cartUpdatedAt: { $gte: from, $lte: to } })
      .select(USER_FIELDS)
      .lean();
  },

  async hasOrderSince(userId, since) {
    const ts = new Date(since).getTime();
    const order = await StoreOrder.findOne({ userId: String(userId), date: { $gte: ts } })
      .select('_id amount')
      .lean();
    return order;
  },

  async orderCount(userId) {
    return StoreOrder.countDocuments({ userId: String(userId) });
  },

  async usersWithWishlistItem(productId) {
    return StoreUser.find({ [`wishlistData.${productId}`]: { $exists: true } })
      .select(USER_FIELDS)
      .lean();
  },

  /** Customers whose most recent order is older than `days`. */
  async lapsedCustomers(days, limit = 500) {
    const cutoff = Date.now() - days * 86400000;
    const rows = await StoreOrder.aggregate([
      { $group: { _id: '$userId', lastOrder: { $max: '$date' }, orders: { $sum: 1 }, spent: { $sum: '$amount' } } },
      { $match: { lastOrder: { $lt: cutoff } } },
      { $sort: { lastOrder: -1 } },
      { $limit: limit },
    ]);
    const users = await this.getUsersByIds(rows.map((r) => r._id));
    const byId = new Map(users.map((u) => [String(u._id), u]));
    return rows
      .map((r) => ({ ...r, user: byId.get(String(r._id)) }))
      .filter((r) => r.user);
  },

  /** Audience builder for campaigns. Returns [{ customerId, name, email, phone }]. */
  async audience({ type, inactiveDays = 60 }) {
    const shape = (u) => ({ customerId: String(u._id), name: u.name || '', email: u.email || '', phone: u.phone ? String(u.phone) : '' });

    if (type === 'newsletter') {
      const subs = await StoreNewsletter.find({ isActive: { $ne: false } }).select('name email phone').lean();
      return subs.map((s) => ({ customerId: '', name: s.name || '', email: s.email || '', phone: s.phone || '' }));
    }

    if (type === 'all_customers') {
      return (await StoreUser.find({}).select('name email phone').lean()).map(shape);
    }

    const buyerIds = (await StoreOrder.distinct('userId')).map(String);

    if (type === 'buyers') {
      return (await this.getUsersByIds(buyerIds)).map(shape);
    }

    if (type === 'no_orders') {
      const validBuyerIds = buyerIds.filter(isObjectId);
      return (await StoreUser.find({ _id: { $nin: validBuyerIds } }).select('name email phone').lean()).map(shape);
    }

    if (type === 'inactive') {
      return (await this.lapsedCustomers(inactiveDays, 5000)).map((r) => shape(r.user));
    }

    return [];
  },

  /** Revenue / order metrics between two timestamps (ms). */
  async salesSummary(from, to) {
    const [agg] = await StoreOrder.aggregate([
      { $match: { date: { $gte: from, $lt: to } } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          revenue: { $sum: '$amount' },
          cod: { $sum: { $cond: [{ $eq: ['$paymentMethod', 'COD'] }, 1, 0] } },
          prepaid: { $sum: { $cond: [{ $ne: ['$paymentMethod', 'COD'] }, 1, 0] } },
          customers: { $addToSet: '$userId' },
        },
      },
    ]);
    const topProducts = await StoreOrder.aggregate([
      { $match: { date: { $gte: from, $lt: to } } },
      { $unwind: '$items' },
      { $group: { _id: { $ifNull: ['$items.name', 'Custom Design'] }, qty: { $sum: { $ifNull: ['$items.quantity', 1] } } } },
      { $sort: { qty: -1 } },
      { $limit: 5 },
    ]);
    const newUsers = await StoreUser.countDocuments({
      _id: { $gte: objectIdFromTime(from), $lt: objectIdFromTime(to) },
    });
    const cancellations = await StoreOrder.countDocuments({ date: { $gte: from, $lt: to }, status: /cancel/i });
    return {
      orders: agg?.orders || 0,
      revenue: Math.round(agg?.revenue || 0),
      cod: agg?.cod || 0,
      prepaid: agg?.prepaid || 0,
      uniqueCustomers: agg?.customers?.length || 0,
      avgOrderValue: agg?.orders ? Math.round(agg.revenue / agg.orders) : 0,
      newUsers,
      cancellations,
      topProducts: topProducts.map((p) => ({ name: p._id, qty: p.qty })),
    };
  },

  /** Daily revenue/orders series for charts. */
  async dailySeries(days = 30) {
    const from = startOfDayIST(Date.now() - (days - 1) * 86400000);
    const rows = await StoreOrder.aggregate([
      { $match: { date: { $gte: from } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: { $toDate: '$date' }, timezone: config.timezone } },
          orders: { $sum: 1 },
          revenue: { $sum: '$amount' },
        },
      },
    ]);
    const map = new Map(rows.map((r) => [r._id, r]));
    const out = [];
    for (let i = 0; i < days; i++) {
      const day = istDateKey(from + i * 86400000);
      const r = map.get(day);
      out.push({ day, orders: r?.orders || 0, revenue: Math.round(r?.revenue || 0) });
    }
    return out;
  },

  /** Is this coupon usable right now? Used to warn about coupons referenced by automations. */
  async couponStatus(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return null;
    const doc = await StoreCoupon.findOne({ code: c }).lean();
    if (!doc) return { code: c, exists: false, usable: false, problem: 'Coupon does not exist in the store' };
    const now = new Date();
    let problem = '';
    if (!doc.isActive) problem = 'Coupon is switched off';
    else if (doc.validFrom && new Date(doc.validFrom) > now) problem = 'Coupon is not active yet';
    else if (doc.validUntil && new Date(doc.validUntil) < now) problem = 'Coupon has expired';
    else if (doc.usageLimit != null && doc.usedCount >= doc.usageLimit) problem = 'Coupon usage limit reached';
    return {
      code: c,
      exists: true,
      usable: !problem,
      problem,
      description: doc.description || '',
      validUntil: doc.validUntil,
      usedCount: doc.usedCount || 0,
    };
  },

  /** Owner search: order id (full or last 6+ chars), phone, email or customer name. */
  async searchOrders(query, limit = 5) {
    const q = String(query || '').trim();
    if (!q) return this.recentOrders({ limit });
    if (isObjectId(q)) {
      const o = await StoreOrder.findById(q).lean();
      return o ? [o] : [];
    }
    const digits = q.replace(/\D/g, '');
    let filter;
    if (/^[0-9a-f]{6,23}$/i.test(q) && !/^\d{10,}$/.test(q)) {
      filter = { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escapeRegex(q) + '$', options: 'i' } } };
    } else if (digits.length >= 10 && digits.length <= 13) {
      filter = { 'address.phone': { $regex: digits.slice(-10) + '$' } };
    } else if (q.includes('@')) {
      filter = { 'address.email': { $regex: '^' + escapeRegex(q) + '$', $options: 'i' } };
    } else {
      const rx = { $regex: escapeRegex(q), $options: 'i' };
      filter = { $or: [{ 'address.firstName': rx }, { 'address.lastName': rx }] };
    }
    return StoreOrder.find(filter).sort({ date: -1 }).limit(limit).lean();
  },

  async recentOrders({ status = '', limit = 10 } = {}) {
    const filter = status ? { status: { $regex: escapeRegex(status), $options: 'i' } } : {};
    return StoreOrder.find(filter).sort({ date: -1 }).limit(Math.min(50, limit)).lean();
  },

  /** A customer's own orders, matched ONLY by the contact they are writing from. */
  async ordersForContact({ phone = '', email = '' } = {}, limit = 5) {
    const or = [];
    const digits = String(phone || '').replace(/\D/g, '');
    const mail = String(email || '').trim().toLowerCase();
    if (digits.length >= 10) or.push({ 'address.phone': { $regex: digits.slice(-10) + '$' } });
    if (mail) or.push({ 'address.email': { $regex: '^' + escapeRegex(mail) + '$', $options: 'i' } });
    // Orders placed by the store account that owns this phone / email
    const user = await this.findUserByContact({ phone: digits, email: mail });
    if (user) or.push({ userId: String(user._id) });
    if (!or.length) return [];
    return StoreOrder.find({ $or: or }).sort({ date: -1 }).limit(limit).lean();
  },

  async findUserByContact({ phone = '', email = '' } = {}) {
    const or = [];
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length >= 10) or.push({ phone: { $regex: digits.slice(-10) + '$' } });
    if (email) or.push({ email: { $regex: '^' + escapeRegex(String(email).trim()) + '$', $options: 'i' } });
    if (!or.length) return null;
    return StoreUser.findOne({ $or: or }).select(USER_FIELDS).lean();
  },

  async searchProducts(query, limit = 6) {
    const words = String(query || '').split(/\s+/).filter((w) => w.length > 1).slice(0, 5);
    const any = (w) => {
      const rx = { $regex: escapeRegex(w), $options: 'i' };
      return { $or: [{ name: rx }, { category: rx }, { subCategory: rx }] };
    };
    const filter = words.length ? { $and: words.map(any) } : {};
    return StoreProduct.find(filter)
      .select('name price beforePrice image slug soldout category subCategory sizes date')
      .sort({ date: -1 })
      .limit(limit)
      .lean();
  },

  async recentReviews(limit = 20) {
    const reviews = await StoreReview.find({}).sort({ date: -1 }).limit(limit).lean();
    const products = await this.getProductsByIds([...new Set(reviews.map((r) => String(r.productId)))]);
    const byId = new Map(products.map((p) => [String(p._id), p.name]));
    return reviews.map((r) => ({ ...r, productName: byId.get(String(r.productId)) || '' }));
  },

  async counts() {
    const [users, orders, products, reviews, subscribers] = await Promise.all([
      StoreUser.estimatedDocumentCount(),
      StoreOrder.estimatedDocumentCount(),
      StoreProduct.estimatedDocumentCount(),
      StoreReview.estimatedDocumentCount(),
      StoreNewsletter.estimatedDocumentCount(),
    ]);
    return { users, orders, products, reviews, subscribers };
  },
};

// ── helpers ─────────────────────────────────────────────────────────────────
export const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const objectIdFromTime = (ms) =>
  new mongoose.Types.ObjectId(Math.floor(ms / 1000).toString(16).padStart(8, '0') + '0000000000000000');

const IST_OFFSET_MS = 330 * 60000;
export const istDateKey = (ms) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
export const startOfDayIST = (ms) => {
  const shifted = new Date(ms + IST_OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted.getTime() - IST_OFFSET_MS;
};
export const istHour = (ms = Date.now()) => new Date(ms + IST_OFFSET_MS).getUTCHours();

/** Number of items in a store cartData object: { productId: { size: qty } } */
export const cartItemCount = (cartData = {}) => {
  let count = 0;
  for (const sizes of Object.values(cartData || {})) {
    if (sizes && typeof sizes === 'object') {
      for (const qty of Object.values(sizes)) count += Number(qty) || 0;
    }
  }
  return count;
};

export const productUrl = (p) => `${config.siteUrl}/product/${p?.slug || p?._id || ''}`;
export const firstImage = (p) => (Array.isArray(p?.image) ? p.image[0] : p?.image) || '';

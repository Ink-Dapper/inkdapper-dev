// Server-side pricing. The browser's "amount" and item prices are never trusted:
// every order is re-priced here from the database, mirroring the storefront rules
// (frontend/src/context/ShopContext.jsx):
//   subtotal  = Σ product.price × qty  +  Σ 699 × qty for custom designs
//   multi     = 7% of subtotal when the bag has >1 product or total qty > 1
//   coupon    = re-validated, computed on the subtotal
//   shipping  = ₹49 for COD, free for online payment
//   credits   = only points the customer actually reserved (user.creditHold)
import mongoose from 'mongoose';
import productModel from '../models/productModel.js';
import userModel from '../models/userModel.js';
import Coupon from '../models/couponModel.js';
import checkoutModel from '../models/checkoutModel.js';

export const CUSTOM_PRICE = 699;
export const COD_SHIPPING = 49;
export const MULTI_DISCOUNT_RATE = 0.07;
const MAX_QTY = 50;
const MAX_LINES = 60;

export class PricingError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; this.expose = true }
}

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const url = (v) => (typeof v === 'string' && /^https?:\/\//i.test(v) && v.length <= 2000 ? v : null);
const qtyOf = (v) => {
  const q = Number(v);
  if (!Number.isInteger(q) || q < 1 || q > MAX_QTY) throw new PricingError('Please check the quantity of the items in your bag.');
  return q;
};

const cleanAddress = (a) => {
  if (!a || typeof a !== 'object') throw new PricingError('Please add a delivery address.');
  const out = {};
  for (const k of ['firstName', 'lastName', 'email', 'street', 'city', 'state', 'zipcode', 'country', 'phone']) out[k] = str(a[k], k === 'street' ? 300 : 120);
  if (!out.street || !out.city || !out.zipcode || !out.phone) throw new PricingError('Please complete the delivery address (street, city, PIN code and phone).');
  return out;
};

const couponCode = (c) => str(c, 40).toUpperCase();

// Re-validates a coupon exactly like /api/coupon/validate and returns the discount.
const couponDiscount = async (code, userId, subtotal, productIds) => {
  if (!code) return 0;
  const coupon = await Coupon.findOne({ code, isActive: true });
  const bad = (m) => { throw new PricingError(`Coupon ${code}: ${m} Please remove it and try again.`) };
  if (!coupon) bad('this code is not valid.');
  if (!coupon.isValid()) bad('this coupon has expired or reached its limit.');
  if (!coupon.canBeUsedBy(userId)) bad('you have already used this coupon.');
  if (subtotal < (coupon.minOrderAmount || 0)) bad(`it needs a minimum order of ₹${coupon.minOrderAmount}.`);
  const hasProductRule = coupon.applicableProducts?.length > 0;
  const hasCategoryRule = coupon.applicableCategories?.length > 0;
  if (hasProductRule || hasCategoryRule) {
    let applies = hasProductRule && coupon.applicableProducts.some((p) => productIds.includes(String(p)));
    if (!applies && hasCategoryRule && productIds.length) {
      const ps = await productModel.find({ _id: { $in: productIds } }).select('category subCategory').lean();
      applies = ps.some((p) => coupon.applicableCategories.includes(p.category) || coupon.applicableCategories.includes(p.subCategory));
    }
    if (!applies) bad('it is not valid for the items in your bag.');
  }
  return Math.round(coupon.calculateDiscount(subtotal));
};

/**
 * Prices a checkout request.
 * @param {string} userId  verified id from the auth token
 * @param {object} body    { items, address, amount, couponCode } as sent by the storefront
 * @param {'cod'|'razorpay'} method
 */
export const priceOrder = async (userId, body, method) => {
  const raw = Array.isArray(body?.items) ? body.items : [];
  if (!raw.length) throw new PricingError('Your bag is empty.');
  if (raw.length > MAX_LINES) throw new PricingError('Too many items in one order. Please split it into smaller orders.');

  const ids = [...new Set(raw.filter((i) => i && !i.isCustom).map((i) => String(i._id || '')))];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) throw new PricingError('An item in your bag is no longer available. Please refresh your bag.');
  const products = ids.length ? await productModel.find({ _id: { $in: ids } }).lean() : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const items = [];
  let subtotal = 0, totalQty = 0;
  const distinct = new Set();
  let customLines = 0;

  for (const it of raw) {
    if (!it || typeof it !== 'object') continue;
    const quantity = qtyOf(it.quantity);
    if (it.isCustom) {
      const images = (Array.isArray(it.reviewImageCustom) ? it.reviewImageCustom : [it.reviewImageCustom]).map(url).filter(Boolean).slice(0, 6);
      items.push({
        name: str(it.name, 120) || 'Custom Design',
        size: str(it.size, 12),
        quantity,
        price: CUSTOM_PRICE,
        reviewImageCustom: images,
        aiDesignUrl: url(it.aiDesignUrl),
        rawDesignUrl: url(it.rawDesignUrl),
        isCustom: true,
      });
      subtotal += CUSTOM_PRICE * quantity;
      customLines += 1;
    } else {
      const p = byId.get(String(it._id));
      if (!p) throw new PricingError('An item in your bag is no longer available. Please refresh your bag.');
      if (p.soldout) throw new PricingError(`${p.name} is sold out. Please remove it from your bag.`);
      const size = str(it.size, 12);
      const sizes = Array.isArray(p.sizes) && p.sizes.every((s) => typeof s === 'string') ? p.sizes : null;
      if (!size || (sizes && sizes.length && !sizes.includes(size))) throw new PricingError(`Please choose a valid size for ${p.name}.`);
      const price = Number(p.price) || 0;
      items.push({ ...p, _id: String(p._id), size, quantity, price });
      subtotal += price * quantity;
      distinct.add(String(p._id));
    }
    totalQty += quantity;
  }
  if (!items.length) throw new PricingError('Your bag is empty.');

  const multi = (distinct.size + customLines > 1 || totalQty > 1) ? Math.round(subtotal * MULTI_DISCOUNT_RATE) : 0;
  const code = couponCode(body?.couponCode);
  const coupon = await couponDiscount(code, userId, subtotal, [...distinct]);
  const shipping = method === 'cod' ? COD_SHIPPING : 0;
  const beforeCredit = Math.max(0, subtotal - coupon - multi) + shipping;

  // Credits: the storefront subtracts the points it reserved via /order/credit-clear.
  // We allow at most what is really held for this user.
  const user = await userModel.findById(userId).select('creditHold').lean();
  if (!user) throw new PricingError('Please login again to place your order.', 401);
  const held = Math.max(0, Math.floor(user.creditHold || 0));
  const claimed = Number(body?.amount);
  const wanted = Number.isFinite(claimed) ? Math.round(beforeCredit - claimed) : 0;
  const creditUsed = Math.min(held, Math.max(0, wanted), beforeCredit);
  const amount = Math.round(beforeCredit - creditUsed);

  return {
    items,
    address: cleanAddress(body?.address),
    amount,
    couponCode: code,
    creditUsed,
    pricing: { subtotal, multiDiscount: multi, couponDiscount: coupon, shipping, creditUsed, total: amount, clientAmount: Number.isFinite(claimed) ? claimed : null },
  };
};

// Atomically spends reserved credits. Fails (false) if they were already used by
// another order placed at the same moment, so points can never be spent twice.
export const reserveCredits = async (userId, n) => {
  if (!n) return true;
  const r = await userModel.updateOne({ _id: userId, creditHold: { $gte: n } }, { $inc: { creditHold: -n } });
  return r.modifiedCount === 1;
};
export const refundCredits = (userId, n) => (n ? userModel.updateOne({ _id: userId }, { $inc: { creditPoints: n } }) : null);

// After an order/checkout is created: whatever is still reserved goes back to the customer.
export const settleCredits = async (userId) => {
  const u = await userModel.findById(userId).select('creditHold').lean();
  const back = Math.max(0, Math.floor(u?.creditHold || 0));
  await userModel.updateOne({ _id: userId, creditHold: u?.creditHold ?? 0 }, { $set: { creditHold: 0, creditHoldAt: null }, $inc: { creditPoints: back } });
};

// A reservation that never turned into an order (payment closed, app killed…)
// is returned to the customer after 30 minutes.
export const releaseStaleCredits = async (userId) => {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  // Credits spent on an online payment that was never completed come back too.
  const stale = await checkoutModel.find({ userId: String(userId), status: 'created', creditUsed: { $gt: 0 }, creditRefunded: { $ne: true }, createdAt: { $lt: cutoff } }).select('creditUsed').lean();
  for (const c of stale) {
    const r = await checkoutModel.updateOne({ _id: c._id, status: 'created', creditRefunded: { $ne: true } }, { $set: { creditRefunded: true } });
    if (r.modifiedCount) await refundCredits(userId, c.creditUsed);
  }
  const u = await userModel.findOne({ _id: userId, creditHold: { $gt: 0 }, creditHoldAt: { $lt: cutoff } }).select('creditHold').lean();
  if (!u) return;
  await userModel.updateOne({ _id: userId, creditHold: u.creditHold }, { $set: { creditHold: 0, creditHoldAt: null }, $inc: { creditPoints: u.creditHold } });
};

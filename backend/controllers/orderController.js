import crypto from "crypto";
import mongoose from "mongoose";
import orderModel from "../models/orderModel.js";
import userModel from "../models/userModel.js";
import checkoutModel from "../models/checkoutModel.js";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import Razorpay from "razorpay";
import { createNotification } from "./notificationController.js";
import { rewardReferralIfEligible } from "./userController.js";
import { emitAutopilotEvent, orderEventPayload } from "../services/autopilot.js";
import { recordCouponUsage } from "./couponController.js";
import { priceOrder, settleCredits, releaseStaleCredits, reserveCredits, refundCredits, PricingError } from "../services/pricing.js";
import { escapeHtml, safeEqual } from "../config/security.js";

// Load environment variables from .env file
dotenv.config();

const currency = "INR";

// Configure Nodemailer
const transporter = nodemailer.createTransport({
  service: "Gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Errors shown to the customer: pricing/validation messages are safe; anything else is generic.
const fail = (res, error, fallback = "Something went wrong. Please try again.") => {
  if (error instanceof PricingError) return res.status(error.status).json({ success: false, message: error.message });
  console.error(error);
  return res.json({ success: false, message: fallback });
};

// ─── AiSensy WhatsApp Integration ────────────────────────────────────────────

const sendWhatsAppMessage = async (phone, templateParams, campaignName) => {
  try {
    if (!process.env.AISENSY_API_KEY) return;
    const countryCode = process.env.PHONE_COUNTRY_CODE || "91";
    const destination = `${countryCode}${phone}`;
    const payload = {
      apiKey: process.env.AISENSY_API_KEY,
      campaignName: campaignName || process.env.AISENSY_CAMPAIGN_NAME,
      destination,
      userName: templateParams[0] || "Customer",
      templateParams,
      source: "order-confirmation",
      media: {},
      buttons: [],
      carouselCards: [],
      location: {},
    };
    const response = await fetch("https://backend.aisensy.com/campaign/t1/api/v2", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) console.error("AiSensy error:", response.status);
  } catch (err) {
    console.error("WhatsApp send error:", err.message);
  }
};

const buildWhatsAppTemplateParams = (user, order, paymentMethod) => {
  const itemLines = order.items
    .map((item, i) => `${i + 1}. ${item.name || "Custom Design"} | Size: ${item.size} | Qty: ${item.quantity} | ₹${item.price * item.quantity}`)
    .join("\n");
  const a = order.address || {};
  const deliveryAddress = `${a.street || ""}, ${a.city || ""}, ${a.state || ""} - ${a.zipcode || ""}`.replace(/^,\s*/, "").trim();
  return [
    user.name,
    itemLines,
    paymentMethod,
    `₹${order.amount}`,
    new Date(order.expectedDeliveryDate).toLocaleDateString("en-IN"),
    deliveryAddress || "As per registered address",
  ];
};

const orderEmailHtml = (order, paymentLabel) => `
  <p>Your order has been placed successfully.<br> <span style="font-weight: bold; font-size: 18px; margin-top: 10px;">Order details:</span></p>
  <div>
    ${order.items.map((item) => {
      const img = item.isCustom ? (Array.isArray(item.reviewImageCustom) ? item.reviewImageCustom[0] : item.reviewImageCustom) : (Array.isArray(item.image) ? item.image[0] : item.image);
      return `
      <div style="margin-bottom: 20px;">
        <img src="${escapeHtml(img || "")}" alt="${escapeHtml(item.name || "Custom Design")}" style="width: 100px; height: 100px; object-fit: cover; margin-left: 15px;" /> <br>
        <ul style="list-style-type: none; padding: 0;">
          <li><strong>Product Name:</strong> ${escapeHtml(item.name)} </li>
          <li><strong>Size:</strong> ${escapeHtml(item.size)} </li>
          <li><strong>Quantity:</strong> ${Number(item.quantity)}</li>
          <li><strong>Price:</strong> ${Number(item.price)}</li>
          <li><strong>Order Date:</strong> ${new Date(order.date).toLocaleDateString()}</li>
          <li><strong>Expected Delivery Date:</strong> ${new Date(order.expectedDeliveryDate).toLocaleDateString()}</li>
          <li style="margin-top: 10px; padding-top: 10px;"><strong>Total Price:</strong> ${Number(item.price) * Number(item.quantity)}</li>
          ${paymentLabel ? `<li><strong>Payment Method:</strong> ${escapeHtml(paymentLabel)}</li>` : ""}
        </ul>
      </div>`;
    }).join("")}
    <p style="font-size:16px"><strong>Order total:</strong> ₹${Number(order.amount)}</p>
  </div>`;

// Everything that happens after an order is saved. Slow external calls
// (email, WhatsApp) never block the customer's response.
const afterOrderPlaced = async (order, { paymentLabel, whatsappLabel, notification }) => {
  const userId = order.userId;
  try { await recordCouponUsage(order.couponCode, userId, order._id) } catch (e) { console.error("coupon usage:", e.message) }
  emitAutopilotEvent("order.placed", orderEventPayload(order));
  try {
    await userModel.updateOne({ _id: userId }, { $set: { cartData: {}, customData: {} }, $inc: { creditPoints: order.items.length * 5 } });
  } catch (e) { console.error("cart/credits:", e.message) }
  await rewardReferralIfEligible(userId);
  try { await createNotification(notification, order._id) } catch (e) { console.error("notification:", e.message) }

  const user = await userModel.findById(userId).select("name email phone").lean().catch(() => null);
  if (!user) return;
  if (user.email) {
    transporter.sendMail({ from: process.env.EMAIL_USER || "inkdapper@gmail.com", to: user.email, subject: "Order Confirmation", html: orderEmailHtml(order, paymentLabel) },
      (error) => { if (error) console.error("Order email error:", error.message) });
  }
  if (user.phone) sendWhatsAppMessage(user.phone, buildWhatsAppTemplateParams(user, order, whatsappLabel));
};

const expectedDelivery = () => { const d = new Date(); d.setDate(d.getDate() + 7); return d };

// One order at a time per customer (stops double-taps creating duplicate orders).
const inFlight = new Set();
const lock = async (key, fn) => {
  if (inFlight.has(key)) throw new PricingError("Your order is already being placed. Please wait a moment.", 409);
  inFlight.add(key);
  try { return await fn() } finally { inFlight.delete(key) }
};

// Gateway initialization is lazy so local/dev servers can still start when
// Razorpay keys are missing. Razorpay endpoints return a clear error instead.
let razorpayInstance = null;
const getRazorpayInstance = () => {
  if (razorpayInstance) return razorpayInstance;
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to backend/.env");
  razorpayInstance = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return razorpayInstance;
};

// ─── Cash on Delivery ────────────────────────────────────────────────────────
const placeOrder = async (req, res) => {
  try {
    const userId = req.userId;
    const result = await lock(`order:${userId}`, async () => {
      const priced = await priceOrder(userId, req.body, "cod");

      // A second tap within 30 s with the same bag returns the first order.
      const dup = await orderModel.findOne({ userId, paymentMethod: "COD", amount: priced.amount, date: { $gt: Date.now() - 30000 } }).select("_id").lean();
      if (dup) return { order: dup, duplicate: true };

      if (!(await reserveCredits(userId, priced.creditUsed))) throw new PricingError("Your credit points changed. Please refresh and try again.", 409);
      let order;
      try {
      order = await new orderModel({
        userId,
        items: priced.items,
        address: priced.address,
        amount: priced.amount,
        paymentMethod: "COD",
        payment: false,
        date: Date.now(),
        expectedDeliveryDate: expectedDelivery(),
        couponCode: priced.couponCode,
        creditUsed: priced.creditUsed,
        pricing: priced.pricing,
      }).save();
      } catch (e) { await refundCredits(userId, priced.creditUsed); throw e }
      await settleCredits(userId);
      return { order, priced };
    });

    if (!result.duplicate) {
      if (result.priced.pricing.clientAmount !== null && Math.abs(result.priced.pricing.clientAmount - result.order.amount) > 1)
        console.warn(`[pricing] COD order ${result.order._id}: client sent ₹${result.priced.pricing.clientAmount}, server charged ₹${result.order.amount}`);
      afterOrderPlaced(result.order, { paymentLabel: "Cash on Delivery", whatsappLabel: "Cash on Delivery", notification: `New COD order placed (Order ID: ${result.order._id})` })
        .catch((e) => console.error("afterOrderPlaced:", e.message));
    }
    res.json({ success: true, message: "Order Placed", orderId: String(result.order._id), amount: result.order.amount });
  } catch (error) {
    fail(res, error, "We couldn't place your order. Please try again.");
  }
};

// Placing Order using Stripe Method (not used)
const placeOrderStripe = async (req, res) => res.status(410).json({ success: false, message: "Stripe is not available." });

// ─── Razorpay: step 1, price the bag and open a payment order ───────────────
const placeOrderRazorpay = async (req, res) => {
  try {
    const razorpay = getRazorpayInstance();
    const userId = req.userId;
    const priced = await priceOrder(userId, req.body, "razorpay");
    if (priced.amount < 1) throw new PricingError("Your credits cover this order. Please choose Cash on Delivery to place it.");
    const amountPaise = Math.round(priced.amount * 100);

    if (!(await reserveCredits(userId, priced.creditUsed))) throw new PricingError("Your credit points changed. Please refresh and try again.", 409);
    let order;
    try {
      order = await razorpay.orders.create({
        amount: amountPaise,
        currency,
        receipt: `u${String(userId).slice(-12)}${Date.now().toString(36)}`.slice(0, 40),
        notes: { userId: String(userId) },
      });
    } catch (e) { await refundCredits(userId, priced.creditUsed); throw e }
    await settleCredits(userId);

    await checkoutModel.create({
      razorpayOrderId: order.id,
      userId,
      items: priced.items,
      address: priced.address,
      amount: priced.amount,
      amountPaise,
      couponCode: priced.couponCode,
      creditUsed: priced.creditUsed,
      pricing: priced.pricing,
    });

    res.json({ success: true, order });
  } catch (error) {
    fail(res, error, "We couldn't start the payment. Please try again.");
  }
};

// Turns a paid checkout session into an order, exactly once (safe to call
// from both the browser callback and the Razorpay webhook at the same time).
const finalizeCheckout = async (razorpayOrderId, paymentId) => {
  const claimed = await checkoutModel.findOneAndUpdate(
    { razorpayOrderId, status: "created" },
    { $set: { status: "processing", paymentId } },
    { new: true }
  ).lean();
  if (!claimed) {
    // Already handled (or being handled) — wait briefly for the order id.
    for (let i = 0; i < 20; i++) {
      const c = await checkoutModel.findOne({ razorpayOrderId }).lean();
      if (!c) return null;
      if (c.status === "paid") return { orderId: c.orderId, already: true };
      await new Promise((r) => setTimeout(r, 250));
    }
    return { orderId: null, already: true };
  }
  try {
    // Credits were refunded because payment looked abandoned, but it did complete: take them again (best effort).
    if (claimed.creditRefunded && claimed.creditUsed > 0) {
      await userModel.updateOne({ _id: claimed.userId, creditPoints: { $gte: claimed.creditUsed } }, { $inc: { creditPoints: -claimed.creditUsed } });
    }
    const order = await new orderModel({
      userId: claimed.userId,
      items: claimed.items,
      address: claimed.address,
      amount: claimed.amount,
      paymentMethod: "Razorpay",
      payment: true,
      date: Date.now(),
      expectedDeliveryDate: expectedDelivery(),
      couponCode: claimed.couponCode,
      creditUsed: claimed.creditUsed,
      pricing: claimed.pricing,
      razorpayOrderId,
      razorpayPaymentId: paymentId,
    }).save();
    await checkoutModel.updateOne({ _id: claimed._id }, { $set: { status: "paid", orderId: String(order._id) } });
    afterOrderPlaced(order, { paymentLabel: "Razorpay", whatsappLabel: "Razorpay (Prepaid)", notification: `New prepaid order placed via Razorpay (Order ID: ${order._id})` })
      .catch((e) => console.error("afterOrderPlaced:", e.message));
    return { orderId: String(order._id), order };
  } catch (e) {
    if (e?.code === 11000) {
      const existing = await orderModel.findOne({ razorpayOrderId }).select("_id").lean();
      await checkoutModel.updateOne({ _id: claimed._id }, { $set: { status: "paid", orderId: existing ? String(existing._id) : undefined } });
      return { orderId: existing ? String(existing._id) : null, already: true };
    }
    await checkoutModel.updateOne({ _id: claimed._id, status: "processing" }, { $set: { status: "created" } });
    throw e;
  }
};

// ─── Razorpay: step 2, verify the payment and create the order ──────────────
const verifyRazorpay = async (req, res) => {
  try {
    const razorpay = getRazorpayInstance();
    const userId = req.userId;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Payment details are missing." });
    }

    // 1. Signature proves this payment really came from Razorpay for this order.
    const expected = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
    if (!safeEqual(expected, razorpay_signature)) {
      console.warn(`[razorpay] bad signature for ${razorpay_order_id} (user ${userId})`);
      return res.status(400).json({ success: false, message: "Payment verification failed." });
    }

    // 2. The payment session must belong to this customer.
    const checkout = await checkoutModel.findOne({ razorpayOrderId: String(razorpay_order_id) }).lean();
    if (!checkout || checkout.userId !== String(userId)) {
      return res.status(404).json({ success: false, message: "Payment session not found." });
    }
    if (checkout.status === "paid") {
      return res.json({ success: true, message: "Payment Successful", orderId: checkout.orderId, amount: checkout.amount });
    }

    // 3. Razorpay must confirm the full amount was paid.
    const orderInfo = await razorpay.orders.fetch(String(razorpay_order_id));
    if (orderInfo.status !== "paid" || Number(orderInfo.amount_paid) < checkout.amountPaise) {
      return res.json({ success: false, message: "Payment is not complete yet. If money was debited, it will be confirmed automatically or refunded." });
    }

    const done = await finalizeCheckout(String(razorpay_order_id), String(razorpay_payment_id));
    res.json({ success: true, message: "Payment Successful", orderId: done?.orderId, amount: checkout.amount });
  } catch (error) {
    fail(res, error, "We couldn't confirm your payment. If money was debited, your order will be confirmed automatically.");
  }
};

// ─── Razorpay webhook (backup path) ─────────────────────────────────────────
// Creates the order even if the customer closed the app right after paying.
// Configure in Razorpay Dashboard → Webhooks: URL https://api.inkdapper.com/api/order/razorpay-webhook,
// events "order.paid" + "payment.captured", secret = RAZORPAY_WEBHOOK_SECRET.
const razorpayWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return res.status(404).end();
  try {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const sig = req.headers["x-razorpay-signature"];
    const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
    if (!sig || !safeEqual(expected, sig)) return res.status(400).json({ ok: false });

    const event = JSON.parse(raw.toString("utf8"));
    const payment = event?.payload?.payment?.entity;
    const rzpOrder = event?.payload?.order?.entity;
    const orderId = rzpOrder?.id || payment?.order_id;
    if (!orderId || !["order.paid", "payment.captured"].includes(event.event)) return res.json({ ok: true });

    const checkout = await checkoutModel.findOne({ razorpayOrderId: orderId }).lean();
    if (!checkout || checkout.status === "paid") return res.json({ ok: true });
    const paid = Number(rzpOrder?.amount_paid ?? payment?.amount ?? 0);
    if (paid < checkout.amountPaise) return res.json({ ok: true });

    await finalizeCheckout(orderId, payment?.id || "");
    res.json({ ok: true });
  } catch (error) {
    console.error("Razorpay webhook error:", error.message);
    res.status(500).json({ ok: false });
  }
};

// All order data from admin panel
const allOrders = async (req, res) => {
  try {
    const orders = await orderModel.find({}).lean();
    res.json({ success: true, orders });
  } catch (error) {
    fail(res, error);
  }
};

const USER_REQUESTS = ["Order Returned", "Order Cancelled"];
const ADMIN_DECISIONS = ["Return Confirmed", "Cancel Confirmed", "Order Returned", "Order Cancelled", "Order Placed"];
const FINAL = ["Return Confirmed", "Cancel Confirmed"];

// User orders (and return / cancel requests)
const userOrders = async (req, res) => {
  try {
    const userId = req.userId;
    const { orderId, returnOrderStatus, returnReason, cancelReason } = req.body;

    if (orderId) {
      if (!mongoose.isValidObjectId(orderId)) return res.status(400).json({ success: false, message: "Invalid order." });
      const update = { returnOrderStatus };
      if (returnReason !== undefined) update.returnReason = String(returnReason).slice(0, 1000);
      if (cancelReason !== undefined) update.cancelReason = String(cancelReason).slice(0, 1000);

      if (req.isAdmin) {
        if (!ADMIN_DECISIONS.includes(returnOrderStatus)) return res.status(400).json({ success: false, message: "Invalid status." });
        const r = await orderModel.updateOne({ _id: orderId }, { $set: update });
        if (!r.matchedCount) return res.status(404).json({ success: false, message: "Order not found." });
        return res.json({ success: true, message: "Order updated", orders: [] });
      }

      // Customers can only request a return / cancellation on their OWN order.
      if (!USER_REQUESTS.includes(returnOrderStatus)) return res.status(400).json({ success: false, message: "Invalid request." });
      const order = await orderModel.findOne({ _id: orderId, userId }).select("status returnOrderStatus").lean();
      if (!order) return res.status(404).json({ success: false, message: "Order not found." });
      if (FINAL.includes(order.returnOrderStatus)) return res.status(400).json({ success: false, message: "This order has already been processed." });
      if (returnOrderStatus === "Order Cancelled" && ["Shipped", "Out for delivery", "Delivered"].includes(order.status)) {
        return res.status(400).json({ success: false, message: "This order has already shipped and can't be cancelled. You can request a return after delivery." });
      }
      await orderModel.updateOne({ _id: orderId, userId }, { $set: update });
    } else if (req.isAdmin) {
      return res.json({ success: true, message: "Orders retrieved successfully", orders: [] });
    }

    const orders = await orderModel.find({ userId }).lean();
    res.json({ success: true, message: "Orders retrieved successfully", orders });
  } catch (error) {
    fail(res, error);
  }
};

// User Details for Profiles
const userDetails = async (req, res) => {
  try {
    const orders = await orderModel.find({ userId: req.userId }).lean();
    res.json({ success: true, orders });
  } catch (error) {
    fail(res, error);
  }
};

// Update order status from admin panel
const updateStatus = async (req, res) => {
  try {
    const { orderId, status, deliveryDate } = req.body;
    if (!mongoose.isValidObjectId(orderId)) return res.status(400).json({ success: false, message: "Invalid order." });
    const updateData = { status: String(status || "").slice(0, 60) };
    if (deliveryDate !== undefined) updateData.deliveryDate = deliveryDate;

    if (status === "Delivered") {
      const returnDate = new Date(deliveryDate || Date.now());
      returnDate.setDate(returnDate.getDate() + 7);
      updateData.returnDate = returnDate;
    }

    // findByIdAndUpdate returns the document as it was BEFORE the update
    const previous = await orderModel.findByIdAndUpdate(orderId, updateData);
    if (previous && previous.status !== status) {
      emitAutopilotEvent("order.status_changed", {
        orderId: String(previous._id),
        userId: String(previous.userId),
        status,
        previousStatus: previous.status,
      });
    }
    res.json({ success: true, message: "Status Updated", returnDate: updateData.returnDate });
  } catch (error) {
    fail(res, error);
  }
};

// Called by the storefront just before checkout: reserves the customer's credit
// points for this order. They are spent when the order is placed and returned
// automatically if no order follows within 30 minutes.
const clearCreditPoints = async (req, res) => {
  try {
    const userId = req.userId;
    await releaseStaleCredits(userId);
    const before = await userModel.findOneAndUpdate(
      { _id: userId },
      [{ $set: { creditHold: { $add: [{ $ifNull: ["$creditHold", 0] }, { $ifNull: ["$creditPoints", 0] }] }, creditPoints: 0, creditHoldAt: "$$NOW" } }],
      { new: false }
    ).select("creditPoints").lean();
    if (!before) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, message: "Cleared Credit Points", creditPoints: before.creditPoints || 0 });
  } catch (error) {
    fail(res, error);
  }
};

// Count returned orders (for the logged-in customer only)
const countReturnedOrders = async (req, res) => {
  try {
    const count = await orderModel.countDocuments({ userId: req.userId, returnOrderStatus: "Return Confirmed" });
    res.json({ success: true, count });
  } catch (error) {
    fail(res, error);
  }
};

export {
  placeOrder,
  placeOrderStripe,
  placeOrderRazorpay,
  allOrders,
  userOrders,
  updateStatus,
  userDetails,
  clearCreditPoints,
  countReturnedOrders,
  verifyRazorpay,
  razorpayWebhook,
};

/**
 * createAutopilotCoupons.js — creates the coupons that AI Autopilot automations
 * put in their messages, if they don't exist yet.
 *
 *   node scripts/createAutopilotCoupons.js
 *
 * Safe to run any number of times: an existing coupon with the same code is
 * NEVER modified (edit it in Admin → Coupons instead). Each customer can use
 * each code once (enforced by /api/coupon/validate).
 */
import mongoose from "mongoose";
import dotenv from "dotenv";
import Coupon from "../models/couponModel.js";

dotenv.config();

const YEAR = 365 * 24 * 60 * 60 * 1000;

const COUPONS = [
  {
    code: process.env.ABANDONED_CART_COUPON || "COMEBACK10",
    discountType: "percentage",
    discountValue: 10,
    minOrderAmount: 499,
    maxDiscount: 200,
    description: "Autopilot · abandoned-cart reminder — 10% off (max ₹200) on orders above ₹499",
  },
  {
    code: "WELCOME10",
    discountType: "percentage",
    discountValue: 10,
    minOrderAmount: 399,
    maxDiscount: 150,
    description: "Autopilot · welcome offer for new signups — 10% off (max ₹150) on orders above ₹399",
  },
  {
    code: "MISSYOU15",
    discountType: "percentage",
    discountValue: 15,
    minOrderAmount: 599,
    maxDiscount: 300,
    description: "Autopilot · win-back offer for returning customers — 15% off (max ₹300) on orders above ₹599",
  },
];

const run = async () => {
  const mongoUri = process.env.MONGODB_URI || "mongodb://localhost:27017";
  await mongoose.connect(`${mongoUri}/inkdapper`);

  for (const c of COUPONS) {
    const code = c.code.toUpperCase();
    const existing = await Coupon.findOne({ code });
    if (existing) {
      console.log(`• ${code} already exists — left unchanged (active: ${existing.isActive}, valid until ${existing.validUntil.toISOString().slice(0, 10)})`);
      continue;
    }
    await Coupon.create({
      ...c,
      code,
      validFrom: new Date(),
      validUntil: new Date(Date.now() + YEAR),
      usageLimit: null,
      isActive: true,
    });
    console.log(`✓ ${code} created — ${c.description}`);
  }

  await mongoose.connection.close();
};

run().catch(async (err) => {
  console.error("Creating Autopilot coupons failed:", err.message);
  try {
    await mongoose.connection.close();
  } catch {
    /* ignore */
  }
  process.exit(1);
});

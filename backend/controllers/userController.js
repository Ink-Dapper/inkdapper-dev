import userModel from "../models/userModel.js";
import orderModel from "../models/orderModel.js";
import validator from "validator";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { getJwtSecret, getAdminCreds, safeEqual, USER_TOKEN_TTL, ADMIN_TOKEN_TTL } from "../config/security.js";
import { releaseStaleCredits } from "../services/pricing.js";

// Fields that must never leave the server.
const PRIVATE = "-password -resetCode -resetCodeExpiry -resetAttempts";
import nodemailer from 'nodemailer';
import { uploadFile, deleteFile } from "../services/storageService.js";
import { emitAutopilotEvent } from "../services/autopilot.js";

const createToken = (id) => jwt.sign({ id: String(id) }, getJwtSecret(), { expiresIn: USER_TOKEN_TTL });

// Points credited to BOTH the referrer and the new friend once the friend
// completes their first order. Override with REFERRAL_REWARD_POINTS in .env.
const REFERRAL_REWARD_POINTS = Number(process.env.REFERRAL_REWARD_POINTS) || 100;

// Generate a short, readable, unique referral code (e.g. "INK7F3K9Q").
const generateUniqueReferralCode = async () => {
  for (let attempt = 0; attempt < 6; attempt++) {
    const random = Math.random().toString(36).slice(2, 8).toUpperCase();
    const code = `INK${random}`;
    const exists = await userModel.exists({ referralCode: code });
    if (!exists) return code;
  }
  // Extremely unlikely fallback: append a timestamp fragment.
  return `INK${Date.now().toString(36).toUpperCase().slice(-6)}`;
};

// Credits the referral reward to both the new customer and their referrer,
// but only once, after the customer's first completed order. Safe to call on
// every order: it no-ops if there is no referrer or the reward was already paid.
// Never throws — order placement must never fail because of referral logic.
const rewardReferralIfEligible = async (userId) => {
  try {
    const user = await userModel.findById(userId);
    if (!user || !user.referredBy || user.referralRewarded) return;

    const referrer = await userModel.findOne({ referralCode: user.referredBy });
    if (!referrer) {
      // Referrer no longer exists; mark as handled so we don't retry forever.
      user.referralRewarded = true;
      await user.save();
      return;
    }

    // Credit both sides and mark the reward as paid.
    user.referralRewarded = true;
    user.creditPoints = (user.creditPoints || 0) + REFERRAL_REWARD_POINTS;
    await user.save();

    referrer.creditPoints = (referrer.creditPoints || 0) + REFERRAL_REWARD_POINTS;
    referrer.referralCount = (referrer.referralCount || 0) + 1;
    await referrer.save();
  } catch (error) {
    console.error("Referral reward error (ignored):", error.message);
  }
};

// Returns the logged-in user's referral code, how many friends they referred,
// and the reward value. Used by the Profile "Refer & Earn" section.
const getReferralInfo = async (req, res) => {
  try {
    const userId = req.userId;
    let user = await userModel.findById(userId);
    if (!user) return res.json({ success: false, message: "User not found" });

    // Back-fill a code for accounts created before the referral program existed.
    if (!user.referralCode) {
      user.referralCode = await generateUniqueReferralCode();
      await user.save();
    }

    res.json({
      success: true,
      referralCode: user.referralCode,
      referralCount: user.referralCount || 0,
      rewardPoints: REFERRAL_REWARD_POINTS,
    });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

const transporter = nodemailer.createTransport({
  service: 'Gmail', // Use your email service
  auth: {
    user: process.env.EMAIL_USER, // Your email address
    pass: process.env.EMAIL_PASS, // Your email password
  },
});

const sendEmail = (to, subject, text) => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to,
    subject,
    text,
  };

  return transporter.sendMail(mailOptions);
};

const generateResetCode = () => crypto.randomInt(100000, 1000000).toString(); // 6-digit, cryptographically random

// Route for user login
const loginUser = async (req, res) => {
  try {
    const { emailOrPhone, password } = req.body;

    if (!emailOrPhone || typeof emailOrPhone !== 'string' || typeof password !== 'string') {
      return res.json({ success: false, message: "Email or phone and password are required" });
    }

    // Check if the input is an email or phone number
    const id = emailOrPhone.trim();
    const isEmail = validator.isEmail(id);
    const phoneNum = Number(id.replace(/\D/g, '').slice(-10));
    const user = isEmail
      ? await userModel.findOne({ email: id })
      : (phoneNum > 0 ? await userModel.findOne({ phone: phoneNum }) : null);

    if (!user) {
      return res.json({ success: false, message: "User doesn't exist" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (isMatch) {
      const token = createToken(user._id);
      
      res.json({ 
        success: true, 
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone
        }
      });
    } else {
      res.json({ success: false, message: "Invalid password" });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Route for user profile
const profileUser = async (req, res) => {
  try {
    const userId = req.userId;
    await releaseStaleCredits(userId).catch(() => {});
    const users = await userModel.findById(userId).select(PRIVATE).lean();
    
    if (!users) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    
    res.json({ success: true, users });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Route for user register
const registerUser = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (typeof name !== 'string' || !name.trim() || name.length > 80) {
      return res.json({ success: false, message: "Please enter your name" });
    }
    // Accepts "9876543210", "+91 98765 43210", "09876543210"
    const phone10 = String(phone ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^\d{10}$/.test(phone10)) {
      return res.json({ success: false, message: "Please enter a valid 10-digit mobile number" });
    }
    // Validating email format & strong password first (fast checks before DB)
    if (typeof email !== 'string' || !validator.isEmail(email)) {
      return res.json({ success: false, message: "Please enter a valid email" });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.json({ success: false, message: "Please enter a strong password" });
    }

    // Check email and phone separately with OR so either duplicate is caught
    const existingEmail = await userModel.findOne({ email });
    if (existingEmail) {
      return res.json({ success: false, message: "Email is already registered" });
    }

    const existingPhone = await userModel.findOne({ phone: Number(phone10) });
    if (existingPhone) {
      return res.json({ success: false, message: "Phone number is already registered" });
    }

    // Hashing user password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Generate a unique referral code for the new user.
    const referralCode = await generateUniqueReferralCode();

    // If the signup carried a valid referral code, remember who referred them.
    let referredBy = '';
    const incomingRef = (req.body.referralCode || '').trim().toUpperCase();
    if (incomingRef) {
      const referrer = await userModel.findOne({ referralCode: incomingRef });
      // Cannot refer yourself; referrer must exist.
      if (referrer) referredBy = incomingRef;
    }

    const newUser = new userModel({
      name: name.trim(),
      email,
      phone: Number(phone10),
      password: hashedPassword,
      referralCode,
      referredBy,
    });

    const user = await newUser.save();
    emitAutopilotEvent("user.registered", { userId: String(user._id), referred: Boolean(referredBy) });

    const token = createToken(user._id);

    res.json({ success: true, token });
  } catch (error) {
    console.log(error);
    // Handle MongoDB duplicate key error (race condition fallback)
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.json({ success: false, message: `${field === "email" ? "Email" : "Phone number"} is already registered` });
    }
    res.json({ success: false, message: error.message });
  }
};

// Route for admin login
const adminLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const creds = getAdminCreds();
    if (!creds) return res.json({ success: false, message: "Admin login is not configured" });

    if (safeEqual(email, creds.email) && safeEqual(password, creds.password)) {
      // Token carries only the role + email (never the password) and expires.
      const token = jwt.sign({ role: 'admin', email: creds.email }, getJwtSecret(), { expiresIn: ADMIN_TOKEN_TTL });
      res.json({ success: true, token });
    } else {
      res.json({ success: false, message: "Invalid Credentials" });
    }
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

const checkPhone = async (req, res) => {
  try {
    const phone = Number(String(req.body.phone ?? '').replace(/\D/g, '').slice(-10));
    if (!phone) return res.json({ success: false, message: "Please enter a valid phone number" });
    const existingUser = await userModel.exists({ phone });
    if (existingUser) {
      return res.json({ success: false, message: "Phone number is already registered" });
    }
    res.json({ success: true, message: "Phone number is available" });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Route for user list
const usersList = async (req, res) => {
  try {
    // One aggregate query instead of 2 queries per user; secrets are never returned.
    const [userData, counts] = await Promise.all([
      userModel.find({}).select(PRIVATE).lean(),
      orderModel.aggregate([
        { $match: { returnOrderStatus: { $in: ['Return Confirmed', 'Cancel Confirmed'] } } },
        { $group: { _id: { u: '$userId', s: '$returnOrderStatus' }, n: { $sum: 1 } } },
      ]),
    ]);
    const ret = new Map(), can = new Map();
    for (const c of counts) (c._id.s === 'Return Confirmed' ? ret : can).set(String(c._id.u), c.n);
    const mergedData = userData.map((user) => ({
      ...user,
      returnOrderCount: ret.get(String(user._id)) || 0,
      cancelOrderCount: can.get(String(user._id)) || 0,
    }));
    res.json({ success: true, message: "Users Listed", userList: mergedData });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: "Could not load users" });
  }
};

const sendResetCode = async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';

  try {
    if (!validator.isEmail(email)) return res.json({ success: false, message: 'Please enter a valid email' });
    const user = await userModel.findOne({ email });
    if (!user) {
      return res.json({ success: false, message: "User doesn't exist" });
    }

    const resetCode = generateResetCode();
    const resetCodeExpiry = Date.now() + 3600000; // Code expires in 1 hour

    user.resetCode = resetCode;
    user.resetCodeExpiry = resetCodeExpiry;
    user.resetAttempts = 0;
    await user.save();

    await sendEmail(email, 'Password Reset Code', `Your password reset code is ${resetCode}`);

    res.json({ success: true, message: 'Reset code sent to your email.' });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

const resetPassword = async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const code = String(req.body.code ?? '').trim();
  const newPassword = req.body.newPassword;

  try {
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      return res.json({ success: false, message: 'Password must be at least 8 characters' });
    }
    const user = email ? await userModel.findOne({ email }) : null;
    if (!user || !user.resetCode) {
      return res.json({ success: false, message: 'Invalid or expired reset code' });
    }
    // 5 wrong guesses burn the code, so a 6-digit code can't be brute-forced.
    if ((user.resetAttempts || 0) >= 5 || !user.resetCodeExpiry || user.resetCodeExpiry < Date.now()) {
      user.resetCode = undefined; user.resetCodeExpiry = undefined; user.resetAttempts = 0;
      await user.save();
      return res.json({ success: false, message: 'This code has expired. Please request a new one.' });
    }
    if (!safeEqual(user.resetCode, code)) {
      user.resetAttempts = (user.resetAttempts || 0) + 1;
      await user.save();
      return res.json({ success: false, message: 'Invalid or expired reset code' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetCode = undefined;
    user.resetCodeExpiry = undefined;
    user.resetAttempts = 0;
    await user.save();

    res.json({ success: true, message: 'Password has been reset.' });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: 'Could not reset the password. Please try again.' });
  }
};

// Route for updating user profile (name, phone, avatar)
const updateProfile = async (req, res) => {
  try {
    const userId = req.userId;
    const { name, phone } = req.body;

    if (!name || !name.trim()) {
      return res.json({ success: false, message: 'Name is required' });
    }

    const user = await userModel.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const updates = { name: String(name).trim().slice(0, 80) };
    if (phone) {
      if (!/^\d{10}$/.test(String(phone))) return res.json({ success: false, message: 'Please enter a valid 10-digit mobile number' });
      updates.phone = Number(phone);
    }

    // If a new avatar file was uploaded, push it to MinIO and delete the old one
    if (req.file) {
      if (user.avatar) {
        await deleteFile(user.avatar);
      }
      const avatarUrl = await uploadFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        'profile'
      );
      updates.avatar = avatarUrl;
    }

    const updatedUser = await userModel.findByIdAndUpdate(userId, updates, { new: true }).select(PRIVATE);

    res.json({ success: true, message: 'Profile updated', user: updatedUser });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

// Save a delivery address to the user's profile (upsert by street+zipcode, keep max 5)
const saveAddress = async (req, res) => {
  try {
    const userId = req.userId
    const { firstName, lastName, email, street, city, state, zipcode, country, phone } = req.body

    if (!street || !zipcode) {
      return res.json({ success: false, message: 'Street and zipcode are required' })
    }

    const user = await userModel.findById(userId)
    if (!user) return res.status(404).json({ success: false, message: 'User not found' })

    const newAddr = { firstName, lastName, email, street, city, state, zipcode, country, phone }
    const key = `${String(street).trim().toLowerCase()}-${String(zipcode).trim()}`

    // Remove existing entry with same street+zipcode (avoid duplicates)
    const filtered = (user.savedAddresses || []).filter(a => {
      return `${String(a.street).trim().toLowerCase()}-${String(a.zipcode).trim()}` !== key
    })

    // Prepend the new address, keep only the latest 5
    user.savedAddresses = [newAddr, ...filtered].slice(0, 5)
    await user.save()

    res.json({ success: true, message: 'Address saved', savedAddresses: user.savedAddresses })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

// Get all saved addresses for the logged-in user
const getSavedAddresses = async (req, res) => {
  try {
    const userId = req.userId
    const user = await userModel.findById(userId).select('savedAddresses')
    if (!user) return res.status(404).json({ success: false, message: 'User not found' })
    res.json({ success: true, savedAddresses: user.savedAddresses || [] })
  } catch (error) {
    console.log(error)
    res.json({ success: false, message: error.message })
  }
}

export { loginUser, registerUser, adminLogin, profileUser, checkPhone, usersList, sendResetCode, resetPassword, updateProfile, saveAddress, getSavedAddresses, getReferralInfo, rewardReferralIfEligible };

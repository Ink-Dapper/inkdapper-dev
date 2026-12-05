import userModel from "../models/userModel.js";
import orderModel from "../models/orderModel.js";
import validator from "validator";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from 'nodemailer';
import { uploadFile, deleteFile } from "../services/storageService.js";
import { emitAutopilotEvent } from "../services/autopilot.js";

const createToken = (id) => {
  const jwtSecret = process.env.JWT_SECRET || 'default_jwt_secret_for_development';
  return jwt.sign({ id }, jwtSecret);
};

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
    const userId = req.body.userId;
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

const generateResetCode = () => {
  return Math.floor(100000 + Math.random() * 900000).toString(); // Generate a 6-digit code
};

// Route for user login
const loginUser = async (req, res) => {
  try {
    const { emailOrPhone, password } = req.body;

    if (!emailOrPhone) {
      return res.json({ success: false, message: "Email or phone is required" });
    }

    // Check if the input is an email or phone number
    const isEmail = validator.isEmail(emailOrPhone);
    const user = isEmail
      ? await userModel.findOne({ email: emailOrPhone })
      : await userModel.findOne({ phone: emailOrPhone });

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
    const users = await userModel.findById(userId);
    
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

    // Validating email format & strong password first (fast checks before DB)
    if (!validator.isEmail(email)) {
      return res.json({ success: false, message: "Please enter a valid email" });
    }
    if (password.length < 8) {
      return res.json({ success: false, message: "Please enter a strong password" });
    }

    // Check email and phone separately with OR so either duplicate is caught
    const existingEmail = await userModel.findOne({ email });
    if (existingEmail) {
      return res.json({ success: false, message: "Email is already registered" });
    }

    const existingPhone = await userModel.findOne({ phone });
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
      name,
      email,
      phone,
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

    // Use default values if environment variables are not set
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@inkdapper.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    const jwtSecret = process.env.JWT_SECRET || 'default_jwt_secret_for_development';

    if (
      email === adminEmail &&
      password === adminPassword
    ) {
      const token = jwt.sign(email + password, jwtSecret);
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
    const { phone } = req.body;
    const existingUser = await userModel.findOne({ phone });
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
    const userData = await userModel.find({});
    const userIds = userData.map(user => user._id);

    const counts = await Promise.all(userIds.map(async userId => {
      const count = await orderModel.countDocuments({ userId, returnOrderStatus: 'Return Confirmed' });
      return { userId, count };
    }));

    const countsOne = await Promise.all(userIds.map(async userId => {
      const countCancel = await orderModel.countDocuments({ userId, returnOrderStatus: "Cancel Confirmed" });
      return { userId, countCancel };
    }));

    // Merge userData and counts
    const mergedData = userData.map(user => {
      const countData = counts.find(count => count.userId.equals(user._id));
      const countDataOne = countsOne.find(countCancel => countCancel.userId.equals(user._id));
      return {
        ...user._doc,
        returnOrderCount: countData ? countData.count : 0,
        cancelOrderCount: countDataOne ? countDataOne.countCancel : 0
      };
    });

    res.json({ success: true, message: "Users Listed", userList: mergedData });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

const sendResetCode = async (req, res) => {
  const { email } = req.body;

  try {
    const user = await userModel.findOne({ email });
    if (!user) {
      return res.json({ success: false, message: "User doesn't exist" });
    }

    const resetCode = generateResetCode();
    const resetCodeExpiry = Date.now() + 3600000; // Code expires in 1 hour

    user.resetCode = resetCode;
    user.resetCodeExpiry = resetCodeExpiry;
    await user.save();

    await sendEmail(email, 'Password Reset Code', `Your password reset code is ${resetCode}`);

    res.json({ success: true, message: 'Reset code sent to your email.' });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
  }
};

const resetPassword = async (req, res) => {
  const { email, code, newPassword } = req.body;

  try {
    const user = await userModel.findOne({ email });
    if (!user) {
      return res.json({ success: false, message: "User doesn't exist" });
    }

    console.log(`Stored reset code: ${user.resetCode}`);
    console.log(`Provided reset code: ${code}`);
    console.log(`Current time: ${Date.now()}`);
    console.log(`Reset code expiry time: ${user.resetCodeExpiry}`);

    if (user.resetCode !== code || user.resetCodeExpiry < Date.now()) {
      return res.json({ success: false, message: 'Invalid or expired reset code' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    user.password = hashedPassword;
    user.resetCode = undefined;
    user.resetCodeExpiry = undefined;
    await user.save();

    res.json({ success: true, message: 'Password has been reset.' });
  } catch (error) {
    console.log(error);
    res.json({ success: false, message: error.message });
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

    const updates = { name: name.trim() };
    if (phone) updates.phone = phone;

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

    const updatedUser = await userModel.findByIdAndUpdate(userId, updates, { new: true });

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

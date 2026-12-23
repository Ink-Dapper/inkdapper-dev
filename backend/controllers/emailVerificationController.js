import { generateVerificationToken } from '../emailVerificationToken/generateVerificationToken.js';
import { saveVerificationToken, checkVerificationToken } from '../emailVerificationToken/saveVerificationToken.js';
import { sendVerificationEmail } from '../emailVerificationToken/sendVerificationEmail.js';
import User from '../models/userModel.js';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const cleanEmail = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

const verificationEmail = async (req, res) => {
  try {
    const email = cleanEmail(req.body?.email);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });

    const existingUser = await User.findOne({ email }).select('_id').lean();
    if (existingUser) return res.json({ success: false, message: 'Email is already registered' });

    const verificationToken = generateVerificationToken();
    await saveVerificationToken(email, verificationToken);
    const emailSent = await sendVerificationEmail(email, verificationToken);
    if (emailSent) return res.json({ success: true, message: 'Verification email sent' });
    return res.json({ success: false, message: 'Failed to send verification email' });
  } catch (error) {
    console.error('verificationEmail error:', error.message);
    return res.status(500).json({ success: false, message: 'Could not send the code. Please try again.' });
  }
};

const verifyEmail = async (req, res) => {
  const email = cleanEmail(req.body?.email);
  const token = typeof req.body?.token === 'string' || typeof req.body?.token === 'number' ? String(req.body.token).trim() : '';
  if (!email || !/^\d{6}$/.test(token)) return res.json({ success: false, message: 'Invalid token' });
  const ok = await checkVerificationToken(email, token);
  if (ok) return res.json({ success: true, message: 'Email verified' });
  return res.json({ success: false, message: 'Invalid or expired code. Please request a new one.' });
};

export { verificationEmail, verifyEmail };

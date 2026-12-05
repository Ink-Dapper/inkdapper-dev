import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 1. automation/server/.env (optional — everything has a sensible default)
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// 2. Reuse the store backend's credentials so nothing has to be configured twice.
//    Only these keys are imported (never PORT etc.), and they never override
//    values already set for Autopilot.
const SHARED_KEYS = [
  'MONGODB_URI', 'JWT_SECRET', 'SITE_URL', 'AUTOPILOT_EVENT_SECRET',
  'AISENSY_API_KEY', 'AISENSY_ABANDONED_CAMPAIGN', 'PHONE_COUNTRY_CODE', 'ABANDONED_CART_COUPON',
  'EMAIL_USER', 'EMAIL_PASS', 'OPENAI_API_KEY',
];
const backendEnvPath = process.env.STORE_ENV_PATH || path.resolve(__dirname, '../../../backend/.env');
export const sharedFromBackend = [];
if (fs.existsSync(backendEnvPath)) {
  const parsed = dotenv.parse(fs.readFileSync(backendEnvPath));
  for (const key of SHARED_KEYS) {
    if (parsed[key] && !process.env[key]) {
      process.env[key] = parsed[key];
      sharedFromBackend.push(key);
    }
  }
}

const isProd = process.env.NODE_ENV === 'production';
const DEV_JWT = 'default_jwt_secret_for_development';
const jwtSecret = process.env.JWT_SECRET || DEV_JWT;

/** Same derivation as backend/services/autopilot.js — keeps both sides in sync without extra config. */
const derive = (purpose) => crypto.createHash('sha256').update(`inkdapper-autopilot:${purpose}:${jwtSecret}`).digest('hex');

const secret = (envName, purpose) => {
  const v = process.env[envName];
  if (v && !v.startsWith('change-me')) return v;
  if (isProd && jwtSecret === DEV_JWT) {
    throw new Error(`Set ${envName} (or JWT_SECRET in backend/.env) before running Autopilot in production`);
  }
  return derive(purpose);
};

const trimSlash = (url) => (url || '').replace(/\/+$/, '');

export const config = {
  isProd,
  port: Number(process.env.PORT || 4100),
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
  storeDbName: process.env.STORE_DB_NAME || 'inkdapper',
  appDbName: process.env.AUTOPILOT_DB_NAME || 'inkdapper_autopilot',
  storeApiUrl: trimSlash(process.env.STORE_API_URL || 'http://127.0.0.1:4000'),
  siteUrl: trimSlash(process.env.SITE_URL || 'https://www.inkdapper.com'),
  publicUrl: trimSlash(
    process.env.AUTOPILOT_PUBLIC_URL || (isProd ? 'https://autopilot.inkdapper.com' : `http://localhost:${process.env.PORT || 4100}`)
  ),
  sessionSecret: secret('AUTOPILOT_SESSION_SECRET', 'session'),
  eventSecret: secret('AUTOPILOT_EVENT_SECRET', 'events'),
  adminOrigins: (process.env.ADMIN_ORIGINS || 'http://localhost:5174 http://127.0.0.1:5174 https://admin.inkdapper.com')
    .split(/[\s,]+/)
    .filter(Boolean),
  timezone: 'Asia/Kolkata',

  // External API base URLs (overridable only for local testing with mock servers)
  telegramApiBase: trimSlash(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org'),
  graphApiBase: trimSlash(process.env.GRAPH_API_BASE || 'https://graph.facebook.com'),

  // Defaults pre-filled in Integrations (UI-saved values take precedence)
  envDefaults: {
    whatsapp: {
      apiKey: process.env.AISENSY_API_KEY || '',
      countryCode: process.env.PHONE_COUNTRY_CODE || '91',
    },
    email: {
      // The store sends mail through Gmail with EMAIL_USER / EMAIL_PASS
      host: process.env.SMTP_HOST || (process.env.EMAIL_USER ? 'smtp.gmail.com' : ''),
      port: Number(process.env.SMTP_PORT || 465),
      user: process.env.SMTP_USER || process.env.EMAIL_USER || '',
      pass: process.env.SMTP_PASS || process.env.EMAIL_PASS || '',
      fromName: process.env.EMAIL_FROM_NAME || 'Ink Dapper',
    },
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN || '',
      chatId: process.env.TELEGRAM_CHAT_ID || '',
    },
    instagram: {
      accessToken: process.env.INSTAGRAM_ACCESS_TOKEN || '',
      igUserId: process.env.INSTAGRAM_USER_ID || '',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
    n8n: {
      webhookUrl: process.env.N8N_WEBHOOK_URL || '',
    },
  },

  // Existing store setup reused as automation defaults
  storeDefaults: {
    abandonedCampaign: process.env.AISENSY_ABANDONED_CAMPAIGN || '',
    abandonedCoupon: process.env.ABANDONED_CART_COUPON || 'COMEBACK10',
  },
};

if (sharedFromBackend.length) {
  console.log(`[config] reusing from backend/.env: ${sharedFromBackend.join(', ')}`);
}

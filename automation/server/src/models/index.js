import mongoose from 'mongoose';
import { appDb } from '../db.js';

const { Schema } = mongoose;
const Mixed = Schema.Types.Mixed;

// ── Settings (single document) ──────────────────────────────────────────────
const settingSchema = new Schema(
  { _id: { type: String, default: 'global' }, data: { type: Mixed, default: {} } },
  { timestamps: true, minimize: false }
);

// ── Automation state (enabled flag + config overrides + stats) ──────────────
const automationSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: false },
    config: { type: Mixed, default: {} },
    stats: {
      runs: { type: Number, default: 0 },
      lastRunAt: Date,
      lastError: String,
      lastErrorAt: Date,
    },
  },
  { timestamps: true, minimize: false }
);

// ── Events received from the store / API ───────────────────────────────────
const eventSchema = new Schema(
  {
    type: { type: String, required: true, index: true },
    payload: { type: Mixed, default: {} },
    source: { type: String, default: 'store' },
    occurredAt: Date,
    processedAt: Date,
    results: [{ automation: String, status: String, note: String, _id: false }],
    forwardedToN8n: { type: String, default: 'no' }, // no | ok | failed
  },
  { timestamps: true }
);
eventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

// ── Outbound messages (every send attempt is logged) ────────────────────────
const messageSchema = new Schema(
  {
    channel: { type: String, required: true, index: true }, // whatsapp | email | telegram
    category: { type: String, default: 'transactional' }, // transactional | marketing | internal
    to: { type: String, index: true },
    customerId: String,
    customerName: String,
    automation: { type: String, index: true },
    campaignId: { type: String, index: true },
    title: String, // template / subject
    preview: String,
    status: { type: String, index: true }, // sent | simulated | failed | skipped
    error: String,
    dedupeKey: { type: String },
    meta: { type: Mixed },
  },
  { timestamps: true }
);
messageSchema.index({ dedupeKey: 1 }, { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } });
messageSchema.index({ to: 1, category: 1, createdAt: -1 });
messageSchema.index({ createdAt: -1 });

// ── Multi-step sequences (abandoned cart, welcome series, review requests) ──
const enrollmentSchema = new Schema(
  {
    automation: { type: String, required: true },
    subjectId: { type: String, required: true }, // userId / orderId
    key: { type: String, required: true }, // distinguishes runs for the same subject
    step: { type: Number, default: 0 },
    nextAt: Date,
    status: { type: String, default: 'active', index: true }, // active | completed | converted | cancelled
    convertedAt: Date,
    revenue: { type: Number, default: 0 },
    data: { type: Mixed, default: {} },
  },
  { timestamps: true, minimize: false }
);
enrollmentSchema.index({ automation: 1, subjectId: 1, key: 1 }, { unique: true });
enrollmentSchema.index({ automation: 1, status: 1, nextAt: 1 });

// ── Bulk-order leads ────────────────────────────────────────────────────────
const leadSchema = new Schema(
  {
    name: String,
    phone: String,
    email: String,
    organization: String,
    quantity: Number,
    productType: String,
    message: String,
    status: { type: String, default: 'new', index: true }, // new | contacted | quoted | won | lost
    value: { type: Number, default: 0 },
    aiQuote: String,
    notes: String,
    followUps: { type: Number, default: 0 },
    lastContactAt: Date,
    source: { type: String, default: 'bulk-order-page' },
  },
  { timestamps: true }
);

// ── COD confirmations ───────────────────────────────────────────────────────
const codCheckSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true },
    userId: String,
    customerName: String,
    phone: String,
    email: String,
    amount: Number,
    items: { type: Mixed, default: [] },
    token: { type: String, required: true, unique: true },
    status: { type: String, default: 'pending', index: true }, // pending | confirmed | cancelled | no_response
    respondedAt: Date,
    cancelReason: String,
    escalatedAt: Date,
  },
  { timestamps: true }
);

// ── Broadcast campaigns ─────────────────────────────────────────────────────
const campaignSchema = new Schema(
  {
    name: { type: String, required: true },
    channel: { type: String, required: true }, // email | whatsapp
    audience: {
      type: { type: String, default: 'buyers' },
      inactiveDays: { type: Number, default: 60 },
      testRecipients: { type: String, default: '' },
    },
    subject: String,
    body: String, // email HTML/text with {{name}} placeholders
    whatsappCampaign: String, // AiSensy API campaign name
    whatsappParams: { type: [String], default: [] }, // extra template params after {{1}}=name
    scheduledAt: Date,
    status: { type: String, default: 'draft', index: true }, // draft | scheduled | sending | sent | cancelled | failed
    stats: {
      targeted: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      simulated: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
    },
    startedAt: Date,
    completedAt: Date,
    error: String,
  },
  { timestamps: true }
);

const campaignRecipientSchema = new Schema(
  {
    campaignId: { type: String, required: true },
    to: { type: String, required: true },
    name: String,
    customerId: String,
    status: { type: String, default: 'pending' }, // pending | done
    result: String,
  },
  { timestamps: true }
);
campaignRecipientSchema.index({ campaignId: 1, status: 1 });
campaignRecipientSchema.index({ campaignId: 1, to: 1 }, { unique: true });

// ── Instagram content queue ─────────────────────────────────────────────────
const contentPostSchema = new Schema(
  {
    productId: String,
    productName: String,
    imageUrl: { type: String, required: true },
    caption: { type: String, default: '' },
    status: { type: String, default: 'draft', index: true }, // draft | scheduled | publishing | published | failed
    scheduledAt: Date,
    publishedAt: Date,
    igMediaId: String,
    permalink: String,
    error: String,
    simulated: { type: Boolean, default: false },
    source: { type: String, default: 'manual' }, // manual | auto
  },
  { timestamps: true }
);

// ── Opt-outs (marketing) ────────────────────────────────────────────────────
const optOutSchema = new Schema(
  {
    identifier: { type: String, required: true }, // lower-cased email or digits-only phone
    channel: { type: String, default: 'all' },
    reason: String,
  },
  { timestamps: true }
);
optOutSchema.index({ identifier: 1, channel: 1 }, { unique: true });

// ── Support inbox (customer conversations from WhatsApp / email / other) ────
const ticketMessageSchema = new Schema(
  {
    role: { type: String, required: true }, // customer | ai | owner | note
    text: { type: String, default: '' },
    media: { type: String, default: '' }, // voice | image | video | document
    status: { type: String, default: '' }, // for replies: sent | simulated | failed | skipped | relay
    externalId: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: true }
);

const ticketSchema = new Schema(
  {
    channel: { type: String, required: true, index: true }, // whatsapp | email | instagram | website | other
    from: { type: String, required: true, index: true }, // phone digits / lower-cased email / handle
    name: { type: String, default: '' },
    subject: { type: String, default: '' },
    status: { type: String, default: 'open', index: true }, // open | waiting | resolved
    priority: { type: String, default: 'normal' }, // low | normal | high | urgent
    category: { type: String, default: 'other' },
    sentiment: { type: String, default: 'neutral' },
    language: { type: String, default: '' },
    summary: { type: String, default: '' },
    needsHuman: { type: Boolean, default: false },
    draftReply: { type: String, default: '' },
    messages: { type: [ticketMessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    unread: { type: Boolean, default: true },
    email: { messageId: String, references: String }, // last inbound email, for threading replies
    source: { type: String, default: '' }, // meta | aisensy | n8n | imap | test
  },
  { timestamps: true }
);
ticketSchema.index({ channel: 1, from: 1, status: 1 });

// ── AI agent memory (owner assistant threads) ───────────────────────────────
const conversationSchema = new Schema(
  {
    _id: String, // e.g. telegram:<chatId>
    messages: { type: Mixed, default: [] }, // [{ role, content }]
  },
  { timestamps: true, minimize: false }
);

// ── Research / trend reports ────────────────────────────────────────────────
const insightSchema = new Schema(
  {
    kind: { type: String, default: 'trends' },
    title: String,
    summary: String,
    items: { type: Mixed, default: [] },
    sources: { type: Mixed, default: [] }, // [{ title, url }]
    webSearch: { type: Boolean, default: false },
    postIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

// ── Idempotency keys for inbound webhooks (providers retry) ────────────────
const inboundKeySchema = new Schema({ _id: String, createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 } });

// ── Scheduler bookkeeping ───────────────────────────────────────────────────
const jobStateSchema = new Schema({
  _id: String,
  lastRunAt: Date,
  lastDurationMs: Number,
  lastNote: String,
  lastError: String,
  data: { type: Mixed },
});

export const Setting = appDb.model('Setting', settingSchema);
export const Automation = appDb.model('Automation', automationSchema);
export const Event = appDb.model('Event', eventSchema);
export const Message = appDb.model('Message', messageSchema);
export const Enrollment = appDb.model('Enrollment', enrollmentSchema);
export const Lead = appDb.model('Lead', leadSchema);
export const CodCheck = appDb.model('CodCheck', codCheckSchema);
export const Campaign = appDb.model('Campaign', campaignSchema);
export const CampaignRecipient = appDb.model('CampaignRecipient', campaignRecipientSchema);
export const ContentPost = appDb.model('ContentPost', contentPostSchema);
export const OptOut = appDb.model('OptOut', optOutSchema);
export const JobState = appDb.model('JobState', jobStateSchema);
export const Ticket = appDb.model('Ticket', ticketSchema);
export const Conversation = appDb.model('Conversation', conversationSchema);
export const Insight = appDb.model('Insight', insightSchema);
export const InboundKey = appDb.model('InboundKey', inboundKeySchema);

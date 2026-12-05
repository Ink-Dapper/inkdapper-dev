import express from 'express';
import { ah, requireSession } from '../middleware.js';
import { verifyEventSignature } from '../services/tokens.js';
import { ingestEvent } from '../engine.js';
import { EVENT_TYPES } from '../automations/index.js';

const router = express.Router();

/** Store → Autopilot. Signed with AUTOPILOT_EVENT_SECRET (HMAC-SHA256 over "<timestamp>.<body>"). */
router.post(
  '/ingest',
  ah(async (req, res) => {
    const ok = verifyEventSignature({
      timestamp: req.headers['x-autopilot-timestamp'],
      signature: req.headers['x-autopilot-signature'],
      rawBody: req.rawBody?.toString('utf8'),
    });
    if (!ok) return res.status(401).json({ success: false, message: 'Invalid signature' });

    const { type, payload, occurredAt } = req.body || {};
    if (!EVENT_TYPES[type]) return res.status(400).json({ success: false, message: `Unknown event type: ${type}` });
    const event = await ingestEvent({ type, payload, occurredAt, source: 'store' });
    res.status(202).json({ success: true, id: event._id });
  })
);

/** Admin: inject a test event from the UI. */
router.post(
  '/test',
  requireSession,
  ah(async (req, res) => {
    const { type, payload } = req.body || {};
    if (!EVENT_TYPES[type]) return res.status(400).json({ success: false, message: 'Unknown event type' });
    const event = await ingestEvent({ type, payload: payload || {}, source: 'test' });
    res.json({ success: true, id: event._id });
  })
);

export default router;

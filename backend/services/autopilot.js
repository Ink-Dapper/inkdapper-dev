import crypto from "crypto";

/**
 * InkDapper Autopilot bridge — sends store events to the Autopilot app
 * (automation/server) so its AI automations can react.
 *
 * - Fire-and-forget: never awaits, never throws, never slows down a request.
 * - Zero config: Autopilot runs next to the backend on port 4100, and the
 *   signing secret is derived from JWT_SECRET (Autopilot derives the same one).
 *   Override with AUTOPILOT_URL / AUTOPILOT_EVENT_SECRET if needed, or set
 *   AUTOPILOT_URL=off to disable.
 * - Every event is HMAC-SHA256 signed over "<timestamp>.<body>".
 */
const DEFAULT_URL = "http://127.0.0.1:4100";

const eventSecret = () =>
  process.env.AUTOPILOT_EVENT_SECRET ||
  crypto
    .createHash("sha256")
    .update(`inkdapper-autopilot:events:${process.env.JWT_SECRET || "default_jwt_secret_for_development"}`)
    .digest("hex");

// Log delivery problems at most once every 10 minutes (Autopilot may simply not be running).
let lastWarnAt = 0;
const warn = (msg) => {
  if (Date.now() - lastWarnAt < 10 * 60 * 1000) return;
  lastWarnAt = Date.now();
  console.warn(`[autopilot] ${msg} (further warnings muted for 10 min)`);
};

export const emitAutopilotEvent = (type, payload = {}) => {
  const configured = (process.env.AUTOPILOT_URL || DEFAULT_URL).trim();
  if (!configured || configured.toLowerCase() === "off") return;
  const baseUrl = configured.replace(/\/+$/, "");

  try {
    const body = JSON.stringify({ type, payload, occurredAt: new Date().toISOString() });
    const timestamp = Date.now().toString();
    const signature = crypto.createHmac("sha256", eventSecret()).update(`${timestamp}.${body}`).digest("hex");

    fetch(`${baseUrl}/api/events/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-autopilot-timestamp": timestamp,
        "x-autopilot-signature": `sha256=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(5000),
    })
      .then((res) => {
        if (!res.ok) warn(`${type} rejected by Autopilot: HTTP ${res.status} — check AUTOPILOT_EVENT_SECRET / JWT_SECRET match`);
      })
      .catch((err) => warn(`${type} not delivered to ${baseUrl}: ${err.message}`));
  } catch (err) {
    warn(`${type} failed: ${err.message}`);
  }
};

/** Compact order payload (no address/PII — Autopilot reads details from the DB). */
export const orderEventPayload = (order) => ({
  orderId: String(order._id),
  userId: String(order.userId),
  amount: order.amount,
  paymentMethod: order.paymentMethod,
  payment: order.payment,
  couponCode: order.couponCode || "",
  items: (order.items || []).map((i) => ({
    productId: i._id ? String(i._id) : undefined,
    name: i.name || "Custom Design",
    size: i.size,
    quantity: i.quantity,
    price: i.price,
  })),
});

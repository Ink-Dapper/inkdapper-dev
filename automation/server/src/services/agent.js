import { getAi } from './ai.js';
import { store, productUrl, istDateKey } from '../store/index.js';
import { autopilotStats } from './metrics.js';
import { CodCheck, ContentPost, Insight, Lead, Ticket } from '../models/index.js';
import { STORE_FACTS } from './storeFacts.js';

/**
 * Tool-calling AI agent with two personas:
 *  - owner:    business assistant with read access to live store + Autopilot data
 *              (Telegram assistant, AI Studio, n8n /api/v1/agent)
 *  - customer: support agent that can only see the orders of the person writing,
 *              search products, register bulk enquiries and hand over to a human.
 */

const DAY = 86400000;
const shortId = (id) => String(id || '').slice(-6).toUpperCase();
const date = (v) => (v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');

const orderView = (o, { full = false } = {}) => ({
  orderId: String(o._id),
  ref: shortId(o._id),
  placedOn: date(o.date),
  status: o.status,
  amount: o.amount,
  payment: `${o.paymentMethod || ''}${o.payment ? ' (paid)' : o.paymentMethod === 'COD' ? ' (pay on delivery)' : ' (unpaid)'}`,
  expectedDelivery: date(o.expectedDeliveryDate) || undefined,
  delivered: o.deliveryDate ? date(o.deliveryDate) : undefined,
  items: (o.items || []).slice(0, 8).map((i) => `${i.name || 'Custom design'}${i.size ? ` (${i.size})` : ''} ×${i.quantity || 1}`),
  ...(full
    ? {
        customer: `${o.address?.firstName || ''} ${o.address?.lastName || ''}`.trim(),
        phone: o.address?.phone,
        city: o.address?.city,
        coupon: o.couponCode || undefined,
        cancelReason: o.cancelReason || undefined,
        returnStatus: o.returnReason ? o.returnOrderStatus : undefined,
      }
    : {}),
});

const productView = (p) => ({
  name: p.name,
  price: p.price,
  mrp: p.beforePrice > p.price ? p.beforePrice : undefined,
  inStock: !p.soldout,
  category: [p.category, p.subCategory].filter(Boolean).join(' / '),
  link: productUrl(p),
});

const fn = (name, description, properties = {}, required = []) => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } },
});
const int = (description) => ({ type: 'integer', description });
const str = (description) => ({ type: 'string', description });

// ── owner tools ─────────────────────────────────────────────────────────────
const OWNER_TOOLS = {
  sales_summary: {
    def: fn('sales_summary', 'Revenue, orders, AOV, COD vs prepaid, new users, cancellations and top products for the last N days.', { days: int('1 = today/last 24h, 7 = week, 30 = month') }, ['days']),
    run: async ({ days }) => {
      const d = Math.min(365, Math.max(1, Number(days) || 1));
      const now = Date.now();
      const [cur, prev] = await Promise.all([store.salesSummary(now - d * DAY, now), store.salesSummary(now - 2 * d * DAY, now - d * DAY)]);
      return { period: `last ${d} day(s)`, current: cur, previousPeriod: { orders: prev.orders, revenue: prev.revenue } };
    },
  },
  daily_sales: {
    def: fn('daily_sales', 'Orders and revenue per day (IST) for the last N days.', { days: int('number of days, max 60') }, ['days']),
    run: async ({ days }) => store.dailySeries(Math.min(60, Math.max(1, Number(days) || 7))),
  },
  find_orders: {
    def: fn('find_orders', 'Find orders by order id (full or last 6 characters), customer phone, email or name. Empty query = latest orders.', { query: str('order id / phone / email / name'), limit: int('max results, default 5') }, ['query']),
    run: async ({ query, limit }) => (await store.searchOrders(query, Math.min(10, Number(limit) || 5))).map((o) => orderView(o, { full: true })),
  },
  recent_orders: {
    def: fn('recent_orders', 'Latest orders, optionally filtered by status text (e.g. "Order Placed", "Shipped", "Delivered", "Cancelled").', { status: str('status filter, may be empty'), limit: int('max 20') }),
    run: async ({ status = '', limit }) => (await store.recentOrders({ status, limit: Math.min(20, Number(limit) || 10) })).map((o) => orderView(o, { full: true })),
  },
  pending_cod: {
    def: fn('pending_cod', 'COD orders waiting for the customer to confirm, and ones with no response.'),
    run: async () =>
      (await CodCheck.find({ status: { $in: ['pending', 'no_response'] } }).sort({ createdAt: -1 }).limit(15).lean()).map((c) => ({
        ref: shortId(c.orderId),
        customer: c.customerName,
        phone: c.phone,
        amount: c.amount,
        status: c.status,
        since: date(c.createdAt),
      })),
  },
  search_products: {
    def: fn('search_products', 'Search the product catalogue by keywords (name/category).', { query: str('keywords') }, ['query']),
    run: async ({ query }) => (await store.searchProducts(query, 8)).map(productView),
  },
  bulk_leads: {
    def: fn('bulk_leads', 'Bulk / corporate order leads, optionally by status (new, contacted, quoted, won, lost).', { status: str('status or empty for all open') }),
    run: async ({ status = '' }) =>
      (await Lead.find(status ? { status } : { status: { $nin: ['won', 'lost'] } }).sort({ createdAt: -1 }).limit(15).lean()).map((l) => ({
        name: l.name,
        organization: l.organization,
        quantity: l.quantity,
        product: l.productType,
        status: l.status,
        phone: l.phone,
        since: date(l.createdAt),
      })),
  },
  support_tickets: {
    def: fn('support_tickets', 'Customer support conversations (WhatsApp/email) with AI summary and priority.', { status: str('open | waiting | resolved, default open') }),
    run: async ({ status = 'open' }) =>
      (await Ticket.find({ status }).sort({ lastMessageAt: -1 }).limit(15).lean()).map((t) => ({
        id: String(t._id),
        channel: t.channel,
        customer: t.name || t.from,
        priority: t.priority,
        category: t.category,
        summary: t.summary,
        needsHuman: t.needsHuman,
        last: date(t.lastMessageAt),
      })),
  },
  instagram_queue: {
    def: fn('instagram_queue', 'Instagram posts waiting for approval (draft), scheduled, or recently published.'),
    run: async () =>
      (await ContentPost.find({}).sort({ createdAt: -1 }).limit(12).lean()).map((p) => ({
        id: String(p._id),
        product: p.productName,
        status: p.status,
        scheduledAt: p.scheduledAt ? new Date(p.scheduledAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : undefined,
        captionStart: String(p.caption || '').slice(0, 120),
      })),
  },
  autopilot_stats: {
    def: fn('autopilot_stats', 'What Autopilot automations did: messages sent per channel/automation, conversions and recovered revenue.', { days: int('number of days') }, ['days']),
    run: async ({ days }) => {
      const d = Math.min(365, Math.max(1, Number(days) || 7));
      return autopilotStats(new Date(Date.now() - d * DAY), new Date());
    },
  },
  recent_reviews: {
    def: fn('recent_reviews', 'Latest product reviews with rating.', { limit: int('max 15') }),
    run: async ({ limit }) =>
      (await store.recentReviews(Math.min(15, Number(limit) || 8))).map((r) => ({ product: r.productName, by: r.usersName, rating: r.rating, title: r.reviewSub, text: String(r.reviewDesc || '').slice(0, 200), on: date(r.date) })),
  },
  latest_trends: {
    def: fn('latest_trends', 'The latest Trend Radar report: trending themes and design / content ideas.'),
    run: async () => {
      const i = await Insight.findOne({ kind: 'trends' }).sort({ createdAt: -1 }).lean();
      return i ? { createdOn: date(i.createdAt), summary: i.summary, trends: i.items } : { note: 'No trend report yet — run Trend Radar from Autopilot → Trends.' };
    },
  },
};

// ── customer tools (scoped to the person writing) ───────────────────────────
const customerTools = (identity, actions) => ({
  my_orders: {
    def: fn('my_orders', "Look up the customer's own recent orders (matched by the phone/email they are writing from). Use for any order status / delivery question.", { order_ref: str('optional order id or last 6 characters the customer mentioned') }),
    run: async ({ order_ref = '' }) => {
      if (!identity.phone && !identity.email) return { note: 'Cannot verify this customer. Ask them to check My Orders on the website after logging in.' };
      const orders = await store.ordersForContact({ phone: identity.phone, email: identity.email }, 10);
      const ref = String(order_ref || '').trim().toUpperCase();
      const list = ref ? orders.filter((o) => String(o._id).toUpperCase().endsWith(ref.slice(-6))) : orders;
      if (!list.length)
        return {
          note: ref
            ? 'No order with that reference is linked to this phone/email. Ask them to share the phone or email used at checkout, or check My Orders.'
            : 'No orders found for this phone/email. Ask for the phone or email used at checkout, or suggest My Orders on the website.',
        };
      return list.slice(0, 3).map((o) => orderView(o));
    },
  },
  search_products: {
    def: fn('search_products', 'Search products by keywords to answer availability / price questions. Always share the product link.', { query: str('keywords, e.g. "black oversized"') }, ['query']),
    run: async ({ query }) => {
      const items = (await store.searchProducts(query, 5)).map(productView);
      return items.length ? items : { note: 'No matching product. Suggest browsing the collection page.' };
    },
  },
  bulk_enquiry: {
    def: fn(
      'bulk_enquiry',
      'Register a bulk / corporate / college custom t-shirt enquiry for the sales team (only when the customer clearly wants 10+ pieces).',
      { name: str('customer or organisation contact name'), organization: str('company / college / team'), quantity: int('approx pieces'), details: str('what they need: product, colours, print, deadline, city') },
      ['quantity', 'details']
    ),
    run: async ({ name, organization, quantity, details }) => {
      if (actions.leadId) return { note: 'Enquiry already registered in this conversation.' };
      const lead = await Lead.create({
        name: name || identity.name || 'Customer',
        phone: identity.phone || '',
        email: identity.email || '',
        organization: organization || '',
        quantity: Number(quantity) || 0,
        productType: 'custom t-shirts',
        message: String(details || '').slice(0, 1500),
        source: `support-${identity.channel || 'chat'}`,
      });
      actions.leadId = String(lead._id);
      return { ok: true, note: 'Registered. The sales team will contact them with a quote.' };
    },
  },
  handover_to_human: {
    def: fn(
      'handover_to_human',
      'Hand the conversation to the Ink Dapper team. Use for complaints, damaged/wrong items, refund or cancellation requests, payment problems, anything you cannot resolve, or when the customer asks for a person.',
      { reason: str('short reason'), urgent: { type: 'boolean', description: 'true for angry customers, payment issues or damaged/wrong products' } },
      ['reason']
    ),
    run: async ({ reason, urgent }) => {
      actions.handover = { reason: String(reason || '').slice(0, 200), urgent: Boolean(urgent) };
      return { ok: true, note: 'The team has been alerted. Tell the customer a team member will reply soon (within business hours).' };
    },
  },
});

// ── prompts ─────────────────────────────────────────────────────────────────
const ownerSystem = (settings) =>
  `You are the private business assistant of the owner of ${settings.general.brandName}, an Indian D2C streetwear / custom t-shirt brand. ` +
  `Today is ${istDateKey(Date.now())} (IST). Use the tools for EVERY number or fact about orders, sales, customers, leads, tickets or posts — never guess or invent data. ` +
  'Money is INR (₹). Reply in the same language and style the owner uses (English, Tamil, or Tanglish — Tamil written in English letters). ' +
  'Be short and practical: this is read on a phone. Plain text with simple "•" bullets, no markdown tables, no headings. ' +
  'When useful, end with one concrete suggestion (e.g. which automation, campaign or follow-up to do). ' +
  'You cannot change data yourself: for approvals or sending, tell the owner to use the buttons or the Autopilot dashboard.';

const customerSystem = (settings, identity) =>
  `You are the customer support assistant of ${settings.general.brandName} on ${identity.channel || 'chat'}. ` +
  `You are talking to ${identity.name || 'a customer'}. ` +
  'Reply in the same language the customer writes in (English, Tamil, Tanglish or Hindi). Be warm, clear and brief: 1-4 short sentences, at most 2 emojis. ' +
  'Rules: use my_orders for any order question and share ONLY what it returns; never reveal other customers\' data; use search_products for availability/price and include the link; ' +
  'never invent prices, discounts, coupon codes, delivery dates or policies; never ask for card numbers, OTPs or passwords; ' +
  'for complaints, damaged/wrong items, refunds, cancellations, payment problems or when unsure → apologise if needed, call handover_to_human and say the team will reply soon. ' +
  'If asked whether you are a bot, say honestly that you are the Ink Dapper AI assistant and a team member can take over. ' +
  `${identity.channel === 'email' ? 'This is an email: start with "Hi <first name>," and end with "Team Ink Dapper". ' : 'This is a chat message: no greeting line needed after the first message, no signature. '}` +
  `\n\n${STORE_FACTS}${settings.support?.knowledge ? `\n\nEXTRA KNOWLEDGE FROM THE OWNER:\n${String(settings.support.knowledge).slice(0, 4000)}` : ''}`;

// ── loop ────────────────────────────────────────────────────────────────────
/**
 * @param persona 'owner' | 'customer'
 * @param history [{ role: 'user'|'assistant', content: string }]
 * @param input   { text, images: [dataUrl|https url] }
 * @param identity (customer) { channel, phone, email, name }
 * @returns { reply, tools: string[], actions }
 */
export const runAgent = async ({ persona = 'owner', history = [], input, identity = {}, maxSteps = 5 }) => {
  const { client, model, settings } = await getAi();
  const actions = {};
  const tools = persona === 'owner' ? OWNER_TOOLS : customerTools(identity, actions);

  const userContent = input.images?.length
    ? [{ type: 'text', text: input.text || 'What is in this image?' }, ...input.images.slice(0, 3).map((url) => ({ type: 'image_url', image_url: { url } }))]
    : String(input.text || '').slice(0, 6000);

  const messages = [
    { role: 'system', content: persona === 'owner' ? ownerSystem(settings) : customerSystem(settings, identity) },
    ...history
      .filter((m) => m && ['user', 'assistant'].includes(m.role) && m.content)
      .slice(-12)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 3000) })),
    { role: 'user', content: userContent },
  ];

  const used = [];
  for (let step = 0; step < maxSteps; step++) {
    const res = await client.chat.completions.create({
      model,
      temperature: persona === 'owner' ? 0.3 : 0.4,
      max_tokens: persona === 'owner' ? 900 : 500,
      messages,
      tools: Object.values(tools).map((t) => t.def),
      tool_choice: step === maxSteps - 1 ? 'none' : 'auto',
    });
    const msg = res.choices?.[0]?.message;
    if (!msg) break;
    if (!msg.tool_calls?.length) return { reply: String(msg.content || '').trim(), tools: used, actions };

    messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls });
    for (const call of msg.tool_calls) {
      const tool = tools[call.function?.name];
      let output;
      try {
        const args = JSON.parse(call.function.arguments || '{}');
        output = tool ? await tool.run(args) : { error: 'Unknown tool' };
        used.push(call.function.name);
      } catch (err) {
        output = { error: err.message };
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(output ?? null).slice(0, 12000) });
    }
  }
  return { reply: '', tools: used, actions };
};

export const OWNER_TOOL_NAMES = Object.keys(OWNER_TOOLS);

# InkDapper Autopilot

AI growth-automation app for the Ink Dapper store. It runs as its own service
(`automation/server`, port 4100) with its own dashboard (`automation/client`).
The dashboard opens inside the admin panel from **Marketing → AI Autopilot**, using the admin login (SSO).

```
 Ink Dapper backend ──signed events──▶ Autopilot server ──▶ WhatsApp (AiSensy) / Email (SMTP)
   (orders, signups,                    │  automations      ──▶ Telegram (owner alerts)
    reviews, products,                  │  campaigns        ──▶ Instagram Graph API
    bulk enquiries)                     │  AI (OpenAI)      ──▶ n8n (optional, every event forwarded)
                                        ▼
 MongoDB: reads `inkdapper` (read-only) · writes `inkdapper_autopilot`
```

## Zero configuration

No `.env` is needed when Autopilot runs on the same server as the backend:

- The backend sends events to `http://127.0.0.1:4100` (`backend/services/autopilot.js`).
- Both sides derive the event-signing secret from `JWT_SECRET`, so they always match.
- Autopilot reuses these keys from `backend/.env` and nothing else: `MONGODB_URI`, `JWT_SECRET`, `SITE_URL`,
  `AISENSY_API_KEY`, `AISENSY_ABANDONED_CAMPAIGN`, `PHONE_COUNTRY_CODE`, `ABANDONED_CART_COUPON`,
  `EMAIL_USER`, `EMAIL_PASS`, `OPENAI_API_KEY`. Channels that already have keys start switched on.
- On first start every automation is switched on in **test mode**, so customer messages are only simulated.
- The existing AiSensy abandoned-cart campaign (`AISENSY_ABANDONED_CAMPAIGN`) is reused with the same 4 template variables.

To override anything, see `server/.env.example`. To turn the bridge off, set `AUTOPILOT_URL=off` in `backend/.env`.

## What it does

| Automation | Trigger | Result |
|---|---|---|
| Abandoned Cart Recovery | cart idle 1h / 24h / 48h | 3 reminders with a coupon; stops when they order; recovered revenue is tracked |
| COD Order Verification | COD order placed | one-tap Confirm/Cancel page; Telegram alert if not confirmed in time |
| Wishlist Price-Drop & Back-in-Stock | price lowered / un-sold-out in Admin | alerts everyone who wishlisted it |
| Bulk Order Lead Assistant | Bulk Order form | lead + Telegram alert + auto-reply + AI-drafted quote + follow-up reminder |
| Welcome & First-Order Nudge | signup | welcome coupon, then a nudge if no order after N days |
| Order Status Updates | status changed in Admin | Packing / Shipped / Out for delivery / Delivered messages |
| Review & UGC Requests | N days after delivery | asks for a review and an Instagram tag |
| Win-Back | daily | “we miss you” offer to lapsed buyers, with a cooldown |
| Instagram Auto-Post | product added | AI caption, then into the content queue (draft or auto-scheduled) |
| Review Watchdog | review posted | Telegram alert + AI reply suggestion for low ratings |
| Daily Sales Report | daily | Telegram/email summary with AI insights |

| Trend Radar → Instagram Ideas | weekly | AI web research on Indian trends → original design ideas → Instagram drafts matched to your products |

There are also **Campaigns** (one-off broadcasts with AI copy), an **Instagram** content queue,
a **Leads** pipeline, **COD checks**, **AI Studio** (“Ask your store”, captions, copy, review
replies), an **Activity log** and **Integrations**.

## AI agents

All agents use one tool-calling engine (`server/src/services/agent.js`) that reads **live** store data. It never invents numbers.

| Agent | Where | What it does |
|---|---|---|
| **Customer support agent** | Support Inbox (WhatsApp, email, any n8n channel) | Triages every message (category, priority, sentiment, language, summary). Answers order status from **the customer's own orders only** (matched by the phone or email they write from), stock, price and size questions with product links. Registers bulk enquiries as leads. Hands complaints, refunds and payment issues to you. Understands voice notes (Whisper) and photos. |
| **Owner assistant** | Telegram bot, AI Studio “Ask your store”, `POST /api/v1/agent` | Answers in English, Tamil or Tanglish, by text or **voice note**: sales, orders, COD, leads, tickets, Instagram queue, reviews, trends. Inline buttons approve Instagram posts and send AI replies. |
| **Trend researcher** | Trends page, weekly automation, `/trends` on Telegram | OpenAI web search (falls back to model knowledge) → original design and Reel ideas → product match → Instagram drafts for approval. |

**Support reply modes** (Integrations → AI customer support), set separately for WhatsApp and email:
`auto` (AI answers instantly), `draft` (AI writes and you approve in the Inbox or on Telegram) or `off`.
Safety rails: test mode simulates replies, one AI reply per customer message, a per-customer hourly
limit, STOP/START keywords, a per-customer lock (no double replies) and webhook retry de-duplication.

**Channels**
- **Email:** reads new mail over IMAP with the same Gmail address and app password (`imap.gmail.com`).
  It skips old mail, newsletters, no-reply senders and auto-replies, and never changes read/unread flags.
  Replies are threaded (`Re:`, `In-Reply-To`).
- **WhatsApp:** Meta WhatsApp Cloud API webhook `https://autopilot.inkdapper.com/hooks/whatsapp`. The verify
  token is shown in Integrations, and the app secret signature check is optional. Free-text replies go out through
  the Cloud API. A phone number can be on AiSensy *or* the Cloud API, so use a separate support number,
  or relay AiSensy chats through n8n.
- **Anything else** (Instagram DMs, website chat, Discord, Slack): n8n calls `POST /api/v1/inbox`, and the reply
  comes back in the response (`delivery: "relay"`) for n8n to send.

**Telegram assistant setup:** create a bot with @BotFather, paste the token, then send the bot
`/connect <6-digit code>` (shown in Integrations). The chat id is saved automatically. The bot uses long
polling, so it needs no webhook or public URL and works locally too. Only linked chats get answers.
Commands: `/today /pending /posts /tickets /report /trends /reset`.

### The n8n template ideas, mapped

| n8n template | In Autopilot |
|---|---|
| WhatsApp AI replies (text/voice/image) | Customer support agent on the WhatsApp Cloud API |
| Telegram voice + translate | Telegram owner assistant (voice notes, replies in your language) |
| Slack support ticketing | Support Inbox + Telegram alerts (`support.message` event for Slack via n8n) |
| AI agent with memory + tools | Shared agent engine with conversation memory |
| Notion insights | Trend reports (`trends.report_ready` event, `GET /api/v1/insights`) |
| Instagram content from trends | Trend Radar → Instagram drafts → one-tap approval |
| Gmail smart replies | Email inbox → AI draft → approve (or auto) |
| X influencer, Discord bot, Airtable PM | Not built in: they don't fit a D2C tee store, and X needs a paid API. Use n8n with `/api/v1/agent` and `/api/v1/inbox` if you ever need them |

### Safety rails
- **Test mode is on by default.** Customer messages are only logged as *simulated*. Messages
  that were simulated are never re-sent when you go live, so there is no backlog blast.
- Every message has a dedupe key, so the same message never goes out twice.
- Marketing respects opt-outs (unsubscribe link in every marketing email), **quiet hours**
  (9 PM–9 AM IST by default) and a **per-customer daily limit**.
- Autopilot never writes to the store database.
- Saved API keys are encrypted (AES-256-GCM) and never returned to the browser.

## Coupons

Automations put `COMEBACK10`, `WELCOME10` and `MISSYOU15` in their messages. This script creates any
that are missing and never changes existing ones (the deploy scripts run it automatically):

```bash
cd backend && node scripts/createAutopilotCoupons.js
```

Coupons are now validated for real at checkout (`/api/coupon/validate`): percentage/fixed discount,
max cap, minimum order, expiry, usage limit, product/category rules, and **one use per customer**.
The coupon code is saved on the order and counted as used. Each automation page shows whether its
coupon is live, and the dashboard checklist flags missing coupons.

## WhatsApp templates

Every campaign field in an automation has a **“Show WhatsApp template”** button with the exact text
to submit in AiSensy, the category (Utility/Marketing), a suggested campaign name and a copy button.
All templates are also listed in [WHATSAPP_TEMPLATES.md](WHATSAPP_TEMPLATES.md).

## Local development

```bash
# terminal 1: store backend (as usual)
cd backend && npm run server            # :4000

# terminal 2: Autopilot server + dashboard together (installs deps on first run)
cd automation && npm run dev            # API :4100, dashboard :5175

# terminal 3: admin panel (as usual)
cd admin && npm run dev                 # :5174 → Marketing → AI Autopilot
```

## Production (VPS)

1. DNS: add an **A record** `autopilot.inkdapper.com` → VPS IP.
2. Run `./deploy-to-vps.sh` (or `deploy-vps-quick.bat`). It will:
   - install Autopilot, build its dashboard and create missing coupons;
   - start/reload the `inkdapper-autopilot` PM2 app next to `inkdapper-api` (`pm2 startOrReload`);
   - on the first deploy, run `scripts/setup-vps-autopilot.sh`, which checks DNS, installs
     `nginx/autopilot.inkdapper.com.conf`, tests nginx before reloading and gets the HTTPS certificate.
     It never touches `inkdapper.conf`.

   Manual alternative: `sudo bash scripts/setup-vps-autopilot.sh` on the VPS.
3. Keep the PM2 app at **1 instance**, because the scheduler must run in a single process.

> The legacy `backend/scripts/abandonedCart.js` now exits immediately (Autopilot handles abandoned
> carts). Run it with `--force` only if Autopilot is not running.

## Going live checklist

Most of these are shown live on the Autopilot dashboard:

1. Integrations → connect **Telegram** (token, then `/connect <code>` in the bot). WhatsApp, Gmail and OpenAI are picked up from `backend/.env` if present.
   Optional: Integrations → AI customer support → connect a WhatsApp Cloud API number, and switch on the email inbox.
2. Submit the WhatsApp templates in AiSensy, then paste the API campaign names (or click “Use name …”).
   If a campaign name is blank, that message goes by email instead.
3. Check the **Activity log** while still in test mode.
4. Integrations → **Go live**.

## n8n

Integrations → n8n bridge:
- **Outgoing:** every store event is POSTed to your n8n webhook (optionally HMAC-signed).
- **Incoming:** n8n calls `https://autopilot.inkdapper.com/api/v1/*` with header `x-api-key`:
  - `POST /api/v1/messages`: send WhatsApp, email or Telegram through Autopilot's safety rails
  - `POST /api/v1/events`: trigger Autopilot automations
  - `POST /api/v1/leads`: add a lead (for example from Instagram DMs)
  - `GET  /api/v1/audience?type=buyers|no_orders|inactive|all_customers|newsletter`
  - `GET  /api/v1/stats?days=7`
  - `POST /api/v1/inbox`: customer message from any channel → AI support reply (`{ channel, from, name, text, messageId, imageUrl, mode }`)
  - `POST /api/v1/agent`: ask the owner assistant (`{ message, thread }`)
  - `GET  /api/v1/tickets?status=open`, `GET /api/v1/insights`
- Autopilot's own events are forwarded too: `support.message`, `trends.report_ready`.
- A sample n8n workflow can be downloaded from the same page.

## Store events

Sent by `backend/services/autopilot.js` as fire-and-forget calls that never slow down or break a store request:

`order.placed` (includes `couponCode`), `order.status_changed`, `user.registered`, `review.posted`,
`bulk.enquiry`, `product.created`, `product.price_dropped`, `product.back_in_stock`.

Signature: `x-autopilot-signature: sha256=HMAC_SHA256(secret, "<x-autopilot-timestamp>.<raw body>")`.
Requests older than 5 minutes are rejected.

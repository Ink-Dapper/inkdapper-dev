# WhatsApp templates for AI Autopilot (AiSensy)

Copy each template into **AiSensy → Manage → Template Messages → New**, submit it
for approval, then create an **API campaign** that uses it (AiSensy → Campaigns →
Launch → API campaign). Paste the API campaign name into the matching field in
**Autopilot → Automations → (automation) → Settings**.

- The variable **order matters**. Autopilot fills `{{1}}`, `{{2}}`… exactly as listed below.
- If a campaign-name field is left blank, Autopilot sends that message by **email** instead.
- **Utility** templates (order-related) are cheaper and approve faster. **Marketing** ones need opt-in
  and are rate-limited by Meta.
- Suggested campaign names are only suggestions. Any name works as long as you paste the same name into Autopilot.
- Sample values for the approval form are given in brackets.

---

## 1. Abandoned cart reminder · Marketing
Suggested campaign: `ap_cart_reminder` → *Abandoned Cart Recovery → AiSensy campaign — reminder*
(If you already have the old abandoned-cart campaign in `AISENSY_ABANDONED_CAMPAIGN`, Autopilot uses it automatically. It has the same 4 variables.)

```
Hi {{1}} 👋

You left {{2}} item(s) in your Ink Dapper cart, and they're still waiting for you.

Use code *{{3}}* at checkout for an extra discount 🎁

Complete your order here: {{4}}

Popular sizes sell out fast!
```
Samples: {{1}} Karthik · {{2}} 2 · {{3}} COMEBACK10 · {{4}} https://www.inkdapper.com/cart

Optional final-reminder template `ap_cart_final` (same 4 variables) → *AiSensy campaign — final + coupon*:
```
Last call, {{1}} ⏰

Your {{2}} item(s) are about to leave your cart. Use *{{3}}* before it expires and grab them now: {{4}}
```

## 2. COD order confirmation · Utility
Suggested campaign: `ap_cod_confirm` → *COD Order Verification → AiSensy campaign*
```
Hi {{1}}, thanks for your Ink Dapper order {{2}} of {{3}} (Cash on Delivery).

Please confirm your order so we can ship it right away: {{4}}

Didn't place this order? You can cancel it from the same link.
```
Samples: Karthik · #A1B2C3 · ₹899 · https://autopilot.inkdapper.com/c/abc123

## 3. Order status update · Utility
Suggested campaign: `ap_order_update` → paste the **same name** into all four fields of *Order Status Updates*
(Packing / Shipped / Out for delivery / Delivered), or make one template per status.
```
Hi {{1}}, an update on your Ink Dapper order {{2}}: it is now *{{3}}*.

You can view your order here: {{4}}
```
Samples: Karthik · #A1B2C3 · Shipped · https://www.inkdapper.com/orders

## 4. Wishlist price drop · Marketing
Suggested campaign: `ap_price_drop` → *Wishlist Price-Drop & Back-in-Stock → price drop*
```
Good news {{1}} 🔥

*{{2}}* from your wishlist just dropped to {{3}} (was {{4}}).

Grab it before the price goes back up: {{5}}
```
Samples: Karthik · Acid Wash Oversized Tee · ₹799 · ₹999 · https://www.inkdapper.com/product/acid-wash-tee

## 5. Back in stock · Marketing
Suggested campaign: `ap_back_in_stock` → *back in stock*
```
Hi {{1}} ✨ *{{2}}* from your wishlist is back in stock!

Popular sizes go first. Shop now: {{3}}
```

## 6. Welcome offer · Marketing
Suggested campaign: `ap_welcome` → *Welcome & First-Order Nudge → welcome*
```
Welcome to the Ink Dapper crew, {{1}}! 🎉

Here's a gift for your first order: use code *{{2}}* at checkout.

Start shopping: {{3}}
```
Samples: Karthik · WELCOME10 · https://www.inkdapper.com/collection

## 7. First-order nudge · Marketing
Suggested campaign: `ap_welcome_nudge` → *nudge*
```
Hi {{1}}, your welcome code *{{2}}* is still waiting for you 🎁

New drops just landed. Take a look: {{3}}
```

## 8. Win-back · Marketing
Suggested campaign: `ap_win_back` → *Win-Back Lapsed Customers*
```
We miss you, {{1}} 👋

A lot of new styles have dropped since your last order. Come back with code *{{2}}* for something extra off.

See what's new: {{3}}
```
Samples: Arun · MISSYOU15 · https://www.inkdapper.com/collection

## 9. Review request · Marketing
Suggested campaign: `ap_review_request` → *Review & UGC Requests*
```
Hi {{1}}, how are you liking your *{{2}}*? 😊

A quick review helps other shoppers pick the right size: {{3}}

Post a photo and tag us on Instagram @inkdapper for a surprise on your next order!
```

## 10. Bulk enquiry auto-reply · Utility
Suggested campaign: `ap_bulk_ack` → *Bulk Order Lead Assistant → auto-reply* (set "Auto-reply via" to WhatsApp)
```
Hi {{1}}, thanks for your bulk order enquiry for {{2}} pieces with Ink Dapper 👕

Our team will share a quote shortly. To speed things up, reply here with your logo/design, size split and delivery date.
```

## 11. Campaigns (broadcasts) · Marketing
For **Campaigns**, `{{1}}` is always the customer's name. Any extra variables (`{{2}}`, `{{3}}`…)
are typed into the campaign editor. Example festival template:
```
Hi {{1}} 🪔 Our {{2}} sale is live: {{3}}. Shop now at inkdapper.com
```

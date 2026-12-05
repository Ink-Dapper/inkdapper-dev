/**
 * Ready-to-submit WhatsApp template texts for AiSensy, keyed by
 * automation → config field. Shown in the UI next to each campaign field
 * (also documented in automation/WHATSAPP_TEMPLATES.md). Variable order
 * matches exactly what each automation sends.
 */
const CART = `Hi {{1}} 👋

You left {{2}} item(s) in your Ink Dapper cart, and they're still waiting for you.

Use code *{{3}}* at checkout for an extra discount 🎁

Complete your order here: {{4}}

Popular sizes sell out fast!`;

const ORDER_UPDATE = `Hi {{1}}, an update on your Ink Dapper order {{2}}: it is now *{{3}}*.

You can view your order here: {{4}}`;

export const WA_TEMPLATES = {
  abandoned_cart: {
    reminderCampaign: { name: 'ap_cart_reminder', category: 'Marketing', text: CART },
    finalCampaign: {
      name: 'ap_cart_final',
      category: 'Marketing',
      text: `Last call, {{1}} ⏰

Your {{2}} item(s) are about to leave your cart. Use *{{3}}* before it expires and grab them now: {{4}}`,
    },
  },
  cod_confirmation: {
    whatsappCampaign: {
      name: 'ap_cod_confirm',
      category: 'Utility',
      text: `Hi {{1}}, thanks for your Ink Dapper order {{2}} of {{3}} (Cash on Delivery).

Please confirm your order so we can ship it right away: {{4}}

Didn't place this order? You can cancel it from the same link.`,
    },
  },
  order_updates: {
    packingCampaign: { name: 'ap_order_update', category: 'Utility', text: ORDER_UPDATE },
    shippedCampaign: { name: 'ap_order_update', category: 'Utility', text: ORDER_UPDATE },
    outForDeliveryCampaign: { name: 'ap_order_update', category: 'Utility', text: ORDER_UPDATE },
    deliveredCampaign: { name: 'ap_order_update', category: 'Utility', text: ORDER_UPDATE },
  },
  wishlist_alerts: {
    priceDropCampaign: {
      name: 'ap_price_drop',
      category: 'Marketing',
      text: `Good news {{1}} 🔥

*{{2}}* from your wishlist just dropped to {{3}} (was {{4}}).

Grab it before the price goes back up: {{5}}`,
    },
    backInStockCampaign: {
      name: 'ap_back_in_stock',
      category: 'Marketing',
      text: `Hi {{1}} ✨ *{{2}}* from your wishlist is back in stock!

Popular sizes go first. Shop now: {{3}}`,
    },
  },
  welcome_series: {
    welcomeCampaign: {
      name: 'ap_welcome',
      category: 'Marketing',
      text: `Welcome to the Ink Dapper crew, {{1}}! 🎉

Here's a gift for your first order: use code *{{2}}* at checkout.

Start shopping: {{3}}`,
    },
    reminderCampaign: {
      name: 'ap_welcome_nudge',
      category: 'Marketing',
      text: `Hi {{1}}, your welcome code *{{2}}* is still waiting for you 🎁

New drops just landed. Take a look: {{3}}`,
    },
  },
  win_back: {
    whatsappCampaign: {
      name: 'ap_win_back',
      category: 'Marketing',
      text: `We miss you, {{1}} 👋

A lot of new styles have dropped since your last order. Come back with code *{{2}}* for something extra off.

See what's new: {{3}}`,
    },
  },
  review_request: {
    whatsappCampaign: {
      name: 'ap_review_request',
      category: 'Marketing',
      text: `Hi {{1}}, how are you liking your *{{2}}*? 😊

A quick review helps other shoppers pick the right size: {{3}}

Post a photo and tag us on Instagram @inkdapper for a surprise on your next order!`,
    },
  },
  bulk_leads: {
    ackCampaign: {
      name: 'ap_bulk_ack',
      category: 'Utility',
      text: `Hi {{1}}, thanks for your bulk order enquiry for {{2}} pieces with Ink Dapper 👕

Our team will share a quote shortly. To speed things up, reply here with your logo/design, size split and delivery date.`,
    },
  },
};

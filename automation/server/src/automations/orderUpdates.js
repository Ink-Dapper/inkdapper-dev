import { store } from '../store/index.js';
import { reachCustomer, toCustomer, shortId, siteLink, CHANNEL_MODE_OPTIONS } from './helpers.js';

const KEY = 'order_updates';

const STATUS_CONFIG = {
  Packing: { field: 'packingCampaign', heading: 'Your order is being packed 📦', line: 'Good news — we are packing your order right now.' },
  Shipped: { field: 'shippedCampaign', heading: 'Your order has shipped 🚚', line: 'Your order is on its way to you.' },
  'Out for delivery': { field: 'outForDeliveryCampaign', heading: 'Arriving today! 🛵', line: 'Your order is out for delivery and will reach you today. Please keep your phone reachable.' },
  Delivered: { field: 'deliveredCampaign', heading: 'Delivered — enjoy! 🎉', line: 'Your order has been delivered. We hope you love it!' },
};

export default {
  key: KEY,
  name: 'Order Status Updates',
  category: 'Retention',
  impact: 'medium',
  icon: 'Truck',
  description:
    'Keeps customers in the loop when you change an order to Packing, Shipped, Out for delivery or Delivered — fewer "where is my order?" calls and fewer refused COD parcels.',
  channels: ['whatsapp', 'email'],
  events: ['order.status_changed'],
  defaults: {
    channelMode: 'whatsapp_else_email',
    notifyPacking: false,
    notifyShipped: true,
    notifyOutForDelivery: true,
    notifyDelivered: true,
    packingCampaign: '',
    shippedCampaign: '',
    outForDeliveryCampaign: '',
    deliveredCampaign: '',
  },
  fields: [
    { key: 'channelMode', label: 'Send via', type: 'select', options: CHANNEL_MODE_OPTIONS },
    { key: 'notifyPacking', label: 'Notify on "Packing"', type: 'boolean' },
    { key: 'notifyShipped', label: 'Notify on "Shipped"', type: 'boolean' },
    { key: 'notifyOutForDelivery', label: 'Notify on "Out for delivery"', type: 'boolean' },
    { key: 'notifyDelivered', label: 'Notify on "Delivered"', type: 'boolean' },
    { key: 'packingCampaign', label: 'AiSensy campaign — Packing', type: 'text', help: 'Template vars (all four): {{1}} name, {{2}} order no., {{3}} status, {{4}} orders page link' },
    { key: 'shippedCampaign', label: 'AiSensy campaign — Shipped', type: 'text' },
    { key: 'outForDeliveryCampaign', label: 'AiSensy campaign — Out for delivery', type: 'text' },
    { key: 'deliveredCampaign', label: 'AiSensy campaign — Delivered', type: 'text' },
  ],

  async onEvent(event, { config, settings }) {
    if (event.type !== 'order.status_changed') return { status: 'ignored' };
    const { orderId, status, previousStatus } = event.payload;
    const sc = STATUS_CONFIG[status];
    if (!sc || status === previousStatus) return { status: 'ignored' };

    const toggle = { Packing: 'notifyPacking', Shipped: 'notifyShipped', 'Out for delivery': 'notifyOutForDelivery', Delivered: 'notifyDelivered' }[status];
    if (!config[toggle]) return { status: 'ignored', note: `${status} notifications are off` };

    const order = await store.getOrder(orderId);
    if (!order) return { status: 'skipped', note: 'order not found' };
    const user = await store.getUser(order.userId);
    const customer = user
      ? toCustomer(user)
      : { id: order.userId, name: order.address?.firstName || '', phone: order.address?.phone, email: order.address?.email };

    const ordersUrl = siteLink('/orders');
    const result = await reachCustomer({
      automation: KEY,
      settings,
      customer,
      mode: config.channelMode,
      category: 'transactional',
      dedupeKey: `${KEY}:${orderId}:${status}`,
      vars: { order: shortId(orderId), status },
      whatsapp: {
        campaignName: config[sc.field],
        params: [customer.name || 'there', `#${shortId(orderId)}`, status, ordersUrl],
        preview: `Hi {{name}}, order {{order}} is now: ${status}.`,
      },
      email: {
        subject: `Order #{{order}}: ${status}`,
        heading: sc.heading,
        text: `Hi {{name}},\n\n${sc.line}\n\nOrder #{{order}} · Status: ${status}`,
        cta: { label: 'View my order', url: ordersUrl },
      },
    });
    return { status: result.status, note: `${status} update` };
  },
};

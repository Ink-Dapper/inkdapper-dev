import abandonedCart from './abandonedCart.js';
import codConfirmation from './codConfirmation.js';
import wishlistAlerts from './wishlistAlerts.js';
import bulkLeads from './bulkLeads.js';
import welcomeSeries from './welcomeSeries.js';
import orderUpdates from './orderUpdates.js';
import reviewRequest from './reviewRequest.js';
import winBack from './winBack.js';
import reviewAlerts from './reviewAlerts.js';
import dailyReport from './dailyReport.js';
import instagramAutopost from './instagramAutopost.js';
import trendRadar from './trendRadar.js';

/** Ordered by expected sales impact — this is also the UI order. */
export const AUTOMATIONS = [
  abandonedCart,
  codConfirmation,
  wishlistAlerts,
  bulkLeads,
  welcomeSeries,
  orderUpdates,
  reviewRequest,
  winBack,
  instagramAutopost,
  trendRadar,
  reviewAlerts,
  dailyReport,
];

export const getDefinition = (key) => AUTOMATIONS.find((a) => a.key === key);

/** Event types the store can send, with human labels (used by the UI + n8n docs). */
export const EVENT_TYPES = {
  'order.placed': 'Order placed (COD or prepaid)',
  'order.status_changed': 'Order status changed in Admin',
  'user.registered': 'New customer signed up',
  'review.posted': 'Product review posted',
  'bulk.enquiry': 'Bulk order enquiry submitted',
  'product.created': 'Product added in Admin',
  'product.price_dropped': 'Product price lowered',
  'product.back_in_stock': 'Product marked back in stock',
};

/** Events Autopilot itself emits (forwarded to n8n — e.g. Slack/Notion/Discord workflows). */
export const INTERNAL_EVENT_TYPES = {
  'support.message': 'Customer message handled by the AI support agent',
  'trends.report_ready': 'Trend Radar report ready',
};

import { Message, Enrollment, CodCheck, Lead, ContentPost } from '../models/index.js';
import { istDateKey, startOfDayIST } from '../store/index.js';

/** Autopilot's own performance between two Dates. */
export const autopilotStats = async (from, to) => {
  const range = { $gte: from, $lt: to };
  const [msgAgg, conv, cod, leads, posts] = await Promise.all([
    Message.aggregate([
      { $match: { createdAt: range } },
      { $group: { _id: { status: '$status', channel: '$channel' }, n: { $sum: 1 } } },
    ]),
    Enrollment.aggregate([
      { $match: { status: 'converted', convertedAt: range } },
      { $group: { _id: '$automation', orders: { $sum: 1 }, revenue: { $sum: '$revenue' } } },
    ]),
    CodCheck.aggregate([{ $match: { createdAt: range } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Lead.countDocuments({ createdAt: range }),
    ContentPost.countDocuments({ status: 'published', publishedAt: range }),
  ]);

  const messages = { sent: 0, simulated: 0, failed: 0, skipped: 0, byChannel: {} };
  for (const r of msgAgg) {
    const { status, channel } = r._id;
    if (status in messages) messages[status] += r.n;
    messages.byChannel[channel] ??= { sent: 0, simulated: 0, failed: 0, skipped: 0 };
    if (status in messages.byChannel[channel]) messages.byChannel[channel][status] += r.n;
  }

  const recovered = {
    orders: conv.reduce((s, r) => s + r.orders, 0),
    revenue: Math.round(conv.reduce((s, r) => s + (r.revenue || 0), 0)),
    byAutomation: Object.fromEntries(conv.map((r) => [r._id, { orders: r.orders, revenue: Math.round(r.revenue || 0) }])),
  };

  const codStats = { pending: 0, confirmed: 0, cancelled: 0, no_response: 0 };
  for (const r of cod) codStats[r._id] = r.n;
  const codTotal = Object.values(codStats).reduce((a, b) => a + b, 0);

  return {
    messages,
    recovered,
    cod: { ...codStats, total: codTotal, confirmRate: codTotal ? Math.round((codStats.confirmed / codTotal) * 100) : 0 },
    leads,
    instagramPosts: posts,
  };
};

/** Daily message volume for charts (IST days). */
export const messageSeries = async (days = 14) => {
  const from = new Date(startOfDayIST(Date.now() - (days - 1) * 86400000));
  const rows = await Message.aggregate([
    { $match: { createdAt: { $gte: from }, status: { $in: ['sent', 'simulated'] } } },
    {
      $group: {
        _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, channel: '$channel' },
        n: { $sum: 1 },
      },
    },
  ]);
  const map = new Map();
  for (const r of rows) {
    const d = map.get(r._id.day) || {};
    d[r._id.channel] = r.n;
    map.set(r._id.day, d);
  }
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = istDateKey(from.getTime() + i * 86400000);
    out.push({ day, whatsapp: 0, email: 0, telegram: 0, ...(map.get(day) || {}) });
  }
  return out;
};

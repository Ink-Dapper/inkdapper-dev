import { store, startOfDayIST, istDateKey } from '../store/index.js';
import { autopilotStats } from '../services/metrics.js';
import { notifyOwner, send } from '../services/channels.js';
import { aiAvailable, complete } from '../services/ai.js';
import { escapeHtml, emailLayout, textToHtml } from '../services/emailTemplate.js';
import { inr } from './helpers.js';

const KEY = 'daily_report';

const pct = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(Math.round(((a - b) / b) * 100))}%` : a ? '▲ new' : '—');

export const buildDailyReport = async ({ aiInsights = true } = {}) => {
  const todayStart = startOfDayIST(Date.now());
  const yStart = todayStart - 86400000;
  const dbStart = yStart - 86400000;

  const [y, prev, ap] = await Promise.all([
    store.salesSummary(yStart, todayStart),
    store.salesSummary(dbStart, yStart),
    autopilotStats(new Date(yStart), new Date(todayStart)),
  ]);

  const day = istDateKey(yStart);
  const lines = [
    `📊 <b>Daily report — ${day}</b>`,
    '',
    `🛒 Orders: <b>${y.orders}</b> (${pct(y.orders, prev.orders)})`,
    `💰 Revenue: <b>${inr(y.revenue)}</b> (${pct(y.revenue, prev.revenue)})`,
    `🧾 Avg order: ${inr(y.avgOrderValue)} · COD ${y.cod} / Prepaid ${y.prepaid}`,
    `👤 New signups: ${y.newUsers}${y.cancellations ? ` · ❌ Cancelled: ${y.cancellations}` : ''}`,
  ];
  if (y.topProducts.length) {
    lines.push('', '🔥 <b>Top sellers</b>', ...y.topProducts.map((p, i) => `${i + 1}. ${escapeHtml(p.name)} × ${p.qty}`));
  }
  lines.push(
    '',
    '🤖 <b>Autopilot</b>',
    `Messages: ${ap.messages.sent} sent${ap.messages.simulated ? ` · ${ap.messages.simulated} simulated` : ''}${ap.messages.failed ? ` · ${ap.messages.failed} failed` : ''}`,
    `Recovered: <b>${ap.recovered.orders} orders · ${inr(ap.recovered.revenue)}</b>`,
    `COD checks: ${ap.cod.confirmed} confirmed / ${ap.cod.total} (${ap.cod.confirmRate}%)${ap.cod.cancelled ? ` · ${ap.cod.cancelled} cancelled` : ''}`,
    `New bulk leads: ${ap.leads}`
  );

  let insight = '';
  if (aiInsights && (await aiAvailable())) {
    insight = await complete({
      system:
        'You are a sharp e-commerce growth analyst. Given yesterday vs the day before, write 2-3 short, specific, actionable bullet points (start each with "•"). No fluff, no invented numbers.',
      prompt: JSON.stringify({ yesterday: y, dayBefore: prev, autopilot: ap }),
      maxTokens: 220,
      temperature: 0.4,
    }).catch(() => '');
    if (insight) lines.push('', '💡 <b>Insights</b>', escapeHtml(insight));
  }

  return { day, text: lines.join('\n'), data: { yesterday: y, dayBefore: prev, autopilot: ap, insight } };
};

export default {
  key: KEY,
  name: 'Daily Sales Report',
  category: 'Operations',
  impact: 'medium',
  icon: 'BarChart3',
  description:
    "Every morning on Telegram (and optionally email): yesterday's orders, revenue, top sellers, COD confirmations, recovered sales and AI tips for the day.",
  channels: ['telegram', 'email'],
  events: [],
  schedule: (cfg) => ({ dailyHour: Number.isFinite(Number(cfg.hour)) ? Number(cfg.hour) : 9 }),
  defaults: { hour: 9, ownerEmail: '', aiInsights: true },
  fields: [
    { key: 'hour', label: 'Send at (hour, IST 0-23)', type: 'number', min: 0, max: 23 },
    { key: 'ownerEmail', label: 'Also email the report to', type: 'text', help: 'Optional' },
    { key: 'aiInsights', label: 'Add AI insights', type: 'boolean' },
  ],

  async onSchedule({ config, settings }) {
    const report = await buildDailyReport({ aiInsights: config.aiInsights });
    const tg = await notifyOwner(report.text, { automation: KEY, dedupeKey: `${KEY}:${report.day}` });
    if (config.ownerEmail) {
      await send({
        channel: 'email',
        category: 'internal',
        automation: KEY,
        to: config.ownerEmail,
        dedupeKey: `${KEY}:${report.day}:email`,
        email: {
          subject: `Daily report — ${report.day}`,
          html: emailLayout({
            brand: settings.general.brandName,
            heading: `Daily report — ${report.day}`,
            bodyHtml: textToHtml(report.text.replace(/<[^>]+>/g, '')),
          }),
        },
      });
    }
    return { note: `report for ${report.day} (${tg.status})` };
  },
};

import React from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from 'recharts';
import { IndianRupee, ShoppingBag, Sparkles, Send, ShieldCheck, CheckCircle2, Circle, ArrowRight, LayoutDashboard } from 'lucide-react';
import { api, inr, num, timeAgo } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Stat, StatusBadge, ChannelIcon, EmptyState, cx } from '../components/ui';

const AUTOMATION_NAMES = {
  abandoned_cart: 'Abandoned cart',
  welcome_series: 'Welcome series',
  win_back: 'Win-back',
};

const change = (now, prev) => {
  if (!prev) return now ? 'new this period' : 'no data yet';
  const p = Math.round(((now - prev) / prev) * 100);
  return `${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}% vs previous 30 days`;
};

const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export default function Dashboard() {
  const [state, setState] = React.useState({ loading: true });
  const load = React.useCallback(() => {
    api
      .get('/app/dashboard')
      .then((d) => setState({ data: d }))
      .catch((error) => setState({ error }));
  }, []);
  React.useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  if (state.error) return <ErrorBox error={state.error} onRetry={load} />;
  if (!state.data) return <PageLoader />;
  const { store, autopilot, recent, checklist } = state.data;
  const s30 = store.last30;
  const a30 = autopilot.last30;
  const done = checklist.filter((c) => c.done).length;
  const delivered = a30.messages.sent + a30.messages.simulated;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        icon={LayoutDashboard}
        title="Growth dashboard"
        subtitle={`${autopilot.enabled} of ${autopilot.total} automations running · last 30 days`}
      />

      {done < checklist.length && (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start">
            <div className="lg:w-64">
              <p className="font-bold text-gray-900">Finish setting up</p>
              <p className="mt-1 text-sm text-gray-500">
                {done} of {checklist.length} done
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: `${(done / checklist.length) * 100}%` }} />
              </div>
              <Link to="/integrations" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-orange-600 hover:underline">
                Open integrations <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <ul className="grid flex-1 gap-2 sm:grid-cols-2">
              {checklist.map((c) => (
                <li key={c.key} className={cx('flex items-start gap-2.5 rounded-xl px-3 py-2 text-sm', c.done ? 'text-gray-400' : 'bg-gray-50 text-gray-700')}>
                  {c.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-gray-300" />}
                  <span>
                    <span className={c.done ? 'line-through' : 'font-medium'}>{c.label}</span>
                    {!c.done && c.help && <span className="block text-xs text-gray-400">{c.help}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Store revenue" value={inr(s30.revenue)} sub={change(s30.revenue, store.prev30.revenue)} icon={IndianRupee} />
        <Stat label="Orders" value={num(s30.orders)} sub={`AOV ${inr(s30.avgOrderValue)} · ${s30.cod} COD`} icon={ShoppingBag} tone="blue" />
        <Stat
          label="Recovered by Autopilot"
          value={inr(a30.recovered.revenue)}
          sub={`${a30.recovered.orders} orders brought back`}
          icon={Sparkles}
          tone="green"
        />
        <Stat
          label="Messages delivered"
          value={num(delivered)}
          sub={a30.messages.simulated ? `${num(a30.messages.simulated)} simulated in test mode` : `${num(a30.messages.failed)} failed`}
          icon={Send}
          tone="purple"
        />
        <Stat
          label="COD confirmed"
          value={a30.cod.total ? `${a30.cod.confirmRate}%` : '—'}
          sub={a30.cod.total ? `${a30.cod.confirmed}/${a30.cod.total} · ${a30.cod.cancelled} cancelled early` : 'no COD orders yet'}
          icon={ShieldCheck}
          tone="orange"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <p className="font-bold text-gray-900">Revenue · last 30 days</p>
            <p className="text-xs text-gray-400">Store data</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={store.series} margin={{ left: 0, right: 8, top: 4 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f97316" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={48} />
                <Tooltip
                  formatter={(v, n) => (n === 'revenue' ? [inr(v), 'Revenue'] : [v, 'Orders'])}
                  labelFormatter={shortDay}
                  contentStyle={{ borderRadius: 12, border: '1px solid #f1f5f9', fontSize: 12 }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={2} fill="url(#rev)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <p className="mb-4 font-bold text-gray-900">Recovered revenue by automation</p>
          {Object.keys(a30.recovered.byAutomation).length ? (
            <ul className="space-y-3">
              {Object.entries(a30.recovered.byAutomation).map(([k, v]) => (
                <li key={k} className="flex items-center justify-between rounded-xl bg-gray-50 px-3 py-2.5">
                  <span className="text-sm font-medium text-gray-700">{AUTOMATION_NAMES[k] || k}</span>
                  <span className="text-right">
                    <span className="block text-sm font-bold text-gray-900">{inr(v.revenue)}</span>
                    <span className="text-xs text-gray-400">{v.orders} orders</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Sparkles} title="Nothing recovered yet">
              Switch on Abandoned Cart, Welcome and Win-Back — orders they bring back show up here.
            </EmptyState>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-gray-100 pt-4 text-center">
            <div>
              <p className="text-xl font-bold">{a30.leads}</p>
              <p className="text-xs text-gray-500">bulk leads</p>
            </div>
            <div>
              <p className="text-xl font-bold">{a30.instagramPosts}</p>
              <p className="text-xs text-gray-500">Instagram posts</p>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <p className="mb-4 font-bold text-gray-900">Messages per day · last 14 days</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={autopilot.series} margin={{ left: -16, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Tooltip labelFormatter={shortDay} contentStyle={{ borderRadius: 12, border: '1px solid #f1f5f9', fontSize: 12 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="whatsapp" name="WhatsApp" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar dataKey="email" name="Email" stackId="a" fill="#0ea5e9" />
                <Bar dataKey="telegram" name="Telegram (you)" stackId="a" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-bold text-gray-900">Latest activity</p>
            <Link to="/activity" className="text-xs font-semibold text-orange-600 hover:underline">
              View all
            </Link>
          </div>
          {recent.length ? (
            <ul className="divide-y divide-gray-50">
              {recent.map((m) => (
                <li key={m._id} className="flex items-center gap-3 py-2.5">
                  <ChannelIcon channel={m.channel} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800">{m.customerName || m.to}</p>
                    <p className="truncate text-xs text-gray-400">
                      {m.automation?.replace(/_/g, ' ')} · {timeAgo(m.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={m.status} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No messages yet">Activity appears here as soon as an automation runs.</EmptyState>
          )}
        </Card>
      </div>
    </div>
  );
}

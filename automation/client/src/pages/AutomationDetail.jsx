import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Play, Save, Zap as Bolt, Clock, Info, CheckCircle2, AlertTriangle, MessageCircle, Copy } from 'lucide-react';
import { api, inr, num, timeAgo, dateTime } from '../api';
import {
  Card, PageLoader, ErrorBox, Toggle, Badge, Button, Field, Select, ChannelIcon, StatusBadge, EmptyState, useAsync, useAction, useToast, cx,
} from '../components/ui';
import { automationIcon, CATEGORY_STYLE } from '../components/icons';
import { scheduleLabel } from './Automations';

const EVENT_LABELS = {
  'order.placed': 'an order is placed',
  'order.status_changed': 'you change an order status in Admin',
  'user.registered': 'a customer signs up',
  'review.posted': 'a review is posted',
  'bulk.enquiry': 'a bulk enquiry is submitted',
  'product.created': 'you add a product',
  'product.price_dropped': 'you lower a product price',
  'product.back_in_stock': 'a product is back in stock',
};

const CouponCheck = ({ check }) =>
  check ? (
    <p className={cx('mt-1.5 flex items-start gap-1.5 text-xs', check.usable ? 'text-emerald-700' : 'text-amber-700')}>
      {check.usable ? <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />}
      {check.usable
        ? `${check.code} is live in the store${check.description ? ` — ${check.description}` : ''} · used ${check.usedCount}×`
        : `${check.problem}. Create it in Admin → Coupons, or run: node backend/scripts/createAutopilotCoupons.js`}
    </p>
  ) : null;

/** Ready-made AiSensy template text for a campaign field, with copy buttons. */
const TemplateHint = ({ tpl, value, onUseName }) => {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  if (!tpl) return null;
  const copy = (t, msg) => navigator.clipboard.writeText(t).then(() => toast(msg));
  return (
    <div className="mt-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
        <MessageCircle className="h-3.5 w-3.5" /> {open ? 'Hide' : 'Show'} WhatsApp template to submit in AiSensy
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <Badge tone={tpl.category === 'Utility' ? 'blue' : 'orange'}>{tpl.category}</Badge>
            Suggested campaign name <code className="rounded bg-white px-1.5 py-0.5 font-semibold">{tpl.name}</code>
          </div>
          <pre className="whitespace-pre-wrap rounded-lg bg-white p-3 font-sans text-[13px] leading-relaxed text-gray-800">{tpl.text}</pre>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={Copy} onClick={() => copy(tpl.text, 'Template text copied — paste it in AiSensy')}>
              Copy template
            </Button>
            {value !== tpl.name && (
              <Button size="sm" variant="secondary" onClick={() => onUseName(tpl.name)}>
                Use name “{tpl.name}”
              </Button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-gray-500">After AiSensy approves it, create an API campaign with this name, then save here.</p>
        </div>
      )}
    </div>
  );
};

const ConfigField = ({ field, value, onChange, couponCheck, template }) => {
  if (field.type === 'boolean') {
    return (
      <div className="flex items-start justify-between gap-4 rounded-xl border border-gray-100 px-4 py-3">
        <div>
          <p className="text-sm font-medium text-gray-800">{field.label}</p>
          {field.help && <p className="mt-0.5 text-xs text-gray-400">{field.help}</p>}
        </div>
        <Toggle checked={Boolean(value)} onChange={onChange} />
      </div>
    );
  }
  return (
    <Field label={field.label} help={field.help}>
      {field.type === 'select' ? (
        <Select value={value ?? ''} onChange={(e) => onChange(e.target.value)} options={field.options} />
      ) : field.type === 'textarea' ? (
        <textarea className="input min-h-[84px]" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          className="input"
          type={field.type === 'number' ? 'number' : 'text'}
          min={field.min}
          max={field.max}
          value={value ?? ''}
          placeholder={field.key.toLowerCase().includes('campaign') ? 'AiSensy API campaign name (leave blank to skip WhatsApp)' : ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      <CouponCheck check={couponCheck} />
      <TemplateHint tpl={template} value={value} onUseName={onChange} />
    </Field>
  );
};

export default function AutomationDetail() {
  const { key } = useParams();
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/automations/${key}`), [key]);
  const { busy, run } = useAction();
  const [config, setConfig] = useState({});
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (data) {
      setConfig(data.automation.config);
      setDirty(false);
    }
  }, [data]);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;
  const a = data.automation;
  const Icon = automationIcon(a.icon);
  const sched = scheduleLabel(a.schedule);

  const set = (k, v) => {
    setConfig((c) => ({ ...c, [k]: v }));
    setDirty(true);
  };
  const save = () => run('save', () => api.patch(`/app/automations/${key}`, { config }), 'Settings saved').then((r) => r && reload({ silent: true }));
  const toggle = () =>
    run('toggle', () => api.patch(`/app/automations/${key}`, { enabled: !a.enabled }), a.enabled ? 'Paused' : 'Switched on').then(() => reload({ silent: true }));
  const runNow = () =>
    run('run', () => api.post(`/app/automations/${key}/run`), (r) => r?.result?.note || 'Run complete').then(() => reload({ silent: true }));

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/automations" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-800">
        <ArrowLeft className="h-4 w-4" /> All automations
      </Link>

      <Card className="mb-6 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className={cx('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', CATEGORY_STYLE[a.category])}>
            <Icon className="h-6 w-6" />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-gray-900">{a.name}</h1>
              {a.impact === 'high' && <Badge tone="orange">High impact</Badge>}
              <Badge tone={a.enabled ? 'green' : 'gray'}>{a.enabled ? 'Running' : 'Off'}</Badge>
            </div>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-gray-500">{a.description}</p>
          </div>
          <div className="flex items-center gap-3">
            {a.scheduled && (
              <Button variant="secondary" icon={Play} loading={busy === 'run'} onClick={runNow}>
                Run now
              </Button>
            )}
            <div className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2">
              <span className="text-sm font-medium text-gray-600">{a.enabled ? 'On' : 'Off'}</span>
              <Toggle checked={a.enabled} disabled={busy === 'toggle'} onChange={toggle} />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 border-t border-gray-100 pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-gray-400">Sent · 30 days</p>
            <p className="text-lg font-bold">{num(a.stats.sent30)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400">Orders won</p>
            <p className="text-lg font-bold">{num(a.stats.conversions30)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400">Revenue attributed</p>
            <p className="text-lg font-bold">{inr(a.stats.revenue30)}</p>
          </div>
          <div>
            <p className="text-xs text-gray-400">Last run</p>
            <p className="text-sm font-semibold">{a.stats.lastRunAt ? timeAgo(a.stats.lastRunAt) : 'never'}</p>
            {a.stats.lastNote && <p className="truncate text-xs text-gray-400" title={a.stats.lastNote}>{a.stats.lastNote}</p>}
          </div>
        </div>
        {a.stats.lastJobError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">Last error: {a.stats.lastJobError}</p>}
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-bold text-gray-900">Settings</p>
              <Button icon={Save} loading={busy === 'save'} disabled={!dirty} onClick={save}>
                Save changes
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {a.fields.map((f) => (
                <div key={f.key} className={cx((f.type === 'textarea' || f.type === 'boolean' || f.help?.length > 60) && 'sm:col-span-2')}>
                  <ConfigField field={f} value={config[f.key]} onChange={(v) => set(f.key, v)} couponCheck={a.couponChecks?.[f.key]} template={a.waTemplates?.[f.key]} />
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <p className="mb-3 font-bold text-gray-900">How it works</p>
            <ul className="space-y-2.5 text-sm text-gray-600">
              {a.events.map((e) => (
                <li key={e} className="flex gap-2">
                  <Bolt className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" /> Reacts instantly when {EVENT_LABELS[e] || e}
                </li>
              ))}
              {sched && (
                <li className="flex gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" /> Background job {sched}
                </li>
              )}
              <li className="flex gap-2">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                Sends via {a.channels.join(', ')}. WhatsApp needs an approved AiSensy campaign name; leave it blank to use email instead.
              </li>
            </ul>
            <div className="mt-4 flex gap-1.5">
              {a.channels.map((c) => (
                <ChannelIcon key={c} channel={c} withLabel />
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <p className="mb-3 font-bold text-gray-900">Recent messages</p>
            {data.messages.length ? (
              <ul className="divide-y divide-gray-50">
                {data.messages.map((m) => (
                  <li key={m._id} className="py-2.5">
                    <div className="flex items-center gap-2.5">
                      <ChannelIcon channel={m.channel} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-800">{m.customerName || m.to}</p>
                        <p className="truncate text-xs text-gray-400">
                          {m.title} · {dateTime(m.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    {m.error && <p className="ml-9 mt-1 text-xs text-gray-400">{m.error}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Nothing sent yet">{a.enabled ? 'Messages will appear here when this automation triggers.' : 'Switch it on to start.'}</EmptyState>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

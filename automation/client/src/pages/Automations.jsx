import React from 'react';
import { Link } from 'react-router-dom';
import { Workflow, ChevronRight, Clock, Zap as Bolt } from 'lucide-react';
import { api, inr, num, timeAgo } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Toggle, Badge, ChannelIcon, useAsync, useAction, cx } from '../components/ui';
import { automationIcon, CATEGORY_STYLE } from '../components/icons';

const CATEGORIES = ['Sales', 'Retention', 'Marketing', 'Operations'];

export const scheduleLabel = (s) => {
  if (!s) return null;
  if (s.everyMinutes) return s.everyMinutes >= 60 ? `checks every ${s.everyMinutes / 60}h` : `checks every ${s.everyMinutes} min`;
  if (Number.isFinite(s.dailyHour)) return `daily at ${String(s.dailyHour).padStart(2, '0')}:00 IST`;
  return null;
};

export default function Automations() {
  const { data, error, loading, reload } = useAsync(() => api.get('/app/automations'), []);
  const { busy, run } = useAction();

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;
  const list = data.automations;
  const on = list.filter((a) => a.enabled).length;

  const toggle = (a) =>
    run(a.key, () => api.patch(`/app/automations/${a.key}`, { enabled: !a.enabled }), `${a.name} ${a.enabled ? 'paused' : 'switched on'}`).then(() =>
      reload({ silent: true })
    );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        icon={Workflow}
        title="Automations"
        subtitle={`${on} of ${list.length} running. Each one works on its own once switched on — open it to fine-tune timings, channels and WhatsApp templates.`}
      />

      {CATEGORIES.map((cat) => {
        const items = list.filter((a) => a.category === cat);
        if (!items.length) return null;
        return (
          <section key={cat} className="mb-8">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-gray-400">{cat}</h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((a) => {
                const Icon = automationIcon(a.icon);
                const sched = scheduleLabel(a.schedule);
                return (
                  <Card key={a.key} className={cx('flex flex-col p-5 transition hover:shadow-card-hover', a.enabled && 'ring-1 ring-orange-200')}>
                    <div className="flex items-start gap-3">
                      <div className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', CATEGORY_STYLE[a.category])}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-bold leading-snug text-gray-900">{a.name}</p>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {a.impact === 'high' && <Badge tone="orange">High impact</Badge>}
                          <Badge tone={a.enabled ? 'green' : 'gray'}>{a.enabled ? 'Running' : 'Off'}</Badge>
                        </div>
                      </div>
                      <Toggle checked={a.enabled} disabled={busy === a.key} onChange={() => toggle(a)} />
                    </div>

                    <p className="mt-3 flex-1 text-sm leading-relaxed text-gray-500">{a.description}</p>

                    <div className="mt-4 flex items-center gap-1.5">
                      {a.channels.map((c) => (
                        <ChannelIcon key={c} channel={c} />
                      ))}
                      <span className="ml-auto flex items-center gap-1 text-xs text-gray-400">
                        {sched ? <Clock className="h-3.5 w-3.5" /> : <Bolt className="h-3.5 w-3.5" />}
                        {sched || 'instant, on events'}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-gray-50 p-3 text-center">
                      <div>
                        <p className="text-base font-bold text-gray-900">{num(a.stats.sent30)}</p>
                        <p className="text-[11px] text-gray-500">sent · 30d</p>
                      </div>
                      <div>
                        <p className="text-base font-bold text-gray-900">{num(a.stats.conversions30)}</p>
                        <p className="text-[11px] text-gray-500">orders won</p>
                      </div>
                      <div>
                        <p className="text-base font-bold text-gray-900">{a.stats.revenue30 ? inr(a.stats.revenue30) : '—'}</p>
                        <p className="text-[11px] text-gray-500">revenue</p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
                      <span className={cx('text-xs', a.stats.lastJobError ? 'text-red-500' : 'text-gray-400')}>
                        {a.stats.lastJobError ? `Last run failed: ${a.stats.lastJobError.slice(0, 40)}` : a.stats.lastRunAt ? `Last run ${timeAgo(a.stats.lastRunAt)}` : 'Not run yet'}
                      </span>
                      <Link to={`/automations/${a.key}`} className="inline-flex items-center gap-0.5 text-sm font-semibold text-orange-600 hover:underline">
                        Configure <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </Card>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

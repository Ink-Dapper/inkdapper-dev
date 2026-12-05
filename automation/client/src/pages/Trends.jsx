import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, Play, Trash2, ImagePlus, ExternalLink, Settings2, Globe, Shirt, Clapperboard, Hash } from 'lucide-react';
import { api, dateTime, timeAgo } from '../api';
import { Card, PageHeader, Button, Badge, EmptyState, ErrorBox, PageLoader, useAsync, useAction, cx } from '../components/ui';

const TrendCard = ({ insightId, trend, index, onDraft, busy }) => (
  <div className="rounded-2xl border border-gray-100 bg-white p-4">
    <div className="flex items-start gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500 text-xs font-bold text-white">{index + 1}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold text-gray-900">{trend.title}</p>
          {trend.urgency && <Badge tone={trend.urgency === 'this week' ? 'red' : 'amber'}>{trend.urgency}</Badge>}
        </div>
        {trend.why && <p className="mt-1 text-sm text-gray-500">{trend.why}</p>}
      </div>
    </div>
    <div className="mt-3 space-y-2 text-sm">
      {trend.designIdea && (
        <p className="flex gap-2 text-gray-700">
          <Shirt className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
          <span>
            <b>Design:</b> {trend.designIdea}
          </span>
        </p>
      )}
      {trend.postIdea && (
        <p className="flex gap-2 text-gray-700">
          <Clapperboard className="mt-0.5 h-4 w-4 shrink-0 text-pink-500" />
          <span>
            <b>Post / Reel:</b> {trend.postIdea}
          </span>
        </p>
      )}
      {trend.hashtags?.length > 0 && (
        <p className="flex gap-2 text-xs text-sky-700">
          <Hash className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{trend.hashtags.join(' ')}</span>
        </p>
      )}
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-50 pt-3">
      {trend.product ? <span className="text-xs text-gray-500">Matched product: <b className="text-gray-700">{trend.product.name}</b></span> : <span className="text-xs text-gray-400">No matching product found</span>}
      <div className="ml-auto">
        {trend.postId ? (
          <Link to="/instagram" className="inline-flex items-center gap-1 text-xs font-semibold text-pink-600 hover:underline">
            Draft in Instagram queue <ExternalLink className="h-3 w-3" />
          </Link>
        ) : trend.product ? (
          <Button size="sm" variant="secondary" icon={ImagePlus} loading={busy === `d-${insightId}-${index}`} onClick={() => onDraft(insightId, index)}>
            Create Instagram draft
          </Button>
        ) : null}
      </div>
    </div>
  </div>
);

export default function Trends() {
  const { data, error, loading, reload } = useAsync(() => api.get('/app/insights'), []);
  const { busy, run } = useAction();
  const [open, setOpen] = useState(0);
  const running = data?.running;

  // While research runs in the background, refresh every 5s
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => reload({ silent: true }), 5000);
    return () => clearInterval(t);
  }, [running, reload]);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;

  const items = data.items || [];
  const start = () =>
    run('run', () => api.post('/app/insights/run'), (r) => (r.started ? 'Researching trends… this takes 1–2 minutes' : r.message)).then(() => reload({ silent: true }));
  const draft = (id, index) => run(`d-${id}-${index}`, () => api.post(`/app/insights/${id}/draft`, { index }), 'Draft added to the Instagram queue').then((r) => r && reload({ silent: true }));
  const remove = (id) => window.confirm('Delete this report?') && run('del', () => api.del(`/app/insights/${id}`), 'Deleted').then(() => reload({ silent: true }));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        icon={TrendingUp}
        title="Trend Radar"
        subtitle="Every week the AI searches the web for what is trending in India — pop culture, festivals, Reels formats, streetwear styles — and turns it into original design ideas and Instagram drafts matched to your products."
        actions={
          <>
            <Link to="/automations/trend_radar" className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              <Settings2 className="h-4 w-4" /> Schedule & focus
            </Link>
            <Button icon={Play} loading={busy === 'run' || running} onClick={start}>
              {running ? 'Researching…' : 'Run now'}
            </Button>
          </>
        }
      />

      {data.lastRun?.error && (
        <div className="mb-4">
          <ErrorBox error={{ message: `Last run failed: ${data.lastRun.error}` }} />
        </div>
      )}

      {!items.length ? (
        <Card>
          <EmptyState
            icon={TrendingUp}
            title={running ? 'Researching what is trending…' : 'No trend reports yet'}
            action={!running && <Button icon={Play} onClick={start}>Run Trend Radar now</Button>}
          >
            {running ? 'This usually takes 1–2 minutes. You can leave this page — the report is also sent to Telegram.' : 'Needs the OpenAI key (Integrations). Instagram drafts are never posted without your approval.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((r, i) => (
            <Card key={r._id} className="overflow-hidden">
              <button className="flex w-full items-center gap-3 p-5 text-left" onClick={() => setOpen(open === i ? -1 : i)}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-gray-900">{r.title}</p>
                    {r.webSearch ? (
                      <Badge tone="green">
                        <Globe className="h-3 w-3" /> live web search
                      </Badge>
                    ) : (
                      <Badge tone="amber">AI knowledge only</Badge>
                    )}
                    {r.postIds?.length > 0 && <Badge tone="purple">{r.postIds.length} Instagram drafts</Badge>}
                  </div>
                  <p className={cx('mt-1 text-sm text-gray-500', open !== i && 'line-clamp-2')}>{r.summary}</p>
                </div>
                <span className="shrink-0 text-xs text-gray-400" title={dateTime(r.createdAt)}>
                  {timeAgo(r.createdAt)}
                </span>
              </button>
              {open === i && (
                <div className="border-t border-gray-100 bg-gray-50/50 p-5">
                  <div className="grid gap-3 md:grid-cols-2">
                    {(r.items || []).map((t, idx) => (
                      <TrendCard key={idx} insightId={r._id} trend={t} index={idx} onDraft={draft} busy={busy} />
                    ))}
                  </div>
                  {r.sources?.length > 0 && (
                    <div className="mt-4">
                      <p className="label">Sources</p>
                      <ul className="space-y-1 text-xs">
                        {r.sources.map((s) => (
                          <li key={s.url}>
                            <a href={s.url} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                              {s.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="mt-4 flex justify-end">
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => remove(r._id)}>
                      Delete report
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

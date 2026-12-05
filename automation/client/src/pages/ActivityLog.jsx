import React, { useState } from 'react';
import { Activity, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { api, dateTime } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, StatusBadge, ChannelIcon, EmptyState, Tabs, Select, Button, Badge, useAsync, Modal } from '../components/ui';

const Pager = ({ page, pages, onPage }) =>
  pages > 1 ? (
    <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-5 py-3 text-sm text-gray-500">
      <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} />
      Page {page} of {pages}
      <Button size="sm" variant="secondary" icon={ChevronRight} disabled={page >= pages} onClick={() => onPage(page + 1)} />
    </div>
  ) : null;

const Messages = () => {
  const [f, setF] = useState({ channel: '', status: '', q: '', page: 1 });
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/messages?${qs}`), [qs]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-4">
        <form
          className="relative min-w-[220px] flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            setF({ ...f, q, page: 1 });
          }}
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className="input pl-9" placeholder="Search name, phone, email, subject…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <Select
          className="!w-40"
          value={f.channel}
          onChange={(e) => setF({ ...f, channel: e.target.value, page: 1 })}
          options={[
            { value: '', label: 'All channels' },
            { value: 'whatsapp', label: 'WhatsApp' },
            { value: 'email', label: 'Email' },
            { value: 'telegram', label: 'Telegram' },
          ]}
        />
        <Select
          className="!w-40"
          value={f.status}
          onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}
          options={[
            { value: '', label: 'Any status' },
            { value: 'sent', label: 'Sent' },
            { value: 'simulated', label: 'Simulated' },
            { value: 'failed', label: 'Failed' },
            { value: 'skipped', label: 'Skipped' },
          ]}
        />
      </div>
      {loading && !data ? (
        <PageLoader />
      ) : data.items.length ? (
        <>
          <ul className="divide-y divide-gray-50">
            {data.items.map((m) => (
              <li key={m._id}>
                <button className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-gray-50/70" onClick={() => setOpen(m)}>
                  <ChannelIcon channel={m.channel} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800">
                      {m.customerName || m.to} <span className="font-normal text-gray-400">· {m.to}</span>
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {(m.automation || '').replace(/_/g, ' ')} · {m.title}
                      {m.error ? ` · ${m.error}` : ''}
                    </p>
                  </div>
                  {m.category === 'marketing' && <Badge className="hidden sm:inline-flex">marketing</Badge>}
                  <StatusBadge status={m.status} />
                  <span className="hidden w-28 text-right text-xs text-gray-400 md:block">{dateTime(m.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
          <Pager page={data.page} pages={data.pages} onPage={(page) => setF({ ...f, page })} />
        </>
      ) : (
        <EmptyState title="No messages match">Messages from automations, campaigns and n8n appear here.</EmptyState>
      )}
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title="Message details">
        {open && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <ChannelIcon channel={open.channel} withLabel />
              <StatusBadge status={open.status} />
              <Badge>{open.category}</Badge>
            </div>
            <p>
              <span className="text-gray-400">To:</span> {open.customerName} {open.to}
            </p>
            <p>
              <span className="text-gray-400">Automation:</span> {open.automation || '—'}
            </p>
            <p>
              <span className="text-gray-400">{open.channel === 'email' ? 'Subject' : 'Template'}:</span> {open.title}
            </p>
            <p>
              <span className="text-gray-400">When:</span> {dateTime(open.createdAt)}
            </p>
            {open.error && <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">{open.error}</p>}
            <div>
              <span className="label">Content</span>
              <p className="whitespace-pre-wrap rounded-xl border border-gray-100 p-3 text-gray-700">{open.preview || '—'}</p>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
};

const Events = () => {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/events?page=${page}`), [page]);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  return (
    <Card>
      {loading && !data ? (
        <PageLoader />
      ) : data.items.length ? (
        <>
          <ul className="divide-y divide-gray-50">
            {data.items.map((e) => (
              <li key={e._id} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">{e.type}</code>
                  <span className="text-xs text-gray-500">{data.eventTypes[e.type]}</span>
                  <Badge tone={e.source === 'store' ? 'blue' : 'purple'}>{e.source}</Badge>
                  {e.forwardedToN8n !== 'no' && <Badge tone={e.forwardedToN8n === 'ok' ? 'green' : 'red'}>n8n {e.forwardedToN8n}</Badge>}
                  <span className="ml-auto text-xs text-gray-400">{dateTime(e.createdAt)}</span>
                </div>
                {e.results?.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {e.results.map((r, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-100 px-2 py-1 text-xs text-gray-600" title={r.note}>
                        {r.automation.replace(/_/g, ' ')} <StatusBadge status={r.status} />
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-gray-400">{e.processedAt ? 'No automation acted on this event' : 'Processing…'}</p>
                )}
              </li>
            ))}
          </ul>
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </>
      ) : (
        <EmptyState title="No events received yet">
          Set AUTOPILOT_URL and AUTOPILOT_EVENT_SECRET in backend/.env and restart the store backend — orders, signups, reviews and product changes will stream in here.
        </EmptyState>
      )}
    </Card>
  );
};

export default function ActivityLog() {
  const [tab, setTab] = useState('messages');
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader icon={Activity} title="Activity log" subtitle="Every message Autopilot sent (or skipped, and why) and every event it received from your store." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'messages', label: 'Messages' },
          { value: 'events', label: 'Store events' },
        ]}
      />
      {tab === 'messages' ? <Messages /> : <Events />}
    </div>
  );
}

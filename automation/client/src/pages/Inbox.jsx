import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Inbox as InboxIcon, Send, RefreshCw, CheckCircle2, RotateCcw, Copy, ExternalLink, FlaskConical, StickyNote, Trash2, Search, Bot, User, AlertTriangle, Globe,
} from 'lucide-react';
import { api, timeAgo, dateTime } from '../api';
import { Card, PageHeader, Button, Badge, ChannelIcon, EmptyState, ErrorBox, PageLoader, Select, Field, Modal, Tabs, useAsync, useAction, useToast, cx } from '../components/ui';

const PRIORITY_TONE = { urgent: 'red', high: 'amber', normal: 'gray', low: 'gray' };
const SENTIMENT_ICON = { angry: '😡', negative: '🙁', neutral: '😐', positive: '🙂' };
const CATEGORY_LABEL = {
  order_status: 'Order status', product: 'Product', size: 'Size', payment: 'Payment', return_exchange: 'Return / exchange',
  complaint: 'Complaint', bulk: 'Bulk order', custom_design: 'Custom design', other: 'Other',
};
const REPLY_STATUS = { sent: 'sent', simulated: 'simulated (test)', relay: 'sent by n8n', failed: 'failed', skipped: 'not sent' };

const Channel = ({ channel }) =>
  ['whatsapp', 'email', 'instagram', 'telegram'].includes(channel) ? (
    <ChannelIcon channel={channel} />
  ) : (
    <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gray-100 text-gray-500" title={channel}>
      <Globe className="h-3.5 w-3.5" />
    </span>
  );

// ── Try the agent ───────────────────────────────────────────────────────────
const TryAgent = ({ open, onClose, onDone }) => {
  const [form, setForm] = useState({ channel: 'whatsapp', from: '9876543210', name: 'Test Customer', text: 'Hi, en order eppo varum? Black oversized tee XL la stock irukka?', subject: '' });
  const { busy, run } = useAction();
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const submit = async () => {
    const r = await run('try', () => api.post('/app/support/simulate', form));
    if (r) onDone(r);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Try the AI support agent"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={Send} loading={busy === 'try'} onClick={submit}>
            Send as customer
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-gray-500">
        Pretend to be a customer. The message goes through the real flow (triage, live order lookup, reply). In test mode the reply is only simulated.
        Use a phone / email that has orders in your store to see order tracking.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Channel">
          <Select
            value={form.channel}
            onChange={(e) => set('channel', e.target.value)}
            options={[
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'email', label: 'Email' },
              { value: 'instagram', label: 'Instagram DM (via n8n)' },
              { value: 'website', label: 'Website chat (via n8n)' },
            ]}
          />
        </Field>
        <Field label={form.channel === 'email' ? 'Customer email' : form.channel === 'whatsapp' ? 'Customer phone' : 'Customer handle'}>
          <input className="input" value={form.from} onChange={(e) => set('from', e.target.value)} />
        </Field>
        <Field label="Name">
          <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        {form.channel === 'email' && (
          <Field label="Subject">
            <input className="input" value={form.subject} onChange={(e) => set('subject', e.target.value)} />
          </Field>
        )}
        <Field label="Message" className="sm:col-span-2">
          <textarea className="input min-h-[100px]" value={form.text} onChange={(e) => set('text', e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};

// ── Conversation pane ───────────────────────────────────────────────────────
const Conversation = ({ id, canSend, onChanged }) => {
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/tickets/${id}`), [id]);
  const [draft, setDraft] = useState('');
  const [instruction, setInstruction] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  const toast = useToast();
  const endRef = useRef(null);
  const t = data?.ticket;

  useEffect(() => {
    if (t) setDraft(t.draftReply || '');
  }, [t?._id, t?.draftReply]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [t?.messages?.length]);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !t) return <PageLoader />;
  if (!t) return null;

  const after = (r) => {
    if (r) {
      reload({ silent: true });
      onChanged();
    }
    return r;
  };
  const sendable = t.channel === 'email' ? canSend.email : t.channel === 'whatsapp' ? canSend.whatsapp : false;
  const waLink = t.channel === 'whatsapp' ? `https://wa.me/${t.from}${draft ? `?text=${encodeURIComponent(draft)}` : ''}` : '';

  const send = (resolve) =>
    run('send', () => api.post(`/app/tickets/${t._id}/reply`, { text: draft, resolve }), (r) => `Reply ${REPLY_STATUS[r.delivery] || r.delivery}`).then(after);
  const setStatus = (status) => run(`st-${status}`, () => api.patch(`/app/tickets/${t._id}`, { status }), status === 'resolved' ? 'Marked resolved' : 'Re-opened').then(after);
  const regenerate = () => run('regen', () => api.post(`/app/tickets/${t._id}/regenerate`, { instruction }), 'New draft written').then((r) => {
    after(r);
    if (r) setInstruction('');
  });
  const addNote = () => run('note', () => api.post(`/app/tickets/${t._id}/note`, { text: note }), 'Note added').then((r) => {
    after(r);
    if (r) setNote('');
  });
  const remove = () => {
    if (!window.confirm('Delete this conversation?')) return;
    run('del', () => api.del(`/app/tickets/${t._id}`), 'Deleted').then((r) => r && onChanged(true));
  };

  return (
    <Card className="flex h-full min-h-[560px] flex-col">
      <div className="flex flex-wrap items-start gap-3 border-b border-gray-100 p-4">
        <Channel channel={t.channel} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-gray-900">{t.name || t.from}</p>
          <p className="truncate text-xs text-gray-500">
            {t.from}
            {t.subject ? ` · ${t.subject}` : ''}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
            <Badge tone="blue">{CATEGORY_LABEL[t.category] || t.category}</Badge>
            <Badge>
              {SENTIMENT_ICON[t.sentiment] || ''} {t.sentiment}
            </Badge>
            {t.language && <Badge>{t.language}</Badge>}
            {t.needsHuman && (
              <Badge tone="red">
                <AlertTriangle className="h-3 w-3" /> needs you
              </Badge>
            )}
          </div>
        </div>
        <div className="flex gap-1.5">
          {t.status === 'resolved' ? (
            <Button size="sm" variant="secondary" icon={RotateCcw} loading={busy === 'st-open'} onClick={() => setStatus('open')}>
              Re-open
            </Button>
          ) : (
            <Button size="sm" variant="secondary" icon={CheckCircle2} loading={busy === 'st-resolved'} onClick={() => setStatus('resolved')}>
              Resolve
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={Trash2} title="Delete" onClick={remove} />
        </div>
      </div>

      {t.summary && (
        <div className="border-b border-gray-100 bg-gray-50 px-4 py-2 text-xs text-gray-600">
          <b>AI summary:</b> {t.summary}
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto p-4 scrollbar-thin">
        {t.messages.map((m) =>
          m.role === 'note' ? (
            <div key={m._id} className="mx-auto max-w-[90%] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <StickyNote className="mr-1 inline h-3 w-3" /> {m.text} <span className="text-amber-600">· {timeAgo(m.at)}</span>
            </div>
          ) : (
            <div key={m._id} className={cx('flex', m.role === 'customer' ? 'justify-start' : 'justify-end')}>
              <div className="max-w-[85%]">
                <div
                  className={cx(
                    'whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed',
                    m.role === 'customer' ? 'rounded-bl-md bg-gray-100 text-gray-800' : m.role === 'ai' ? 'rounded-br-md bg-orange-50 text-gray-800 ring-1 ring-orange-100' : 'rounded-br-md bg-gray-900 text-white'
                  )}
                >
                  {m.text}
                </div>
                <p className={cx('mt-1 flex items-center gap-1 text-[11px] text-gray-400', m.role !== 'customer' && 'justify-end')}>
                  {m.role === 'ai' ? <Bot className="h-3 w-3" /> : m.role === 'owner' ? <User className="h-3 w-3" /> : null}
                  {m.role === 'ai' ? 'AI' : m.role === 'owner' ? 'You' : m.media ? m.media : ''} · {dateTime(m.at)}
                  {m.status && ` · ${REPLY_STATUS[m.status] || m.status}`}
                </p>
              </div>
            </div>
          )
        )}
        <div ref={endRef} />
      </div>

      <div className="space-y-3 border-t border-gray-100 p-4">
        <div className="flex items-center justify-between">
          <span className="label !mb-0">{t.draftReply ? 'AI draft — edit and send' : 'Your reply'}</span>
          <Button size="sm" variant="ghost" icon={Copy} disabled={!draft} onClick={() => navigator.clipboard.writeText(draft).then(() => toast('Copied'))}>
            Copy
          </Button>
        </div>
        <textarea className="input min-h-[110px]" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a reply or let the AI draft one…" />
        <div className="flex flex-wrap items-center gap-2">
          {sendable ? (
            <>
              <Button icon={Send} loading={busy === 'send'} disabled={!draft.trim()} onClick={() => send(false)}>
                Send
              </Button>
              <Button variant="secondary" loading={busy === 'send'} disabled={!draft.trim()} onClick={() => send(true)}>
                Send & resolve
              </Button>
            </>
          ) : t.channel === 'whatsapp' ? (
            <a href={waLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-600">
              <ExternalLink className="h-4 w-4" /> Open in WhatsApp
            </a>
          ) : (
            <p className="text-xs text-gray-500">
              {t.channel === 'email' ? (
                <>
                  Connect <Link to="/integrations" className="underline">Email · SMTP</Link> to reply from here.
                </>
              ) : (
                `Replies for ${t.channel} are delivered by your n8n workflow.`
              )}
            </p>
          )}
          <div className="ml-auto flex min-w-[240px] flex-1 gap-2">
            <input className="input !py-2 text-xs" placeholder="Tell the AI how to reply (optional)…" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
            <Button size="sm" variant="secondary" icon={RefreshCw} loading={busy === 'regen'} onClick={regenerate} className="shrink-0 whitespace-nowrap">
              AI draft
            </Button>
          </div>
        </div>
        {t.channel === 'whatsapp' && !sendable && (
          <p className="text-[11px] text-gray-400">
            To send WhatsApp replies from here (and let the AI answer customers automatically), connect a WhatsApp Cloud API number in{' '}
            <Link to="/integrations" className="underline">
              Integrations
            </Link>
            .
          </p>
        )}
        <div className="flex gap-2">
          <input className="input !py-2 text-xs" placeholder="Internal note (only you see it)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" variant="ghost" icon={StickyNote} disabled={!note.trim()} loading={busy === 'note'} onClick={addNote} className="shrink-0 whitespace-nowrap">
            Add note
          </Button>
        </div>
      </div>
    </Card>
  );
};

// ── Page ────────────────────────────────────────────────────────────────────
export default function Inbox() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState('open');
  const [channel, setChannel] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [tryOpen, setTryOpen] = useState(false);
  const selected = params.get('ticket') || '';
  const select = (id) => setParams(id ? { ticket: id } : {}, { replace: true });

  const list = useAsync(
    () => api.get(`/app/tickets?status=${status}${channel ? `&channel=${channel}` : ''}${search ? `&q=${encodeURIComponent(search)}` : ''}`),
    [status, channel, search]
  );
  const status_ = useAsync(() => api.get('/app/assistant/status'), []);

  useEffect(() => {
    const t = setInterval(() => list.reload({ silent: true }), 20000);
    return () => clearInterval(t);
  }, [list.reload]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = list.data?.items || [];
  const counts = list.data?.counts || {};
  const canSend = list.data?.canSend || { email: false, whatsapp: false };
  const s = status_.data;
  const sources = useMemo(
    () => [
      { label: 'Email inbox', on: Boolean(s?.email?.inbox && s?.email?.address), hint: s?.email?.lastError || s?.email?.lastNote },
      { label: 'WhatsApp (Cloud API)', on: Boolean(s?.whatsapp?.cloudConnected) },
      { label: 'n8n (Instagram DM, website chat…)', on: true, hint: 'POST /api/v1/inbox' },
    ],
    [s]
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        icon={InboxIcon}
        title="Support Inbox"
        subtitle="Customer messages from WhatsApp, email and n8n channels. The AI triages each one, looks up their real orders and replies — or drafts a reply for you when it needs a human."
        actions={
          <>
            <Button variant="secondary" icon={FlaskConical} onClick={() => setTryOpen(true)}>
              Try the agent
            </Button>
            <Link to="/integrations#support" className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              Settings
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        {sources.map((x) => (
          <span key={x.label} title={x.hint || ''} className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium', x.on ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500')}>
            <span className={cx('h-1.5 w-1.5 rounded-full', x.on ? 'bg-emerald-500' : 'bg-gray-400')} />
            {x.label}: {x.on ? 'on' : 'not connected'}
          </span>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card className="flex max-h-[calc(100vh-220px)] min-h-[560px] flex-col">
          <div className="space-y-2 border-b border-gray-100 p-3">
            <Tabs
              value={status}
              onChange={setStatus}
              tabs={[
                { value: 'open', label: `Open${counts.open || counts.waiting ? ` (${(counts.open || 0) + (counts.waiting || 0)})` : ''}` },
                { value: 'resolved', label: 'Resolved' },
                { value: 'all', label: 'All' },
              ]}
            />
            <div className="flex gap-2">
              <form
                className="relative flex-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearch(q.trim());
                }}
              >
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input className="input !py-2 !pl-8 text-xs" placeholder="Search name, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} />
              </form>
              <Select
                className="!w-28 !py-2 text-xs"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                options={[
                  { value: '', label: 'All' },
                  { value: 'whatsapp', label: 'WhatsApp' },
                  { value: 'email', label: 'Email' },
                  { value: 'instagram', label: 'Instagram' },
                  { value: 'website', label: 'Website' },
                ]}
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-thin">
            {list.error ? (
              <div className="p-3">
                <ErrorBox error={list.error} onRetry={list.reload} />
              </div>
            ) : list.loading && !list.data ? (
              <PageLoader />
            ) : !items.length ? (
              <EmptyState title={status === 'open' ? 'No open conversations' : 'Nothing here'}>
                {status === 'open' ? 'When customers message you, they appear here. Click “Try the agent” to see how it works.' : ''}
              </EmptyState>
            ) : (
              items.map((t) => (
                <button
                  key={t._id}
                  onClick={() => select(t._id)}
                  className={cx('flex w-full gap-3 border-b border-gray-50 px-3 py-3 text-left transition hover:bg-gray-50', selected === t._id && 'bg-orange-50/60')}
                >
                  <Channel channel={t.channel} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className={cx('truncate text-sm', t.unread ? 'font-bold text-gray-900' : 'font-medium text-gray-700')}>{t.name || t.from}</p>
                      <span className="ml-auto shrink-0 text-[11px] text-gray-400">{timeAgo(t.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-xs text-gray-500">{t.summary || t.lastText}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {t.priority !== 'normal' && <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>}
                      {t.needsHuman && t.status !== 'resolved' && <Badge tone="red">needs you</Badge>}
                      {t.hasDraft && <Badge tone="amber">draft</Badge>}
                      {t.status === 'waiting' && <Badge tone="blue">replied</Badge>}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        <div>
          {selected ? (
            <Conversation
              key={selected}
              id={selected}
              canSend={canSend}
              onChanged={(deleted) => {
                list.reload({ silent: true });
                if (deleted === true) select('');
              }}
            />
          ) : (
            <Card>
              <EmptyState icon={Bot} title="Pick a conversation">
                The AI answers order-status, size, price and stock questions by itself. Complaints, refunds and anything unclear are flagged “needs you” and sent to your Telegram with a suggested reply.
              </EmptyState>
            </Card>
          )}
        </div>
      </div>

      <TryAgent
        open={tryOpen}
        onClose={() => setTryOpen(false)}
        onDone={(r) => {
          setTryOpen(false);
          setStatus('open');
          list.reload({ silent: true });
          select(r.ticketId);
        }}
      />
    </div>
  );
}

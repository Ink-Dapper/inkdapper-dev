import React, { useEffect, useState } from 'react';
import { Briefcase, Phone, Mail, Sparkles, Send, Trash2, Plus, MessageCircle } from 'lucide-react';
import { api, dateTime, inr, num, timeAgo } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Button, Field, Select, StatusBadge, Modal, EmptyState, Tabs, useAsync, useAction } from '../components/ui';

const STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'quoted', label: 'Quote sent' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

const waLink = (phone, text) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

const LeadDrawer = ({ lead, onClose, onChanged }) => {
  const [form, setForm] = useState(lead);
  const { busy, run } = useAction();
  useEffect(() => setForm(lead), [lead]);

  const patch = (data, msg) => run('patch', () => api.patch(`/app/leads/${lead._id}`, data), msg).then((r) => r && (setForm(r.lead), onChanged()));
  const regen = () => run('ai', () => api.post(`/app/leads/${lead._id}/quote`), 'Quote drafted').then((r) => r && (setForm(r.lead), onChanged()));
  const sendQuote = () =>
    run('send', () => api.post(`/app/leads/${lead._id}/send-quote`, { text: form.aiQuote }), (r) => (r.delivery === 'simulated' ? 'Test mode: email simulated' : 'Quote emailed')).then(
      (r) => r && (setForm(r.lead), onChanged())
    );
  const remove = () => window.confirm('Delete this lead?') && run('del', () => api.del(`/app/leads/${lead._id}`), 'Deleted').then((r) => r && (onChanged(), onClose()));

  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={`${form.name}${form.organization ? ` · ${form.organization}` : ''}`}
      footer={
        <>
          <Button variant="danger" icon={Trash2} onClick={remove} className="mr-auto">
            Delete
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button loading={busy === 'patch'} onClick={() => patch({ status: form.status, value: Number(form.value) || 0, notes: form.notes, aiQuote: form.aiQuote }, 'Saved')}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-5">
        <div className="space-y-4 md:col-span-2">
          <div className="rounded-xl bg-gray-50 p-4 text-sm">
            <p className="text-2xl font-bold text-gray-900">{num(form.quantity)} pcs</p>
            <p className="text-gray-500">{form.productType || 'Any product'}</p>
            <div className="mt-3 space-y-1.5">
              <a href={`tel:${form.phone}`} className="flex items-center gap-2 text-gray-700 hover:text-orange-600">
                <Phone className="h-4 w-4 text-gray-400" /> {form.phone}
              </a>
              {form.email && (
                <a href={`mailto:${form.email}`} className="flex items-center gap-2 text-gray-700 hover:text-orange-600">
                  <Mail className="h-4 w-4 text-gray-400" /> {form.email}
                </a>
              )}
              <a href={waLink(form.phone, `Hi ${form.name}, this is Ink Dapper about your bulk order enquiry for ${form.quantity} pcs.`)} target="_blank" rel="noreferrer" className="flex items-center gap-2 font-medium text-emerald-600 hover:underline">
                <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
              </a>
            </div>
            <p className="mt-3 text-xs text-gray-400">Received {dateTime(form.createdAt)} · {form.source}</p>
          </div>
          {form.message && (
            <div>
              <span className="label">Their message</span>
              <p className="whitespace-pre-wrap rounded-xl border border-gray-100 p-3 text-sm text-gray-700">{form.message}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={STATUSES} />
            </Field>
            <Field label="Deal value (₹)">
              <input className="input" type="number" min={0} value={form.value || ''} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <textarea className="input min-h-[80px]" value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
        <div className="md:col-span-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label mb-0">Quote email</span>
            <Button size="sm" variant="secondary" icon={Sparkles} loading={busy === 'ai'} onClick={regen}>
              {form.aiQuote ? 'Redraft with AI' : 'Draft with AI'}
            </Button>
          </div>
          <textarea
            className="input min-h-[300px] text-[13px] leading-relaxed"
            placeholder="Draft a quote with AI (uses the pricing guidance from the Bulk Lead automation), then edit before sending."
            value={form.aiQuote || ''}
            onChange={(e) => setForm({ ...form, aiQuote: e.target.value })}
          />
          <div className="mt-3 flex justify-end">
            <Button icon={Send} loading={busy === 'send'} disabled={!form.email || !form.aiQuote} onClick={sendQuote}>
              Email quote to {form.email ? form.email : 'customer'}
            </Button>
          </div>
          {!form.email && <p className="mt-2 text-right text-xs text-gray-400">No email on this lead — copy the quote into WhatsApp instead.</p>}
        </div>
      </div>
    </Modal>
  );
};

const NewLead = ({ onClose, onCreated }) => {
  const [f, setF] = useState({ name: '', phone: '', email: '', organization: '', quantity: '', productType: '', message: '' });
  const { busy, run } = useAction();
  const save = () => run('save', () => api.post('/app/leads', { ...f, quantity: Number(f.quantity) || 0 }), 'Lead added').then((r) => r && onCreated());
  return (
    <Modal open onClose={onClose} title="Add a lead" footer={<Button loading={busy === 'save'} onClick={save}>Add lead</Button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ['name', 'Name *'],
          ['phone', 'Phone *'],
          ['email', 'Email'],
          ['organization', 'Organisation'],
          ['quantity', 'Quantity'],
          ['productType', 'Product type'],
        ].map(([k, l]) => (
          <Field key={k} label={l}>
            <input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </Field>
        ))}
        <Field label="Message / requirement" className="sm:col-span-2">
          <textarea className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
};

export default function Leads() {
  const [tab, setTab] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/leads${tab ? `?status=${tab}` : ''}`), [tab]);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  const counts = data?.counts || {};
  const pipeline = ['new', 'contacted', 'quoted'].reduce((s, k) => s + (counts[k]?.value || 0), 0);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        icon={Briefcase}
        title="Bulk & corporate leads"
        subtitle="Every enquiry from the Bulk Order page lands here with an AI-drafted quote. You get a Telegram ping instantly and a reminder if it is not followed up."
        actions={
          <Button variant="secondary" icon={Plus} onClick={() => setAdding(true)}>
            Add lead
          </Button>
        }
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-4">
        {[
          ['New', counts.new?.n || 0, 'text-orange-600'],
          ['In progress', (counts.contacted?.n || 0) + (counts.quoted?.n || 0), 'text-sky-600'],
          ['Won', counts.won?.n || 0, 'text-emerald-600'],
          ['Open pipeline', inr(pipeline), 'text-gray-900'],
        ].map(([l, v, cls]) => (
          <Card key={l} className="p-4">
            <p className="text-xs text-gray-500">{l}</p>
            <p className={`text-xl font-bold ${cls}`}>{v}</p>
          </Card>
        ))}
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[{ value: '', label: 'All' }, ...STATUSES]} />
      <Card>
        {loading && !data ? (
          <PageLoader />
        ) : data.items.length ? (
          <ul className="divide-y divide-gray-50">
            {data.items.map((l) => (
              <li key={l._id}>
                <button onClick={() => setOpen(l)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-gray-50/70">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-sm font-bold text-orange-600">
                    {(l.name || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-gray-900">
                      {l.name}
                      {l.organization && <span className="font-normal text-gray-400"> · {l.organization}</span>}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {num(l.quantity)} pcs · {l.productType || 'any'} · {l.phone}
                    </p>
                  </div>
                  {l.aiQuote && l.status === 'new' && (
                    <span className="hidden items-center gap-1 text-xs font-medium text-violet-600 sm:flex">
                      <Sparkles className="h-3.5 w-3.5" /> quote ready
                    </span>
                  )}
                  <StatusBadge status={l.status} />
                  <span className="hidden w-16 text-right text-xs text-gray-400 sm:block">{timeAgo(l.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Briefcase} title="No leads yet">
            Switch on the “Bulk Order Lead Assistant” automation — enquiries from your Bulk Order page will appear here.
          </EmptyState>
        )}
      </Card>
      {open && <LeadDrawer lead={open} onClose={() => setOpen(null)} onChanged={() => reload({ silent: true })} />}
      {adding && (
        <NewLead
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            reload({ silent: true });
          }}
        />
      )}
    </div>
  );
}

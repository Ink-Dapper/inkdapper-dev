import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, Send, CalendarClock, Sparkles, Copy, Trash2, XCircle, Users, Plus, X } from 'lucide-react';
import { api, dateTime, num, toLocalInput } from '../api';
import { Card, PageLoader, ErrorBox, Button, Field, Select, StatusBadge, Modal, useAsync, useAction, useToast, cx } from '../components/ui';
import { AUDIENCES } from './Campaigns';

const LANGS = [
  { value: 'english', label: 'English' },
  { value: 'tanglish', label: 'Tanglish' },
  { value: 'tamil', label: 'Tamil' },
  { value: 'hinglish', label: 'Hinglish' },
];
const TONES = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'hype', label: 'Hype / urgent' },
  { value: 'premium', label: 'Premium / classy' },
  { value: 'festive', label: 'Festive' },
];

const AiWriter = ({ open, onClose, channel, onApply }) => {
  const [form, setForm] = useState({ goal: '', offer: '', tone: 'friendly', language: 'english' });
  const [out, setOut] = useState(null);
  const { busy, run } = useAction();
  const go = () => run('ai', () => api.post('/app/ai/campaign-copy', { ...form, channel })).then((r) => r && setOut(r.copy));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Write with AI"
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button icon={Sparkles} loading={busy === 'ai'} onClick={go}>
            {out ? 'Rewrite' : 'Generate'}
          </Button>
          {out && (
            <Button
              variant="dark"
              onClick={() => {
                onApply(out);
                onClose();
              }}
            >
              Use this
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What is this message for?" className="sm:col-span-2">
          <textarea
            className="input min-h-[80px]"
            placeholder="e.g. Announce our new acid-wash oversized drop, limited stock, free shipping this weekend"
            value={form.goal}
            onChange={(e) => setForm({ ...form, goal: e.target.value })}
          />
        </Field>
        <Field label="Offer / coupon (optional)">
          <input className="input" placeholder="e.g. DIWALI20 — 20% off" value={form.offer} onChange={(e) => setForm({ ...form, offer: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tone">
            <Select value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })} options={TONES} />
          </Field>
          <Field label="Language">
            <Select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} options={LANGS} />
          </Field>
        </div>
      </div>
      {out && (
        <div className="mt-5 rounded-xl border border-orange-100 bg-orange-50/40 p-4">
          {out.subject && <p className="mb-2 font-semibold text-gray-900">{out.subject}</p>}
          <p className="whitespace-pre-wrap text-sm text-gray-700">{out.body}</p>
        </div>
      )}
    </Modal>
  );
};

export default function CampaignEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/campaigns/${id}`), [id]);
  const { busy, run } = useAction();
  const [c, setC] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [aud, setAud] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [when, setWhen] = useState(toLocalInput());

  useEffect(() => {
    if (data) {
      setC(data.campaign);
      setDirty(false);
    }
  }, [data]);

  // live audience size
  const audKey = c ? JSON.stringify([c.channel, c.audience]) : '';
  useEffect(() => {
    if (!c) return;
    setAud(null);
    const t = setTimeout(() => {
      api
        .post('/app/campaigns/preview-audience', { channel: c.channel, audience: c.audience })
        .then(setAud)
        .catch(() => setAud({ count: 0, sample: [] }));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audKey]);

  useEffect(() => {
    if (!['sending', 'scheduled'].includes(data?.campaign?.status)) return;
    const t = setInterval(() => reload({ silent: true }), 10000);
    return () => clearInterval(t);
  }, [data, reload]);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if ((loading && !data) || !c) return <PageLoader />;

  const editable = ['draft', 'scheduled'].includes(c.status);
  const set = (patch) => {
    setC((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const setAudience = (patch) => set({ audience: { ...c.audience, ...patch } });
  const payload = () => ({
    name: c.name,
    channel: c.channel,
    audience: c.audience,
    subject: c.subject,
    body: c.body,
    whatsappCampaign: c.whatsappCampaign,
    whatsappParams: c.whatsappParams,
  });

  const save = async (silent) => {
    const r = await run('save', () => api.patch(`/app/campaigns/${id}`, payload()), silent ? undefined : 'Saved');
    if (r) {
      setDirty(false);
      if (!silent) reload({ silent: true });
    }
    return r;
  };
  const schedule = async (now) => {
    if (dirty && !(await save(true))) return;
    const r = await run('schedule', () => api.post(`/app/campaigns/${id}/schedule`, now ? { now: true } : { scheduledAt: new Date(when).toISOString() }), now ? 'Sending started — it goes out within a minute' : 'Campaign scheduled');
    if (r) {
      setScheduleOpen(false);
      reload({ silent: true });
    }
  };
  const cancel = () => run('cancel', () => api.post(`/app/campaigns/${id}/cancel`), 'Campaign stopped').then(() => reload({ silent: true }));
  const duplicate = () => run('dup', () => api.post(`/app/campaigns/${id}/duplicate`), 'Duplicated').then((r) => r && navigate(`/campaigns/${r.campaign._id}`));
  const remove = () => {
    if (!window.confirm('Delete this campaign?')) return;
    run('del', () => api.del(`/app/campaigns/${id}`), 'Deleted').then((r) => r && navigate('/campaigns'));
  };

  const s = c.stats || {};
  const progress = s.targeted ? Math.round(((s.sent + s.simulated + s.failed + s.skipped) / s.targeted) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <Link to="/campaigns" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-gray-800">
        <ArrowLeft className="h-4 w-4" /> All campaigns
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          className="flex-1 rounded-xl border border-transparent bg-transparent px-2 py-1 text-2xl font-bold text-gray-900 hover:border-gray-200 focus:border-orange-300 focus:bg-white focus:outline-none disabled:hover:border-transparent"
          value={c.name}
          disabled={!editable}
          onChange={(e) => set({ name: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={c.status} />
          {editable && (
            <Button variant="secondary" icon={Save} loading={busy === 'save'} disabled={!dirty} onClick={() => save(false)}>
              Save
            </Button>
          )}
          {c.status === 'draft' && (
            <>
              <Button variant="secondary" icon={CalendarClock} onClick={() => setScheduleOpen(true)}>
                Schedule
              </Button>
              <Button icon={Send} loading={busy === 'schedule'} onClick={() => window.confirm(`Send to ${aud?.count ?? '…'} recipients now?`) && schedule(true)}>
                Send now
              </Button>
            </>
          )}
          {(c.status === 'scheduled' || c.status === 'sending') && (
            <Button variant="danger" icon={XCircle} loading={busy === 'cancel'} onClick={cancel}>
              {c.status === 'scheduled' ? 'Unschedule' : 'Stop sending'}
            </Button>
          )}
          <Button variant="ghost" icon={Copy} loading={busy === 'dup'} onClick={duplicate} title="Duplicate" />
          {c.status !== 'sending' && <Button variant="ghost" icon={Trash2} onClick={remove} title="Delete" />}
        </div>
      </div>

      {c.status !== 'draft' && (
        <Card className="mb-6 p-5">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            {c.status === 'scheduled' && (
              <p>
                Goes out <b>{dateTime(c.scheduledAt)}</b>
              </p>
            )}
            {s.targeted > 0 && (
              <>
                <p>
                  <b className="text-lg">{num(s.targeted)}</b> <span className="text-gray-500">targeted</span>
                </p>
                <p>
                  <b className="text-lg text-emerald-600">{num(s.sent)}</b> <span className="text-gray-500">sent</span>
                </p>
                {s.simulated > 0 && (
                  <p>
                    <b className="text-lg text-violet-600">{num(s.simulated)}</b> <span className="text-gray-500">simulated</span>
                  </p>
                )}
                <p>
                  <b className="text-lg text-gray-500">{num(s.skipped)}</b> <span className="text-gray-500">skipped (opt-out / limit)</span>
                </p>
                {s.failed > 0 && (
                  <p>
                    <b className="text-lg text-red-600">{num(s.failed)}</b> <span className="text-gray-500">failed</span>
                  </p>
                )}
              </>
            )}
            {c.completedAt && <p className="text-gray-500">Finished {dateTime(c.completedAt)}</p>}
          </div>
          {c.status === 'sending' && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
              <div className="h-full bg-orange-500 transition-all" style={{ width: `${progress}%` }} />
            </div>
          )}
          {c.error && <p className="mt-3 text-sm text-amber-700">{c.error}</p>}
          {c.status === 'sending' && <p className="mt-2 text-xs text-gray-400">Sends ~40 messages a minute. Pauses automatically during quiet hours and resumes after.</p>}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card className="p-5">
            <p className="mb-4 font-bold text-gray-900">1. Who gets it</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Channel">
                <Select
                  disabled={!editable}
                  value={c.channel}
                  onChange={(e) => set({ channel: e.target.value })}
                  options={[
                    { value: 'email', label: 'Email' },
                    { value: 'whatsapp', label: 'WhatsApp (AiSensy template)' },
                  ]}
                />
              </Field>
              <Field label="Audience">
                <Select disabled={!editable} value={c.audience?.type} onChange={(e) => setAudience({ type: e.target.value })} options={AUDIENCES} />
              </Field>
              {c.audience?.type === 'inactive' && (
                <Field label="No order in the last (days)">
                  <input className="input" type="number" min={7} disabled={!editable} value={c.audience.inactiveDays} onChange={(e) => setAudience({ inactiveDays: Number(e.target.value) })} />
                </Field>
              )}
              {c.audience?.type === 'test' && (
                <Field label="Test recipients" help="One per line: email or phone, optionally followed by , Name" className="sm:col-span-2">
                  <textarea
                    className="input min-h-[90px] font-mono text-xs"
                    disabled={!editable}
                    placeholder={'you@example.com, Your Name\n9876543210'}
                    value={c.audience.testRecipients}
                    onChange={(e) => setAudience({ testRecipients: e.target.value })}
                  />
                </Field>
              )}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm">
              <Users className="h-4 w-4 text-gray-400" />
              {aud ? (
                <span>
                  <b>{num(aud.count)}</b> recipients with a valid {c.channel === 'email' ? 'email' : 'phone number'}
                  {aud.sample?.length > 0 && <span className="text-gray-400"> · e.g. {aud.sample.slice(0, 3).map((x) => x.name || x.to).join(', ')}</span>}
                </span>
              ) : (
                <span className="text-gray-400">Counting…</span>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-bold text-gray-900">2. Message</p>
              {editable && (
                <Button size="sm" variant="secondary" icon={Sparkles} onClick={() => setAiOpen(true)}>
                  Write with AI
                </Button>
              )}
            </div>
            {c.channel === 'email' ? (
              <div className="space-y-4">
                <Field label="Subject">
                  <input className="input" disabled={!editable} value={c.subject || ''} onChange={(e) => set({ subject: e.target.value })} placeholder="Hi {{name}}, the new drop is here 🔥" />
                </Field>
                <Field label="Message" help="Plain text. Blank line = new paragraph. {{name}} = customer's first name. A Shop now button and unsubscribe link are added automatically.">
                  <textarea className="input min-h-[200px]" disabled={!editable} value={c.body || ''} onChange={(e) => set({ body: e.target.value })} />
                </Field>
              </div>
            ) : (
              <div className="space-y-4">
                <Field label="AiSensy campaign name" help="Create an API campaign in AiSensy with an approved WhatsApp template. Template {{1}} is always the customer's name.">
                  <input className="input" disabled={!editable} value={c.whatsappCampaign || ''} onChange={(e) => set({ whatsappCampaign: e.target.value })} placeholder="e.g. diwali_offer_2026" />
                </Field>
                <div>
                  <span className="label">Extra template variables</span>
                  <div className="space-y-2">
                    {(c.whatsappParams || []).map((p, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="w-12 shrink-0 text-xs font-semibold text-gray-400">{`{{${i + 2}}}`}</span>
                        <input
                          className="input"
                          disabled={!editable}
                          value={p}
                          onChange={(e) => set({ whatsappParams: c.whatsappParams.map((x, j) => (j === i ? e.target.value : x)) })}
                        />
                        {editable && (
                          <button className="rounded-lg p-2 text-gray-400 hover:bg-gray-100" onClick={() => set({ whatsappParams: c.whatsappParams.filter((_, j) => j !== i) })}>
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    {editable && (
                      <Button size="sm" variant="ghost" icon={Plus} onClick={() => set({ whatsappParams: [...(c.whatsappParams || []), ''] })}>
                        Add variable
                      </Button>
                    )}
                  </div>
                </div>
                <Field label="Message text (for your reference & activity log)">
                  <textarea className="input min-h-[120px]" disabled={!editable} value={c.body || ''} onChange={(e) => set({ body: e.target.value })} />
                </Field>
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="sticky top-4 p-5">
            <p className="mb-3 font-bold text-gray-900">Preview</p>
            {c.channel === 'email' ? (
              <div className="overflow-hidden rounded-xl border border-gray-100">
                <div className="bg-gray-950 px-4 py-3 text-sm font-bold text-white">
                  Ink Dapper<span className="text-orange-500">.</span>
                </div>
                <div className="space-y-3 p-4 text-sm">
                  <p className="font-semibold text-gray-900">{(c.subject || 'Subject').replace(/\{\{\s*name\s*\}\}/g, 'Karthik')}</p>
                  <p className="whitespace-pre-wrap text-gray-600">{(c.body || 'Your message…').replace(/\{\{\s*name\s*\}\}/g, 'Karthik')}</p>
                  <span className="inline-block rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-white">Shop now</span>
                  <p className="border-t border-gray-100 pt-3 text-[11px] text-gray-400">Don't want these emails? Unsubscribe</p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#e5ddd5] p-4">
                <div className="max-w-[90%] rounded-xl rounded-tl-none bg-white p-3 text-sm shadow-sm">
                  <p className="whitespace-pre-wrap text-gray-800">{(c.body || 'Your approved template text appears here').replace(/\{\{\s*name\s*\}\}/g, 'Karthik')}</p>
                  <p className="mt-1 text-right text-[10px] text-gray-400">12:30</p>
                </div>
              </div>
            )}
            <ul className="mt-4 space-y-1.5 text-xs text-gray-500">
              <li>• Customers who unsubscribed are skipped automatically</li>
              <li>• Max messages per customer per day is respected (Integrations)</li>
              <li>• Sending pauses during quiet hours (IST)</li>
            </ul>
          </Card>
        </div>
      </div>

      <AiWriter
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        channel={c.channel}
        onApply={(out) => {
          set(c.channel === 'email' ? { subject: out.subject || c.subject, body: out.body } : { body: out.body });
          toast('AI copy added — review and save', 'info');
        }}
      />

      <Modal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title="Schedule campaign"
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleOpen(false)}>
              Cancel
            </Button>
            <Button icon={CalendarClock} loading={busy === 'schedule'} onClick={() => schedule(false)}>
              Schedule
            </Button>
          </>
        }
      >
        <Field label="Send at" help="Your local time. Good times for Indian shoppers: 12–2 PM and 7–9 PM (quiet hours start at 9 PM by default).">
          <input className={cx('input')} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
      </Modal>
    </div>
  );
}

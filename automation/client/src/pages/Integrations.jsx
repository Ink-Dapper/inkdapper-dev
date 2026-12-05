import React, { useEffect, useMemo, useState } from 'react';
import {
  Plug, FlaskConical, MessageCircle, Mail, Send, Instagram, Bot, Workflow, Store, ShieldOff, RefreshCw, Copy, Download, CheckCircle2, XCircle, Trash2, Rocket, Headphones, Mic,
} from 'lucide-react';
import { api, timeAgo } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Button, Field, Toggle, Badge, Modal, Select, useAsync, useAction, useToast, cx } from '../components/ui';
import { useAppState } from '../state';
import { n8nSampleWorkflow } from '../n8nSample';

const EMPTY = {};

const Section = ({ icon: Icon, title, subtitle, connected, children, tone = 'bg-gray-100 text-gray-600' }) => (
  <Card className="p-5">
    <div className="mb-4 flex items-start gap-3">
      <div className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tone)}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <p className="font-bold text-gray-900">{title}</p>
          {connected !== undefined && <Badge tone={connected ? 'green' : 'gray'}>{connected ? 'Connected' : 'Not connected'}</Badge>}
        </div>
        {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </Card>
);

const SecretInput = ({ isSet, value, onChange, placeholder }) => (
  <div className="flex gap-2">
    <input
      className="input font-mono"
      type="password"
      autoComplete="off"
      placeholder={isSet ? '•••••••• saved — type to replace' : placeholder}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
    />
    {isSet && (
      <Button type="button" variant="ghost" icon={Trash2} title="Remove saved key" onClick={() => onChange(null)} />
    )}
  </div>
);

/** One integration form with its own Save + Test. */
const useSectionForm = (section, settings, secretsSet, onSaved) => {
  const [form, setForm] = useState({});
  const [dirty, setDirty] = useState(false);
  const { busy, run } = useAction();
  useEffect(() => {
    const s = { ...settings[section] };
    for (const k of Object.keys(s)) if (secretsSet[`${section}.${k}`] !== undefined) s[k] = '';
    setForm(s);
    setDirty(false);
  }, [section, settings, secretsSet]);
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };
  const save = (extra = {}) =>
    run(`save-${section}`, () => api.patch('/app/settings', { [section]: { ...form, ...extra } }), 'Saved').then((r) => {
      if (r) onSaved(r);
      return r;
    });
  const isSet = (k) => Boolean(secretsSet[`${section}.${k}`]);
  return { form, set, dirty, save, busy, run, isSet };
};

const TestRow = ({ channel, needsTarget, targetPlaceholder, needsCampaign, run, busy }) => {
  const [target, setTarget] = useState('');
  const [campaign, setCampaign] = useState('');
  const [result, setResult] = useState(null);
  const test = async () => {
    setResult(null);
    try {
      const r = await api.post(`/app/settings/test/${channel}`, { target, campaignName: campaign });
      setResult({ ok: true, message: r.message });
    } catch (err) {
      setResult({ ok: false, message: err.message });
    }
  };
  return (
    <div className="mt-4 rounded-xl bg-gray-50 p-3">
      <div className="flex flex-wrap items-end gap-2">
        {needsTarget && <input className="input flex-1 !bg-white" placeholder={targetPlaceholder} value={target} onChange={(e) => setTarget(e.target.value)} />}
        {needsCampaign && <input className="input flex-1 !bg-white" placeholder="AiSensy campaign name" value={campaign} onChange={(e) => setCampaign(e.target.value)} />}
        <Button variant="secondary" loading={busy === `test-${channel}`} onClick={() => run(`test-${channel}`, test)}>
          Send test
        </Button>
      </div>
      {result && (
        <p className={cx('mt-2 flex items-start gap-1.5 text-xs', result.ok ? 'text-emerald-700' : 'text-red-600')}>
          {result.ok ? <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> : <XCircle className="mt-px h-3.5 w-3.5 shrink-0" />}
          {result.message}
        </p>
      )}
      <p className="mt-1.5 text-[11px] text-gray-400">Tests always send for real (even in test mode). Save first.</p>
    </div>
  );
};

const SaveBar = ({ f, section, extraLeft }) => (
  <div className="mt-4 flex items-center justify-between">
    <div className="flex items-center gap-2 text-sm">{extraLeft}</div>
    <Button loading={f.busy === `save-${section}`} disabled={!f.dirty} onClick={() => f.save()}>
      Save
    </Button>
  </div>
);

const EnabledToggle = ({ f }) => (
  <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
    <Toggle checked={Boolean(f.form.enabled)} onChange={(v) => f.set('enabled', v)} /> Enabled
  </label>
);

const REPLY_MODES = [
  { value: 'auto', label: 'AI replies automatically' },
  { value: 'draft', label: 'AI drafts, I approve' },
  { value: 'off', label: 'Off — only log & alert me' },
];

const BOT_STATE = {
  running: ['green', 'Assistant online'],
  starting: ['blue', 'Starting…'],
  retrying: ['amber', 'Reconnecting…'],
  conflict: ['amber', 'Paused — webhook set elsewhere'],
  error: ['red', 'Error'],
  off: ['gray', 'Assistant off'],
  'not configured': ['gray', 'Add the bot token'],
  stopped: ['gray', 'Stopped'],
};

/** WhatsApp Cloud API number (customer support) — saved separately from the AiSensy form. */
const CloudApiForm = ({ settings, secrets, onSaved, run, busy }) => {
  const [phoneId, setPhoneId] = useState('');
  const [token, setToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  useEffect(() => {
    setPhoneId(settings.whatsapp?.cloudPhoneNumberId || '');
    setToken('');
    setAppSecret('');
  }, [settings]);
  const save = () =>
    run('save-cloud', () => api.patch('/app/settings', { whatsapp: { cloudPhoneNumberId: phoneId, cloudToken: token, appSecret } }), 'Saved').then((r) => r && onSaved());
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Phone number ID">
          <input className="input font-mono" value={phoneId} onChange={(e) => setPhoneId(e.target.value)} placeholder="1234567890…" />
        </Field>
        <Field label="Permanent access token">
          <SecretInput isSet={secrets['whatsapp.cloudToken']} value={token} onChange={setToken} placeholder="EAAG…" />
        </Field>
        <Field label="App secret (optional)" help="Verifies that webhooks really come from Meta">
          <SecretInput isSet={secrets['whatsapp.appSecret']} value={appSecret} onChange={setAppSecret} placeholder="from Meta app → Basic" />
        </Field>
      </div>
      <div className="flex justify-end">
        <Button size="sm" loading={busy === 'save-cloud'} onClick={save}>
          Save WhatsApp Cloud API
        </Button>
      </div>
    </div>
  );
};

export default function Integrations() {
  const { data, error, loading, reload } = useAsync(() => api.get('/app/settings'), []);
  const status = useAsync(() => api.get('/app/status'), []);
  const optouts = useAsync(() => api.get('/app/optouts'), []);
  const asst = useAsync(() => api.get('/app/assistant/status'), []);
  const { setDryRun } = useAppState();
  const toast = useToast();
  const [goLive, setGoLive] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [optId, setOptId] = useState('');

  useEffect(() => {
    if (data) {
      setApiKey(data.apiKey);
      setDryRun(Boolean(data.settings.general.dryRun));
    }
  }, [data, setDryRun]);

  const onSaved = () => reload({ silent: true });
  // stable references — the section forms re-sync whenever these change
  const settings = useMemo(() => data?.settings || EMPTY, [data]);
  const secrets = useMemo(() => data?.secretsSet || EMPTY, [data]);
  const general = useSectionForm('general', settings, secrets, onSaved);
  const wa = useSectionForm('whatsapp', settings, secrets, onSaved);
  const email = useSectionForm('email', settings, secrets, onSaved);
  const tg = useSectionForm('telegram', settings, secrets, onSaved);
  const ig = useSectionForm('instagram', settings, secrets, onSaved);
  const ai = useSectionForm('openai', settings, secrets, onSaved);
  const n8n = useSectionForm('n8n', settings, secrets, onSaved);
  const sup = useSectionForm('support', settings, secrets, onSaved);

  // /integrations#support (links from the Support Inbox)
  useEffect(() => {
    if (data && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [data]);
  const { busy, run } = useAction();

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;

  const dry = settings.general.dryRun;
  const setDry = async (value) => {
    const r = await run('dry', () => api.patch('/app/settings', { general: { dryRun: value } }), value ? 'Test mode on — messages are simulated' : '🚀 Live! Messages are now really sent');
    if (r) {
      setDryRun(value);
      setGoLive(false);
      reload({ silent: true });
    }
  };
  const st = status.data;
  const ep = data.endpoints;

  const downloadSample = () => {
    const blob = new Blob([JSON.stringify(n8nSampleWorkflow(ep), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'inkdapper-autopilot-n8n-workflow.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Copied'));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader icon={Plug} title="Integrations & settings" subtitle="Connect your channels once. Keys are encrypted before they are saved and are never shown again." />

      {/* ── Test mode ─────────────────────────────────────────────────── */}
      <Card className={cx('flex flex-col gap-4 p-5 sm:flex-row sm:items-center', dry ? 'border-violet-200 bg-violet-50/50' : 'border-emerald-200 bg-emerald-50/50')}>
        <div className={cx('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', dry ? 'bg-violet-100 text-violet-600' : 'bg-emerald-100 text-emerald-600')}>
          {dry ? <FlaskConical className="h-5 w-5" /> : <Rocket className="h-5 w-5" />}
        </div>
        <div className="flex-1">
          <p className="font-bold text-gray-900">{dry ? 'Test mode is ON' : 'Live mode — messages are really sent'}</p>
          <p className="text-sm text-gray-600">
            {dry
              ? 'Automations run normally but customer WhatsApp/email messages are only logged as “simulated”. Owner Telegram alerts still arrive. Check Activity Log, then go live.'
              : 'Customers receive real WhatsApp and email messages. Switch back to test mode any time.'}
          </p>
        </div>
        {dry ? (
          <Button icon={Rocket} onClick={() => setGoLive(true)}>
            Go live
          </Button>
        ) : (
          <Button variant="secondary" icon={FlaskConical} loading={busy === 'dry'} onClick={() => setDry(true)}>
            Back to test mode
          </Button>
        )}
      </Card>

      {/* ── Store connection ──────────────────────────────────────────── */}
      <Section icon={Store} title="Ink Dapper store connection" tone="bg-orange-50 text-orange-600" subtitle="Autopilot reads your store database (read-only) and receives live events from the backend.">
        {st ? (
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ['Database', st.db === 'connected', st.db],
              ['Store API', st.storeApi === 'ok', st.storeApi],
              ['Last store event', Boolean(st.lastStoreEvent), st.lastStoreEvent ? timeAgo(st.lastStoreEvent) : 'none yet'],
              ['Events (24h)', st.events24h > 0, String(st.events24h)],
            ].map(([l, ok, v]) => (
              <div key={l} className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{l}</p>
                <p className={cx('mt-0.5 flex items-center gap-1.5 text-sm font-semibold', ok ? 'text-emerald-700' : 'text-gray-500')}>
                  {ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4 text-gray-300" />} {v}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <PageLoader />
        )}
        <div className="mt-4 rounded-xl border border-dashed border-gray-200 p-4 text-sm text-gray-600">
          <p>
            <b className="text-gray-800">No setup needed when Autopilot runs on the same server as the backend</b> — the backend sends events to
            <code className="mx-1 rounded bg-gray-100 px-1 text-xs">http://127.0.0.1:4100</code>
            and both sides derive the signing key from <code className="rounded bg-gray-100 px-1 text-xs">JWT_SECRET</code>. Just restart the backend after deploying.
          </p>
          <p className="mt-2 text-xs text-gray-400">
            Different server? Set <code>AUTOPILOT_URL={ep.publicUrl}</code> and the same <code>AUTOPILOT_EVENT_SECRET</code> in both backend/.env and automation/server/.env.
          </p>
        </div>
        <div className="mt-3 flex justify-end">
          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => status.reload()}>
            Refresh status
          </Button>
        </div>
      </Section>

      {/* ── General / safety ──────────────────────────────────────────── */}
      <Section icon={ShieldOff} title="Brand & safety rules" subtitle="Applied to every marketing message (reminders, alerts, win-back, campaigns). Order updates are not limited.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Brand name">
            <input className="input" value={general.form.brandName || ''} onChange={(e) => general.set('brandName', e.target.value)} />
          </Field>
          <Field label="Instagram handle">
            <input className="input" value={general.form.instagramHandle || ''} onChange={(e) => general.set('instagramHandle', e.target.value)} />
          </Field>
          <Field label="Quiet hours (IST)" help="No marketing between these hours">
            <div className="flex items-center gap-2">
              <input className="input" type="number" min={0} max={23} value={general.form.quietHoursStart ?? ''} onChange={(e) => general.set('quietHoursStart', e.target.value)} />
              <span className="text-gray-400">to</span>
              <input className="input" type="number" min={0} max={23} value={general.form.quietHoursEnd ?? ''} onChange={(e) => general.set('quietHoursEnd', e.target.value)} />
            </div>
          </Field>
          <Field label="Max marketing msgs / customer / day" help="0 = no limit">
            <input className="input" type="number" min={0} value={general.form.maxMarketingPerDay ?? ''} onChange={(e) => general.set('maxMarketingPerDay', e.target.value)} />
          </Field>
        </div>
        <SaveBar f={general} section="general" />
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* ── WhatsApp ──────────────────────────────────────────────── */}
        <Section
          icon={MessageCircle}
          tone="bg-emerald-50 text-emerald-600"
          title="WhatsApp · AiSensy"
          connected={settings.whatsapp.enabled && secrets['whatsapp.apiKey']}
          subtitle="Uses your existing AiSensy account. Each automation needs an approved template + API campaign name."
        >
          <div className="space-y-3">
            <Field label="AiSensy API key">
              <SecretInput isSet={wa.isSet('apiKey')} value={wa.form.apiKey} onChange={(v) => wa.set('apiKey', v)} placeholder="Paste from AiSensy → Manage → API key" />
            </Field>
            <Field label="Default country code">
              <input className="input" value={wa.form.countryCode || ''} onChange={(e) => wa.set('countryCode', e.target.value)} />
            </Field>
          </div>
          <SaveBar f={wa} section="whatsapp" extraLeft={<EnabledToggle f={wa} />} />
          <TestRow channel="whatsapp" needsTarget targetPlaceholder="Your WhatsApp number" needsCampaign run={run} busy={busy} />
        </Section>

        {/* ── Email ─────────────────────────────────────────────────── */}
        <Section
          icon={Mail}
          tone="bg-sky-50 text-sky-600"
          title="Email · SMTP"
          connected={settings.email.enabled && secrets['email.pass']}
          subtitle="Gmail (app password), Brevo, Zoho, Resend SMTP… Gmail allows ~500 emails/day — use Brevo for bigger campaigns."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="SMTP host" className="sm:col-span-2">
              <input className="input" placeholder="smtp.gmail.com" value={email.form.host || ''} onChange={(e) => email.set('host', e.target.value)} />
            </Field>
            <Field label="Port">
              <input className="input" type="number" value={email.form.port ?? ''} onChange={(e) => email.set('port', e.target.value)} />
            </Field>
            <Field label="Username" className="sm:col-span-3">
              <input className="input" value={email.form.user || ''} onChange={(e) => email.set('user', e.target.value)} />
            </Field>
            <Field label="Password / app password" className="sm:col-span-3">
              <SecretInput isSet={email.isSet('pass')} value={email.form.pass} onChange={(v) => email.set('pass', v)} placeholder="SMTP password" />
            </Field>
            <Field label="From name">
              <input className="input" value={email.form.fromName || ''} onChange={(e) => email.set('fromName', e.target.value)} />
            </Field>
            <Field label="From email (optional)" className="sm:col-span-2">
              <input className="input" placeholder="defaults to username" value={email.form.fromEmail || ''} onChange={(e) => email.set('fromEmail', e.target.value)} />
            </Field>
          </div>
          <SaveBar f={email} section="email" extraLeft={<EnabledToggle f={email} />} />
          <TestRow channel="email" needsTarget targetPlaceholder="Send test email to…" run={run} busy={busy} />
        </Section>

        {/* ── Telegram ──────────────────────────────────────────────── */}
        <Section
          icon={Send}
          tone="bg-blue-50 text-blue-600"
          title="Telegram · owner alerts & AI assistant"
          connected={settings.telegram.enabled && secrets['telegram.botToken']}
          subtitle="Alerts with one-tap buttons (approve posts, send replies) and a two-way assistant: ask about sales or orders by text or voice note, in Tamil, Tanglish or English."
        >
          <ol className="mb-3 list-decimal space-y-0.5 pl-5 text-xs text-gray-500">
            <li>
              Open Telegram → search <b>@BotFather</b> → /newbot → copy the token → paste below → Save
            </li>
            <li>
              Open your new bot and send{' '}
              {asst.data?.telegram?.connectCode ? (
                <button type="button" className="rounded bg-gray-900 px-1.5 py-0.5 font-mono text-white" onClick={() => copy(`/connect ${asst.data.telegram.connectCode}`)} title="Copy">
                  /connect {asst.data.telegram.connectCode}
                </button>
              ) : (
                <b>/connect &lt;code shown after saving the token&gt;</b>
              )}{' '}
              — your chat id fills in automatically
            </li>
          </ol>
          {asst.data?.telegram && secrets['telegram.botToken'] && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 px-3 py-2 text-xs">
              <Badge tone={(BOT_STATE[asst.data.telegram.state] || BOT_STATE.stopped)[0]}>{(BOT_STATE[asst.data.telegram.state] || BOT_STATE.stopped)[1]}</Badge>
              {asst.data.telegram.username && <span className="font-mono text-gray-600">@{asst.data.telegram.username}</span>}
              <span className="text-gray-500">{asst.data.telegram.chatLinked ? 'chat linked ✓' : 'chat not linked yet — send the /connect code'}</span>
              {asst.data.telegram.detail && <span className="w-full text-gray-400">{asst.data.telegram.detail}</span>}
              <button type="button" className="ml-auto text-gray-400 hover:text-gray-700" onClick={() => asst.reload({ silent: true })} title="Refresh">
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <div className="space-y-3">
            <Field label="Bot token">
              <SecretInput isSet={tg.isSet('botToken')} value={tg.form.botToken} onChange={(v) => tg.set('botToken', v)} placeholder="123456:ABC-…" />
            </Field>
            <Field label="Chat id" help="Filled automatically by /connect">
              <input className="input" value={tg.form.chatId || ''} onChange={(e) => tg.set('chatId', e.target.value)} />
            </Field>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <Toggle checked={tg.form.assistant !== false} onChange={(v) => tg.set('assistant', v)} />
              <span>
                <b>Two-way AI assistant</b>
                <span className="block text-xs text-gray-500">
                  <Mic className="mr-0.5 inline h-3 w-3" /> Voice notes, photos and questions. Commands: /today /pending /posts /tickets /report /trends
                </span>
              </span>
            </label>
          </div>
          <SaveBar f={tg} section="telegram" extraLeft={<EnabledToggle f={tg} />} />
          <TestRow channel="telegram" run={run} busy={busy} />
        </Section>

        {/* ── Instagram ─────────────────────────────────────────────── */}
        <Section
          icon={Instagram}
          tone="bg-pink-50 text-pink-600"
          title="Instagram · Graph API"
          connected={settings.instagram.enabled && secrets['instagram.accessToken']}
          subtitle="Needs an Instagram Business/Creator account linked to a Facebook Page and a Meta app with instagram_content_publish."
        >
          <div className="space-y-3">
            <Field label="Long-lived access token">
              <SecretInput isSet={ig.isSet('accessToken')} value={ig.form.accessToken} onChange={(v) => ig.set('accessToken', v)} placeholder="EAAG…" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Instagram user id">
                <input className="input" placeholder="1784…" value={ig.form.igUserId || ''} onChange={(e) => ig.set('igUserId', e.target.value)} />
              </Field>
              <Field label="Graph API version">
                <input className="input" value={ig.form.graphVersion || ''} onChange={(e) => ig.set('graphVersion', e.target.value)} />
              </Field>
            </div>
          </div>
          <SaveBar f={ig} section="instagram" extraLeft={<EnabledToggle f={ig} />} />
          <TestRow channel="instagram" run={run} busy={busy} />
        </Section>

        {/* ── OpenAI ────────────────────────────────────────────────── */}
        <Section icon={Bot} tone="bg-violet-50 text-violet-600" title="OpenAI" connected={secrets['openai.apiKey']} subtitle="Powers the support agent, Telegram assistant (incl. voice notes), Trend Radar web research, captions, campaign copy, quotes and insights.">
          <div className="space-y-3">
            <Field label="API key">
              <SecretInput isSet={ai.isSet('apiKey')} value={ai.form.apiKey} onChange={(v) => ai.set('apiKey', v)} placeholder="sk-…" />
            </Field>
            <Field label="Model" help="gpt-4o-mini is fast and cheap (~₹0.05 per caption).">
              <input className="input" value={ai.form.model || ''} onChange={(e) => ai.set('model', e.target.value)} />
            </Field>
          </div>
          <SaveBar f={ai} section="openai" />
          <TestRow channel="openai" run={run} busy={busy} />
        </Section>

        {/* ── n8n ───────────────────────────────────────────────────── */}
        <Section
          icon={Workflow}
          tone="bg-rose-50 text-rose-600"
          title="n8n bridge"
          connected={settings.n8n.enabled && Boolean(settings.n8n.webhookUrl)}
          subtitle="Build your own extra workflows in n8n: every store event is forwarded to your n8n webhook, and n8n can send messages back through Autopilot."
        >
          <div className="space-y-3">
            <Field label="n8n webhook URL (receives every event)">
              <input className="input" placeholder="https://n8n.yourdomain.com/webhook/inkdapper" value={n8n.form.webhookUrl || ''} onChange={(e) => n8n.set('webhookUrl', e.target.value)} />
            </Field>
            <Field label="Signing secret (optional)" help="If set, events carry x-autopilot-signature = HMAC-SHA256(secret, timestamp + '.' + body)">
              <SecretInput isSet={n8n.isSet('secret')} value={n8n.form.secret} onChange={(v) => n8n.set('secret', v)} placeholder="any random string" />
            </Field>
          </div>
          <SaveBar f={n8n} section="n8n" extraLeft={<EnabledToggle f={n8n} />} />
          <TestRow channel="n8n" run={run} busy={busy} />

          <div className="mt-4 space-y-2 border-t border-gray-100 pt-4">
            <span className="label">Autopilot API for n8n (header x-api-key)</span>
            <div className="flex gap-2">
              <input className="input font-mono text-xs" readOnly value={apiKey} />
              <Button variant="secondary" icon={Copy} onClick={() => copy(apiKey)} />
              <Button
                variant="secondary"
                icon={RefreshCw}
                loading={busy === 'rotate'}
                title="Rotate key"
                onClick={() =>
                  window.confirm('Rotate the API key? Existing n8n workflows will stop working until updated.') &&
                  run('rotate', () => api.post('/app/settings/rotate-api-key'), 'New API key generated').then((r) => r && setApiKey(r.apiKey))
                }
              />
            </div>
            <ul className="space-y-1 font-mono text-[11px] text-gray-500">
              <li>POST {ep.v1}/messages — send WhatsApp/email/Telegram</li>
              <li>POST {ep.v1}/events — trigger Autopilot automations</li>
              <li>POST {ep.v1}/leads — add a lead (e.g. from Instagram DMs)</li>
              <li>GET&nbsp; {ep.v1}/audience?type=buyers — export a segment</li>
              <li>GET&nbsp; {ep.v1}/stats?days=7 — sales + Autopilot stats</li>
              <li>POST {ep.v1}/inbox — customer message from any channel → AI reply</li>
              <li>POST {ep.v1}/agent — ask the store assistant (live data)</li>
              <li>GET&nbsp; {ep.v1}/tickets · {ep.v1}/insights — support chats, trend reports</li>
            </ul>
            <p className="text-[11px] text-gray-400">
              Autopilot also forwards its own events to the webhook: <code>support.message</code> and <code>trends.report_ready</code> — connect them to Slack, Notion,
              Discord or Google Sheets nodes.
            </p>
            <Button size="sm" variant="secondary" icon={Download} onClick={downloadSample}>
              Download sample n8n workflow
            </Button>
          </div>
        </Section>
      </div>

      {/* ── AI customer support ─────────────────────────────────────── */}
      <div id="support" className="scroll-mt-24">
        <Section
          icon={Headphones}
          tone="bg-emerald-50 text-emerald-600"
          title="AI customer support"
          connected={settings.support?.enabled !== false && (Boolean(asst.data?.whatsapp?.cloudConnected) || Boolean(settings.support?.emailInbox))}
          subtitle="Customer messages become conversations in the Support Inbox. The AI answers order-status, stock, size and price questions from live store data and hands complaints, refunds and payment issues to you on Telegram."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700 sm:col-span-2 lg:col-span-4">
              <Toggle checked={sup.form.enabled !== false} onChange={(v) => sup.set('enabled', v)} /> AI support agent enabled
            </label>
            <Field label="WhatsApp messages">
              <Select value={sup.form.whatsappReplies || 'auto'} onChange={(e) => sup.set('whatsappReplies', e.target.value)} options={REPLY_MODES} />
            </Field>
            <Field label="Emails">
              <Select value={sup.form.emailReplies || 'draft'} onChange={(e) => sup.set('emailReplies', e.target.value)} options={REPLY_MODES} />
            </Field>
            <Field label="Max AI replies / customer / hour" help="Stops reply loops and abuse">
              <input className="input" type="number" min={1} value={sup.form.maxAiRepliesPerHour ?? ''} onChange={(e) => sup.set('maxAiRepliesPerHour', e.target.value)} />
            </Field>
            <div />
            <Field label="Extra knowledge for the AI (FAQ, policies, offers)" className="sm:col-span-2 lg:col-span-4" help="Shipping, returns, sizes, payment and contact details are already included.">
              <textarea
                className="input min-h-[90px]"
                placeholder={'e.g. Diwali sale: 20% off all acid-wash tees till 2 Nov.\nWe do not ship outside India.'}
                value={sup.form.knowledge || ''}
                onChange={(e) => sup.set('knowledge', e.target.value)}
              />
            </Field>
          </div>

          <div className="mt-5 rounded-xl border border-gray-100 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Mail className="h-4 w-4 text-sky-600" />
              <p className="font-semibold text-gray-800">Email inbox</p>
              <label className="ml-auto flex items-center gap-2 text-sm text-gray-700">
                <Toggle checked={Boolean(sup.form.emailInbox)} onChange={(v) => sup.set('emailInbox', v)} /> Read new emails
              </label>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Reads new customer emails of <b>{settings.email.user || 'your email address (set it in Email · SMTP)'}</b> every 2 minutes with the same app password. Old mail is
              never touched, read/unread status is not changed, and newsletters / no-reply senders are ignored.
              {sup.form.emailInbox && asst.data?.email?.lastRunAt && (
                <span className={cx('mt-1 block', asst.data.email.lastError ? 'text-red-600' : 'text-gray-400')}>
                  Last check {timeAgo(asst.data.email.lastRunAt)}: {asst.data.email.lastError || asst.data.email.lastNote}
                </span>
              )}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="IMAP server" help={`Default: ${asst.data?.email?.imapHost || 'imap.gmail.com'}`}>
                <input className="input" placeholder={asst.data?.email?.imapHost || 'imap.gmail.com'} value={sup.form.imapHost || ''} onChange={(e) => sup.set('imapHost', e.target.value)} />
              </Field>
              <Field label="IMAP port">
                <input className="input" type="number" value={sup.form.imapPort ?? 993} onChange={(e) => sup.set('imapPort', e.target.value)} />
              </Field>
              <div className="flex items-end">
                <Button variant="secondary" loading={busy === 'test-inbox'} onClick={() => run('test-inbox', () => api.post('/app/settings/test-inbox'), (r) => r.message)}>
                  Test inbox
                </Button>
              </div>
            </div>
          </div>

          <SaveBar f={sup} section="support" />

          <div className="mt-5 rounded-xl border border-gray-100 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <MessageCircle className="h-4 w-4 text-emerald-600" />
              <p className="font-semibold text-gray-800">WhatsApp · customer chats (Meta Cloud API)</p>
              <Badge tone={asst.data?.whatsapp?.cloudConnected ? 'green' : 'gray'}>{asst.data?.whatsapp?.cloudConnected ? 'Connected' : 'Optional'}</Badge>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              AiSensy sends your template messages. To let the AI <b>receive and answer</b> customer WhatsApp messages, connect a number on the Meta WhatsApp Cloud API
              (developers.facebook.com → WhatsApp → API setup). One number can be on AiSensy <i>or</i> the Cloud API, not both — use a separate support number, or send
              AiSensy chats through n8n to <code>/api/v1/inbox</code>.
            </p>
            {asst.data?.whatsapp && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {[
                  ['Callback URL', asst.data.whatsapp.webhookUrl],
                  ['Verify token', asst.data.whatsapp.verifyToken],
                ].map(([l, v]) => (
                  <div key={l}>
                    <span className="label">{l}</span>
                    <div className="flex gap-2">
                      <input className="input font-mono text-xs" readOnly value={v} />
                      <Button variant="secondary" icon={Copy} onClick={() => copy(v)} />
                    </div>
                  </div>
                ))}
                {!asst.data.whatsapp.publicReady && (
                  <p className="text-[11px] text-amber-600 sm:col-span-2">Meta needs a public https URL — this works after deploying to autopilot.inkdapper.com.</p>
                )}
                <p className="text-[11px] text-gray-400 sm:col-span-2">
                  In Meta → WhatsApp → Configuration, paste both and subscribe to the <b>messages</b> field.
                </p>
              </div>
            )}
            <div className="mt-3">
              <CloudApiForm
                settings={settings}
                secrets={secrets}
                onSaved={() => {
                  onSaved();
                  asst.reload({ silent: true });
                }}
                run={run}
                busy={busy}
              />
            </div>
          </div>
        </Section>
      </div>

      {/* ── Opt-outs ─────────────────────────────────────────────────── */}
      <Section icon={ShieldOff} title="Opt-outs" subtitle="People who unsubscribed (via email link) or that you added. They never receive marketing again; order updates still go through.">
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run('opt', () => api.post('/app/optouts', { identifier: optId }), 'Added to opt-out list').then((r) => {
              if (r) {
                setOptId('');
                optouts.reload({ silent: true });
              }
            });
          }}
        >
          <input className="input" placeholder="Email or phone number" value={optId} onChange={(e) => setOptId(e.target.value)} />
          <Button type="submit" variant="secondary" loading={busy === 'opt'}>
            Add
          </Button>
        </form>
        {optouts.data?.items?.length ? (
          <ul className="max-h-60 divide-y divide-gray-50 overflow-y-auto scrollbar-thin">
            {optouts.data.items.map((o) => (
              <li key={o._id} className="flex items-center justify-between py-2 text-sm">
                <span className="font-mono text-xs text-gray-700">{o.identifier}</span>
                <span className="flex items-center gap-3 text-xs text-gray-400">
                  {o.reason} · {timeAgo(o.createdAt)}
                  <button className="rounded p-1 hover:bg-red-50 hover:text-red-600" onClick={() => run('rm', () => api.del(`/app/optouts/${o._id}`)).then(() => optouts.reload({ silent: true }))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-gray-400">Nobody has opted out.</p>
        )}
      </Section>

      <Modal
        open={goLive}
        onClose={() => setGoLive(false)}
        title="Go live?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setGoLive(false)}>
              Not yet
            </Button>
            <Button icon={Rocket} loading={busy === 'dry'} onClick={() => setDry(false)}>
              Yes, go live
            </Button>
          </>
        }
      >
        <p className="text-sm text-gray-600">From now on, running automations and campaigns send <b>real</b> WhatsApp and email messages to customers. Before you switch:</p>
        <ul className="mt-3 space-y-1.5 text-sm text-gray-600">
          <li>✅ Check the Activity Log — do the simulated messages look right?</li>
          <li>✅ WhatsApp templates are approved in AiSensy and campaign names are filled in each automation</li>
          <li>✅ Coupons used by automations (COMEBACK10, WELCOME10, MISSYOU15…) exist in Admin → Coupons</li>
          <li>✅ Messages already simulated are never re-sent, so there is no backlog blast</li>
        </ul>
      </Modal>
    </div>
  );
}

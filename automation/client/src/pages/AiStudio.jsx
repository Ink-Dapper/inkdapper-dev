import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Send, Copy, Lightbulb, Star, KeyRound } from 'lucide-react';
import { api, dateTime } from '../api';
import { Card, PageHeader, Button, Field, Select, Tabs, EmptyState, PageLoader, useAsync, useAction, useToast, cx } from '../components/ui';
import { ProductPicker } from './Instagram';

const LANGS = [
  { value: 'english', label: 'English' },
  { value: 'tanglish', label: 'Tanglish' },
  { value: 'tamil', label: 'Tamil' },
  { value: 'hinglish', label: 'Hinglish' },
];

const CopyBtn = ({ text }) => {
  const toast = useToast();
  return (
    <Button size="sm" variant="secondary" icon={Copy} onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'))}>
      Copy
    </Button>
  );
};

const Output = ({ text }) =>
  text ? (
    <div className="mt-4 rounded-xl border border-orange-100 bg-orange-50/40 p-4">
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800">{text}</p>
      <div className="mt-3 flex justify-end">
        <CopyBtn text={text} />
      </div>
    </div>
  ) : null;

// ── Growth advisor ──────────────────────────────────────────────────────────
const SUGGESTIONS = [
  'How can I increase sales this week?',
  "Show today's orders",
  'Which COD orders are not confirmed yet?',
  'Any urgent customer messages?',
  'Why did revenue change compared to last month?',
  'Which automation should I switch on first?',
  'Indha maasam sales increase panna enna pannalam?',
  'Give me 5 Instagram content ideas for my new drop',
];

const Advisor = () => {
  const [q, setQ] = useState('');
  const [chat, setChat] = useState([]);
  const { busy, run } = useAction();
  const endRef = useRef(null);
  const ask = (question) => {
    const text = (question || q).trim();
    if (!text) return;
    setQ('');
    setChat((c) => [...c, { role: 'user', text }]);
    const history = chat.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    run('ask', () => api.post('/app/agent/chat', { message: text, history })).then((r) => {
      setChat((c) => [...c, { role: 'ai', text: r?.reply || 'Sorry — could not get an answer. Check the OpenAI key in Integrations.' }]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    });
  };
  return (
    <Card className="flex min-h-[520px] flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto p-5 scrollbar-thin">
        {!chat.length && (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
              <Lightbulb className="h-6 w-6" />
            </div>
            <p className="font-semibold text-gray-900">Ask your store</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-gray-500">An AI agent with live access to your orders, sales, products, leads, COD checks, customer chats, Instagram queue and trend reports. Ask in English, Tamil or Tanglish — the same assistant answers on Telegram, including voice notes.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => ask(s)} className="rounded-full border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:border-orange-300 hover:text-orange-600">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.map((m, i) => (
          <div key={i} className={cx('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
            <div className={cx('max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed', m.role === 'user' ? 'rounded-br-md bg-gray-900 text-white' : 'rounded-bl-md bg-gray-100 text-gray-800')}>
              {m.text}
            </div>
          </div>
        ))}
        {busy === 'ask' && <div className="w-fit rounded-2xl rounded-bl-md bg-gray-100 px-4 py-3 text-sm text-gray-400">Thinking…</div>}
        <div ref={endRef} />
      </div>
      <form
        className="flex gap-2 border-t border-gray-100 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <input className="input" placeholder="Ask about orders, sales, customers, leads, growth ideas…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" icon={Send} loading={busy === 'ask'}>
          Ask
        </Button>
      </form>
    </Card>
  );
};

// ── Caption writer ──────────────────────────────────────────────────────────
const CaptionWriter = () => {
  const [product, setProduct] = useState(null);
  const [tone, setTone] = useState('hype');
  const [language, setLanguage] = useState('english');
  const [extra, setExtra] = useState('');
  const [out, setOut] = useState('');
  const { busy, run } = useAction();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="p-5">
        <span className="label">1. Pick a product</span>
        <ProductPicker value={product} onChange={setProduct} />
      </Card>
      <Card className="p-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tone">
            <Select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              options={[
                { value: 'hype', label: 'Hype / streetwear' },
                { value: 'minimal', label: 'Minimal & classy' },
                { value: 'funny', label: 'Funny / meme-y' },
                { value: 'story', label: 'Storytelling' },
              ]}
            />
          </Field>
          <Field label="Language">
            <Select value={language} onChange={(e) => setLanguage(e.target.value)} options={LANGS} />
          </Field>
        </div>
        <Field label="Extra direction (optional)" className="mt-3">
          <input className="input" placeholder="e.g. Mention free shipping this weekend, target college students" value={extra} onChange={(e) => setExtra(e.target.value)} />
        </Field>
        <Button
          className="mt-4 w-full"
          icon={Sparkles}
          disabled={!product}
          loading={busy === 'cap'}
          onClick={() => run('cap', () => api.post('/app/ai/caption', { productId: product._id, tone, language, extra })).then((r) => r && setOut(r.caption))}
        >
          {product ? `Write caption for ${product.name}` : 'Pick a product first'}
        </Button>
        <Output text={out} />
        {out && (
          <p className="mt-3 text-xs text-gray-500">
            Want to post it? Go to{' '}
            <Link to="/instagram" className="font-semibold text-orange-600 underline">
              Instagram
            </Link>{' '}
            → New post.
          </p>
        )}
      </Card>
    </div>
  );
};

// ── Campaign copy ───────────────────────────────────────────────────────────
const CopyWriter = () => {
  const [f, setF] = useState({ goal: '', offer: '', channel: 'whatsapp', tone: 'friendly', language: 'english' });
  const [out, setOut] = useState(null);
  const { busy, run } = useAction();
  return (
    <Card className="p-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="What should the message do?" className="md:col-span-2">
          <textarea className="input min-h-[80px]" placeholder="e.g. Pongal sale — 25% off all oversized tees for 3 days" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} />
        </Field>
        <Field label="Offer / coupon">
          <input className="input" value={f.offer} onChange={(e) => setF({ ...f, offer: e.target.value })} placeholder="optional" />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Channel">
            <Select
              value={f.channel}
              onChange={(e) => setF({ ...f, channel: e.target.value })}
              options={[
                { value: 'whatsapp', label: 'WhatsApp' },
                { value: 'email', label: 'Email' },
              ]}
            />
          </Field>
          <Field label="Tone">
            <Select
              value={f.tone}
              onChange={(e) => setF({ ...f, tone: e.target.value })}
              options={[
                { value: 'friendly', label: 'Friendly' },
                { value: 'hype', label: 'Hype' },
                { value: 'premium', label: 'Premium' },
                { value: 'festive', label: 'Festive' },
              ]}
            />
          </Field>
          <Field label="Language">
            <Select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })} options={LANGS} />
          </Field>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button icon={Sparkles} loading={busy === 'copy'} onClick={() => run('copy', () => api.post('/app/ai/campaign-copy', f)).then((r) => r && setOut(r.copy))}>
          Write it
        </Button>
      </div>
      {out && <Output text={`${out.subject ? `Subject: ${out.subject}\n\n` : ''}${out.body}`} />}
      {out && (
        <p className="mt-3 text-xs text-gray-500">
          Ready to send? Create a{' '}
          <Link to="/campaigns" className="font-semibold text-orange-600 underline">
            campaign
          </Link>{' '}
          and use “Write with AI” there to drop it straight in.
        </p>
      )}
    </Card>
  );
};

// ── Review replies ──────────────────────────────────────────────────────────
const ReviewReplies = () => {
  const { data, loading } = useAsync(() => api.get('/app/reviews/recent'), []);
  const [replies, setReplies] = useState({});
  const { busy, run } = useAction();
  if (loading && !data) return <PageLoader />;
  if (!data?.items?.length) return <Card><EmptyState icon={Star} title="No reviews yet" /></Card>;
  return (
    <div className="space-y-3">
      {data.items.map((r) => (
        <Card key={r._id} className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cx('text-sm font-bold', r.rating <= 2 ? 'text-red-500' : r.rating >= 4 ? 'text-emerald-600' : 'text-amber-500')}>
              {'★'.repeat(r.rating)}
              <span className="text-gray-200">{'★'.repeat(5 - r.rating)}</span>
            </span>
            <span className="text-sm font-semibold text-gray-900">{r.reviewSub}</span>
            <span className="text-xs text-gray-400">
              {r.usersName} · {r.productName} · {dateTime(r.date)}
            </span>
          </div>
          <p className="mt-2 text-sm text-gray-600">{r.reviewDesc}</p>
          <div className="mt-3">
            <Button
              size="sm"
              variant="secondary"
              icon={Sparkles}
              loading={busy === r._id}
              onClick={() =>
                run(r._id, () => api.post('/app/ai/review-reply', { rating: r.rating, title: r.reviewSub, text: r.reviewDesc, customer: r.usersName })).then(
                  (x) => x && setReplies((s) => ({ ...s, [r._id]: x.reply }))
                )
              }
            >
              {replies[r._id] ? 'Rewrite reply' : 'Suggest a reply'}
            </Button>
          </div>
          <Output text={replies[r._id]} />
        </Card>
      ))}
    </div>
  );
};

export default function AiStudio() {
  const [tab, setTab] = useState('advisor');
  const { data } = useAsync(() => api.get('/app/ai/status'), []);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader icon={Sparkles} title="AI Studio" subtitle="Your AI team — ask your store anything (live orders, sales, leads), plus Instagram captions, campaign copy and review replies." />
      {data && !data.available && (
        <Card className="mb-5 flex items-center gap-3 border-amber-100 bg-amber-50/60 p-4 text-sm text-amber-800">
          <KeyRound className="h-5 w-5 shrink-0" />
          <span className="flex-1">Add your OpenAI API key to use AI features.</span>
          <Link to="/integrations" className="font-semibold underline">
            Add key
          </Link>
        </Card>
      )}
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'advisor', label: 'Ask your store' },
          { value: 'caption', label: 'Instagram caption' },
          { value: 'copy', label: 'Campaign copy' },
          { value: 'reviews', label: 'Review replies' },
        ]}
      />
      {tab === 'advisor' && <Advisor />}
      {tab === 'caption' && <CaptionWriter />}
      {tab === 'copy' && <CopyWriter />}
      {tab === 'reviews' && <ReviewReplies />}
    </div>
  );
}

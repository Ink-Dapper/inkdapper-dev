import React, { useState } from 'react';
import { Instagram, Plus, Sparkles, CalendarClock, Send, Trash2, Search, ExternalLink, ImageOff } from 'lucide-react';
import { api, dateTime, inr, toLocalInput } from '../api';
import { Card, PageHeader, PageLoader, ErrorBox, Button, Field, Select, StatusBadge, Modal, EmptyState, Tabs, useAsync, useAction, cx } from '../components/ui';

const TONES = [
  { value: 'hype', label: 'Hype / streetwear' },
  { value: 'minimal', label: 'Minimal & classy' },
  { value: 'funny', label: 'Funny / meme-y' },
  { value: 'story', label: 'Storytelling' },
];
const LANGS = [
  { value: 'english', label: 'English' },
  { value: 'tanglish', label: 'Tanglish' },
  { value: 'tamil', label: 'Tamil' },
  { value: 'hinglish', label: 'Hinglish' },
];

const PostImage = ({ src, className }) => {
  const [broken, setBroken] = useState(false);
  return broken ? (
    <div className={cx('flex items-center justify-center bg-gray-100 text-gray-300', className)}>
      <ImageOff className="h-8 w-8" />
    </div>
  ) : (
    <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} className={cx('bg-gray-100 object-cover', className)} />
  );
};

export const ProductPicker = ({ value, onChange }) => {
  const [q, setQ] = useState('');
  const { data, loading } = useAsync(() => api.get(`/app/products?search=${encodeURIComponent(q)}`), [q]);
  return (
    <div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input className="input pl-9" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto scrollbar-thin sm:grid-cols-4">
        {loading && !data ? (
          <p className="col-span-4 py-6 text-center text-sm text-gray-400">Loading…</p>
        ) : data?.items?.length ? (
          data.items.map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => onChange(p)}
              className={cx('overflow-hidden rounded-xl border text-left transition', value?._id === p._id ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-gray-100 hover:border-gray-300')}
            >
              <PostImage src={p.imageUrl} className="aspect-square w-full" />
              <div className="p-1.5">
                <p className="truncate text-[11px] font-medium text-gray-700">{p.name}</p>
                <p className="text-[11px] text-gray-400">{inr(p.price)}</p>
              </div>
            </button>
          ))
        ) : (
          <p className="col-span-4 py-6 text-center text-sm text-gray-400">No products found</p>
        )}
      </div>
    </div>
  );
};

const PostEditor = ({ post, onClose, onSaved }) => {
  const [savedId, setSavedId] = useState(post?._id || null);
  const isNew = !post?._id;
  const [product, setProduct] = useState(null);
  const [caption, setCaption] = useState(post?.caption || '');
  const [tone, setTone] = useState('hype');
  const [language, setLanguage] = useState('english');
  const [when, setWhen] = useState(toLocalInput(post?.scheduledAt));
  const { busy, run } = useAction();
  const productId = product?._id || post?.productId;
  const readOnly = post && ['published', 'publishing'].includes(post.status);

  const generate = () =>
    run('ai', () => api.post('/app/ai/caption', { productId, tone, language }), 'Caption written').then((r) => r && setCaption(r.caption));

  const save = async () => {
    const r = savedId
      ? await run('save', () => api.patch(`/app/content/${savedId}`, { caption }))
      : await run('save', () => api.post('/app/content', { productId, caption }));
    if (r) {
      setSavedId(r.post._id);
      onSaved();
    }
    return r;
  };
  const schedule = async () => {
    const saved = await save();
    if (!saved) return;
    const id = saved.post._id;
    const r = await run('schedule', () => api.post(`/app/content/${id}/schedule`, { scheduledAt: new Date(when).toISOString() }), 'Scheduled');
    if (r) onSaved(true);
  };
  const publish = async () => {
    if (!window.confirm('Publish to Instagram now?')) return;
    const saved = await save();
    if (!saved) return;
    const r = await run('publish', () => api.post(`/app/content/${saved.post._id}/publish`), (x) => (x.post.simulated ? 'Test mode: publish simulated' : 'Published on Instagram 🎉'));
    if (r) onSaved(true);
  };

  return (
    <Modal open onClose={onClose} title={isNew ? 'New Instagram post' : 'Edit post'} wide>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          {isNew ? (
            <>
              <span className="label">Product</span>
              <ProductPicker value={product} onChange={setProduct} />
            </>
          ) : (
            <PostImage src={post.previewUrl} className="aspect-[4/5] w-full rounded-xl" />
          )}
        </div>
        <div className="space-y-4">
          {!readOnly && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tone">
                <Select value={tone} onChange={(e) => setTone(e.target.value)} options={TONES} />
              </Field>
              <Field label="Language">
                <Select value={language} onChange={(e) => setLanguage(e.target.value)} options={LANGS} />
              </Field>
            </div>
          )}
          <Field label={`Caption · ${caption.length}/2200`}>
            <textarea className="input min-h-[220px] text-[13px] leading-relaxed" disabled={readOnly} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Pick a product and let AI write it, or type your own…" />
          </Field>
          {!readOnly && (
            <Button variant="secondary" icon={Sparkles} loading={busy === 'ai'} disabled={!productId} onClick={generate} className="w-full">
              {caption ? 'Rewrite caption with AI' : 'Write caption with AI'}
            </Button>
          )}
          {!readOnly && (
            <div className="space-y-3 rounded-xl bg-gray-50 p-3">
              <Field label="Publish at">
                <input type="datetime-local" className="input" value={when} onChange={(e) => setWhen(e.target.value)} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" loading={busy === 'save'} disabled={isNew && !productId} onClick={() => save().then((r) => r && onSaved(true))}>
                  Save draft
                </Button>
                <Button variant="dark" icon={CalendarClock} loading={busy === 'schedule'} disabled={isNew && !productId} onClick={schedule}>
                  Schedule
                </Button>
                <Button icon={Send} loading={busy === 'publish'} disabled={isNew && !productId} onClick={publish}>
                  Publish now
                </Button>
              </div>
            </div>
          )}
          {post?.error && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{post.error}</p>}
        </div>
      </div>
    </Modal>
  );
};

export default function InstagramPage() {
  const [tab, setTab] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.get(`/app/content${tab ? `?status=${tab}` : ''}`), [tab]);
  const { run } = useAction();
  const [editing, setEditing] = useState(null);

  if (error) return <ErrorBox error={error} onRetry={reload} />;

  const remove = (p) => window.confirm('Delete this post?') && run('del', () => api.del(`/app/content/${p._id}`), 'Deleted').then(() => reload({ silent: true }));

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        icon={Instagram}
        title="Instagram content"
        subtitle="New products land here automatically with an AI caption (turn on “Instagram Auto-Post”). Approve, schedule or publish — images are auto-converted to Instagram's 4:5 JPEG format."
        actions={
          <Button icon={Plus} onClick={() => setEditing({})}>
            New post
          </Button>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: '', label: 'All' },
          { value: 'draft', label: 'Drafts' },
          { value: 'scheduled', label: 'Scheduled' },
          { value: 'published', label: 'Published' },
          { value: 'failed', label: 'Failed' },
        ]}
      />
      {loading && !data ? (
        <PageLoader />
      ) : data.items.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.items.map((p) => (
            <Card key={p._id} className="group flex flex-col overflow-hidden">
              <button className="relative" onClick={() => setEditing(p)}>
                <PostImage src={p.previewUrl} className="aspect-[4/5] w-full" />
                <span className="absolute left-3 top-3">
                  <StatusBadge status={p.simulated && p.status === 'published' ? 'simulated' : p.status} />
                </span>
                {p.source === 'auto' && <span className="absolute right-3 top-3 rounded-full bg-gray-950/70 px-2 py-0.5 text-[10px] font-semibold text-white">AUTO</span>}
              </button>
              <div className="flex flex-1 flex-col p-4">
                <p className="truncate text-sm font-semibold text-gray-900">{p.productName || 'Custom post'}</p>
                <p className="mt-1 line-clamp-3 flex-1 whitespace-pre-line text-xs text-gray-500">{p.caption}</p>
                <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3 text-xs text-gray-400">
                  <span>
                    {p.status === 'published' ? `Posted ${dateTime(p.publishedAt)}` : p.status === 'scheduled' ? `Goes live ${dateTime(p.scheduledAt)}` : `Created ${dateTime(p.createdAt)}`}
                  </span>
                  <span className="flex gap-1">
                    {p.permalink && (
                      <a href={p.permalink} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 hover:bg-gray-100 hover:text-gray-700">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {p.status !== 'publishing' && (
                      <button onClick={() => remove(p)} className="rounded-lg p-1.5 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={Instagram} title="No posts here" action={<Button icon={Plus} onClick={() => setEditing({})}>Create a post</Button>}>
            Add a product in Admin with “Instagram Auto-Post” switched on, or create one manually from any product.
          </EmptyState>
        </Card>
      )}

      {editing && (
        <PostEditor
          post={editing._id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={(close) => {
            reload({ silent: true });
            if (close) setEditing(null);
          }}
        />
      )}
    </div>
  );
}

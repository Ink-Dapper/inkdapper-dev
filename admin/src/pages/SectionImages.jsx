/* eslint-disable react/prop-types -- this admin app does not use the prop-types package */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Images,
  Info,
  Loader2,
  RefreshCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { backendUrl } from '../App';

// Default photos live in the new storefront, so they are shown from there.
const STORE_BASE = import.meta.env.VITE_NEWUI_URL || 'https://www.inkdapper.com/new/';
const storeUrl = (path) => {
  try {
    return new URL(path, STORE_BASE).href;
  } catch {
    return path;
  }
};

const MAX_BYTES = 10 * 1024 * 1024; // same limit as the backend upload middleware
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PAGES = ['All', 'Home', 'About', 'Journal', 'Brand'];
const PAGE_LINK = { Home: '#home', About: '#about', Journal: '#journal', Brand: '#home' };

// Built at call time: App.jsx imports this page, so backendUrl is not ready while this module loads.
const api = () => `${backendUrl}/api/section-images`;
const errMsg = (err) => err?.response?.data?.message || err?.message || 'Something went wrong';
const ratio = (a) => `${a[0]} / ${a[1]}`;
const ratioText = (a) => `${a[0]}:${a[1]}`;
const clamp = (n) => Math.round(Math.min(100, Math.max(0, n)));
const isContain = (slot) => slot.crop?.fit === 'contain';
const slotSrc = (slot) => slot.url || storeUrl(slot.def);
const lowRes = (slot, d) => !!(d && d[0] && d[0] < slot.crop.min);

const btn = 'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed';
const btnDark = `${btn} px-4 py-2 text-white bg-gray-900 hover:bg-gray-800`;
const btnLight = `${btn} px-4 py-2 text-gray-700 bg-white border border-gray-300 hover:bg-gray-50`;
const btnOrange = `${btn} px-4 py-2 text-white bg-orange-500 hover:bg-orange-600`;
const checker = { background: 'repeating-conic-gradient(#f3f4f6 0 25%, #fff 0 50%) 0 0 / 18px 18px' };

const UndoToast = ({ closeToast, message, onUndo }) => (
  <div className="flex items-center gap-3">
    <span className="flex-1">{message}</span>
    <button
      type="button"
      onClick={() => {
        closeToast();
        onUndo();
      }}
      className="px-2.5 py-1 rounded-md bg-gray-900 text-white text-xs font-semibold hover:bg-gray-700"
    >
      Undo
    </button>
  </div>
);

const SectionImages = ({ token }) => {
  const [sections, setSections] = useState([]);
  const [library, setLibrary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState('All');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { slotId, back: element to refocus }
  const [busy, setBusy] = useState(''); // slot id with a request in flight
  const [dims, setDims] = useState({}); // url -> [width, height] ([0, 0] = could not load)
  const measuring = useRef(new Set());

  const headers = useMemo(() => ({ token }), [token]);

  const measure = useCallback((url) => {
    if (!url || measuring.current.has(url)) return;
    measuring.current.add(url);
    const img = new Image();
    img.onload = () => setDims((d) => ({ ...d, [url]: [img.naturalWidth, img.naturalHeight] }));
    img.onerror = () => setDims((d) => ({ ...d, [url]: [0, 0] }));
    img.src = url;
  }, []);

  const load = useCallback(async () => {
    try {
      setError('');
      const { data } = await axios.get(`${api()}/admin`, { headers });
      if (!data.success) throw new Error(data.message || 'Could not load section images');
      setSections(data.sections || []);
      setLibrary(data.library || []);
      const known = {};
      (data.library || []).forEach((l) => {
        if (l.w && l.h) known[l.url] = [l.w, l.h];
      });
      setDims((d) => ({ ...known, ...d }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    load();
  }, [load]);

  const allSlots = useMemo(
    () => sections.flatMap((s) => s.slots.map((slot) => ({ ...slot, sec: s }))),
    [sections]
  );

  // Resolution checks need the real pixel size of every custom photo.
  useEffect(() => {
    allSlots.forEach((s) => {
      if (s.url && !dims[s.url]) measure(s.url);
    });
  }, [allSlots, dims, measure]);

  const usedBy = useMemo(() => {
    const m = {};
    allSlots.forEach((s) => {
      if (s.url) (m[s.url] = m[s.url] || []).push(s.label);
    });
    return m;
  }, [allSlots]);

  const issues = useCallback(
    (slot) => {
      if (!slot.url) return [];
      const d = dims[slot.url];
      return lowRes(slot, d)
        ? [`Low resolution: ${d[0]}px wide, ${slot.crop.min}px+ looks sharp`]
        : [];
    },
    [dims]
  );

  const stats = useMemo(
    () => ({
      total: allSlots.length,
      custom: allSlots.filter((s) => s.saved).length,
      attention: allSlots.filter((s) => issues(s).length).length,
    }),
    [allSlots, issues]
  );

  const visible = useMemo(() => {
    const t = query.trim().toLowerCase();
    return sections
      .filter((s) => page === 'All' || s.page === page)
      .map((s) => {
        const hit = !t || `${s.title} ${s.where} ${s.page}`.toLowerCase().includes(t);
        return { s, slots: hit ? s.slots : s.slots.filter((x) => x.label.toLowerCase().includes(t)) };
      })
      .filter((o) => o.slots.length);
  }, [sections, page, query]);

  const patchSlot = (slotId, patch) =>
    setSections((prev) =>
      prev.map((s) => ({ ...s, slots: s.slots.map((x) => (x.id === slotId ? { ...x, ...patch } : x)) }))
    );

  const snapshot = (slot) => ({ url: slot.url, x: slot.x, y: slot.y, alt: slot.alt, saved: slot.saved });

  // Low-level calls ---------------------------------------------------------
  const postSet = async (slotId, { file, url, x, y, alt }) => {
    const form = new FormData();
    form.append('slot', slotId);
    form.append('x', String(x));
    form.append('y', String(y));
    form.append('alt', alt);
    if (file) form.append('image', file);
    else if (url) form.append('url', url);
    const { data } = await axios.post(`${api()}/set`, form, { headers });
    if (!data.success) throw new Error(data.message || 'Could not save the image');
    patchSlot(slotId, { url: data.url, x: data.x, y: data.y, alt: data.alt, saved: data.saved });
    if (data.media) {
      setLibrary((prev) => [data.media, ...prev.filter((l) => l.url !== data.media.url)]);
      if (data.media.w && data.media.h) setDims((d) => ({ ...d, [data.media.url]: [data.media.w, data.media.h] }));
    }
    return data;
  };

  const deleteSlot = async (slotId) => {
    const { data } = await axios.delete(`${api()}/slot/${encodeURIComponent(slotId)}`, { headers });
    if (!data.success) throw new Error(data.message || 'Could not reset the image');
    patchSlot(slotId, { url: '', x: 50, y: 50, alt: '', saved: false });
  };

  // Put a slot back exactly as it was (used by Undo).
  const restore = async (slot, prev) => {
    setBusy(slot.id);
    try {
      if (!prev.saved) await deleteSlot(slot.id);
      else if (prev.url) await postSet(slot.id, prev);
      else {
        await deleteSlot(slot.id);
        await postSet(slot.id, prev);
      }
      toast.info(`${slot.label}: change undone`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
    }
  };

  // Actions -----------------------------------------------------------------
  const saveSlot = async (slot, changes) => {
    const prev = snapshot(slot);
    setBusy(slot.id);
    try {
      await postSet(slot.id, changes);
      toast.success(
        (p) => <UndoToast {...p} message={`${slot.label} saved — live on the site`} onUndo={() => restore(slot, prev)} />,
        { autoClose: 6000 }
      );
      return true;
    } catch (err) {
      toast.error(errMsg(err));
      return false;
    } finally {
      setBusy('');
    }
  };

  const resetSlot = async (slot) => {
    if (!slot.saved) return;
    const prev = snapshot(slot);
    setBusy(slot.id);
    try {
      await deleteSlot(slot.id);
      toast.success(
        (p) => <UndoToast {...p} message={`${slot.label} is back to the default photo`} onUndo={() => restore(slot, prev)} />,
        { autoClose: 6000 }
      );
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
    }
  };

  const deleteUpload = async (item) => {
    const used = usedBy[item.url];
    if (used?.length) {
      toast.error(`In use: ${used.join(', ')}. Change those first.`);
      return false;
    }
    if (!window.confirm(`Delete “${item.name}” from the library? This cannot be undone.`)) return false;
    try {
      const { data } = await axios.delete(`${api()}/library/${encodeURIComponent(item.id)}`, { headers });
      if (!data.success) throw new Error(data.message || 'Could not delete the photo');
      setLibrary((prev) => prev.filter((l) => l.id !== item.id));
      toast.success('Photo deleted');
      return true;
    } catch (err) {
      toast.error(errMsg(err));
      return false;
    }
  };

  const openEditor = (slotId) => setEditing({ slotId, back: document.activeElement });
  const closeEditor = () => {
    const back = editing?.back;
    setEditing(null);
    if (back && back.isConnected) setTimeout(() => back.focus({ preventScroll: true }), 0);
  };

  const editSlot = editing && allSlots.find((s) => s.id === editing.slotId);

  // Render ------------------------------------------------------------------
  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-500" role="status">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading section images…
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-red-200 rounded-xl p-6 text-center" role="alert">
        <p className="text-red-600 font-medium">{error}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            load();
          }}
          className={`${btnDark} mt-4`}
        >
          <RefreshCcw className="w-4 h-4" /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header + stats */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
            <Images className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Section Images</h1>
            <p className="text-gray-600 text-sm mt-0.5 max-w-2xl">
              Every photo on the website, listed under the section title customers see. Pick or upload a photo,
              set what must stay in view, and save — the site updates straight away.
            </p>
          </div>
        </div>
        <dl className="flex flex-wrap gap-2.5 w-full sm:w-auto">
          {[
            ['Photo spots', stats.total, false],
            ['Customised', stats.custom, false],
            ['Need attention', stats.attention, stats.attention > 0],
          ].map(([label, n, warn]) => (
            <div key={label} className="flex-1 sm:flex-none sm:min-w-[112px] bg-white border border-gray-200 rounded-xl px-3.5 py-2.5">
              <dd className={`text-xl font-bold tabular-nums ${warn ? 'text-amber-700' : 'text-gray-900'}`}>{n}</dd>
              <dt className="text-xs text-gray-500 whitespace-nowrap">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-100 text-blue-800 rounded-xl px-4 py-3 text-sm">
        <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
        <p>
          A spot left on <b>Default</b> shows the website&apos;s built-in photo, so nothing is ever empty. Product photos on
          the shop, product, bag and Style Swipe pages come from each product in <b>All Products</b>. The AI Design studio
          tee mock-ups stay as they are.
        </p>
      </div>

      {/* Page filter + search */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div role="group" aria-label="Show page" className="flex gap-1 p-1 bg-white border border-gray-200 rounded-xl overflow-x-auto">
          {PAGES.map((p) => {
            const n = p === 'All' ? allSlots.length : allSlots.filter((s) => s.sec.page === p).length;
            const on = p === page;
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => setPage(p)}
                className={`${btn} px-3 py-1.5 whitespace-nowrap ${on ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {p}
                <span className="font-medium opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative flex-1 min-w-[200px]">
          <span className="sr-only">Search a section or photo spot</span>
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a section or photo spot"
            className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </label>
      </div>

      {/* Sections */}
      {visible.length === 0 ? (
        <div className="text-center text-gray-500 py-14 bg-white border border-dashed border-gray-300 rounded-xl">
          No section or photo spot matches “{query}”.
        </div>
      ) : (
        visible.map(({ s, slots }) => {
          const n = s.slots.filter((x) => x.saved).length;
          return (
            <section key={s.id} aria-labelledby={`sec-${s.id}`} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 border-b border-gray-200">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                    <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">{s.page}</span>
                    {s.where}
                  </p>
                  <h2 id={`sec-${s.id}`} className="mt-1.5 text-lg font-bold text-gray-900">{s.title}</h2>
                  <p className="text-sm text-gray-600 mt-0.5 max-w-3xl">{s.note}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${n ? 'bg-orange-50 text-orange-700' : 'bg-gray-100 text-gray-500'}`}>
                    {n}/{s.slots.length} custom
                  </span>
                  <a
                    href={storeUrl(PAGE_LINK[s.page] || '')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${btnLight} px-3 py-1.5 text-xs`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /> Open on site
                  </a>
                </div>
              </div>
              <div className="p-4 sm:p-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
                {slots.map((slot) => {
                  const full = allSlots.find((x) => x.id === slot.id);
                  const working = busy === slot.id;
                  const contain = isContain(slot);
                  const warns = issues(full);
                  return (
                    <div key={slot.id} className="border border-gray-200 rounded-xl overflow-hidden flex flex-col bg-white">
                      <button
                        type="button"
                        onClick={() => openEditor(slot.id)}
                        className={`relative block w-full overflow-hidden group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 ${contain ? 'bg-orange-500' : 'bg-gray-100'}`}
                        style={{ aspectRatio: ratio(slot.crop.m) }}
                        aria-label={`Change photo: ${s.title}, ${slot.label}`}
                      >
                        <img
                          src={slotSrc(slot)}
                          alt=""
                          loading="lazy"
                          className={`absolute inset-0 w-full h-full transition-transform duration-500 group-hover:scale-[1.03] ${contain ? 'object-contain p-[18%]' : 'object-cover'}`}
                          style={{ objectPosition: `${slot.x}% ${slot.y}%` }}
                        />
                        <span
                          className={`absolute left-2 top-2 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                            slot.url ? 'bg-orange-500 text-white' : 'bg-white/90 text-gray-600 border border-gray-200'
                          }`}
                        >
                          {slot.url ? 'Custom' : slot.saved ? 'Default · adjusted' : 'Default'}
                        </span>
                        {working && (
                          <span className="absolute inset-0 bg-white/70 flex items-center justify-center">
                            <Loader2 className="w-6 h-6 animate-spin text-gray-700" />
                          </span>
                        )}
                      </button>
                      <div className="p-3 flex flex-col gap-2 flex-1">
                        <div>
                          <p className="text-sm font-semibold text-gray-900 leading-snug">{slot.label}</p>
                          <p className="text-xs text-gray-500">
                            Phone {ratioText(slot.crop.m)} · Desktop {ratioText(slot.crop.d)}
                          </p>
                        </div>
                        {warns.map((w) => (
                          <p key={w} className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
                            {w}
                          </p>
                        ))}
                        <div className="flex gap-2 mt-auto pt-1">
                          <button
                            type="button"
                            disabled={working}
                            onClick={() => openEditor(slot.id)}
                            className={`${btnDark} flex-1 px-3 py-2 text-xs`}
                          >
                            Change
                          </button>
                          {slot.saved && (
                            <button
                              type="button"
                              disabled={working}
                              onClick={() => resetSlot(full)}
                              className={`${btn} px-3 py-2 text-xs text-gray-700 bg-gray-100 hover:bg-gray-200`}
                              aria-label={`Reset ${slot.label} to the default photo`}
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {editSlot && (
        <Editor
          key={editSlot.id}
          slot={editSlot}
          library={library}
          usedBy={usedBy}
          dims={dims}
          measure={measure}
          saving={busy === editSlot.id}
          onClose={closeEditor}
          onSave={async (changes) => {
            if (await saveSlot(editSlot, changes)) closeEditor();
          }}
          onReset={async () => {
            closeEditor();
            await resetSlot(editSlot);
          }}
          onDeleteUpload={deleteUpload}
        />
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- editor -- */

const Editor = ({ slot, library, usedBy, dims, measure, saving, onClose, onSave, onReset, onDeleteUpload }) => {
  const contain = isContain(slot);
  const crop = slot.crop;
  const startAlt = slot.alt || slot.defAlt || '';

  const [sel, setSel] = useState({ url: slot.url, file: null, preview: '' });
  const [x, setX] = useState(slot.x);
  const [y, setY] = useState(slot.y);
  const [alt, setAlt] = useState(startAlt);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [deleting, setDeleting] = useState('');

  const dialogRef = useRef(null);
  const fileRef = useRef(null);
  const imgRef = useRef(null);
  const previewRef = useRef('');

  const src = sel.file ? sel.preview : sel.url || storeUrl(slot.def);
  const dimKey = sel.file ? sel.preview : sel.url;
  const d = dimKey ? dims[dimKey] : null;
  const low = !!dimKey && lowRes(slot, d);

  // Measure the chosen photo; free a local preview when it is replaced or the editor closes.
  useEffect(() => {
    if (dimKey && !dims[dimKey]) measure(dimKey);
  }, [dimKey, dims, measure]);
  useEffect(() => () => previewRef.current && URL.revokeObjectURL(previewRef.current), []);

  // Focus into the dialog, lock page scroll, Escape closes.
  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true });
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prevOverflow;
    };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  const trapTab = (e) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const els = [...dialogRef.current.querySelectorAll('button, input, a[href], [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.disabled && el.offsetParent !== null
    );
    if (!els.length) return;
    const first = els[0];
    const last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const setPreview = (file) => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = file ? URL.createObjectURL(file) : '';
    return previewRef.current;
  };

  const choose = (url) => {
    if (sel.file) setPreview(null);
    setSel({ url, file: null, preview: '' });
    setX(50);
    setY(50);
  };

  const takeFile = (file) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      toast.error(contain ? 'Please choose a PNG, WebP or JPG file (SVG is not accepted)' : 'Please choose a JPG, PNG or WebP photo');
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error('That photo is over 10 MB — please use a smaller one');
      return;
    }
    setSel({ url: '', file, preview: setPreview(file) });
    setX(50);
    setY(50);
    toast.info(`“${file.name}” is ready — press Save to upload and use it`);
  };

  const dropUpload = () => {
    setPreview(null);
    setSel({ url: slot.url, file: null, preview: '' });
    setX(slot.x);
    setY(slot.y);
  };

  // Focus point ------------------------------------------------------------
  const aim = (e) => {
    const r = imgRef.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    setX(clamp(((e.clientX - r.left) / r.width) * 100));
    setY(clamp(((e.clientY - r.top) / r.height) * 100));
  };
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    aim(e);
  };
  const onPointerMove = (e) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) aim(e);
  };
  const onStageKey = (e) => {
    const step = e.shiftKey ? 10 : 2;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (e.key === 'Home') {
      e.preventDefault();
      setX(50);
      setY(50);
      return;
    }
    if (!k) return;
    e.preventDefault();
    setX((v) => clamp(v + k[0]));
    setY((v) => clamp(v + k[1]));
  };
  const numInput = (setter) => (e) => setter(clamp(Number(e.target.value) || 0));

  // Library ----------------------------------------------------------------
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return library.filter(
      (l) => (filter === 'all' || l.source === filter) && (!t || (l.name || '').toLowerCase().includes(t))
    );
  }, [library, filter, q]);

  const del = async (item) => {
    setDeleting(item.id);
    const ok = await onDeleteUpload(item);
    setDeleting('');
    if (ok && sel.url === item.url) choose(slot.url);
  };

  // Save -------------------------------------------------------------------
  const altTrim = alt.trim();
  const changed =
    !!sel.file || sel.url !== slot.url || x !== slot.x || y !== slot.y || altTrim !== startAlt.trim();

  const save = () => {
    if (!changed || saving) return;
    onSave({
      file: sel.file,
      url: !sel.file && sel.url !== slot.url ? sel.url : '',
      x,
      y,
      alt: altTrim,
    });
  };

  const pos = `${x}% ${y}%`;
  const fitCls = contain ? 'object-contain p-[16%] bg-orange-500' : 'object-cover';

  return (
    <div
      className="fixed inset-0 z-[60] bg-gray-900/55 flex items-end md:items-center justify-center md:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="si-editor-title"
        tabIndex={-1}
        onKeyDown={trapTab}
        className="outline-none bg-white w-full md:max-w-5xl max-h-[94vh] md:max-h-[calc(100vh-2rem)] rounded-t-2xl md:rounded-2xl flex flex-col shadow-2xl"
      >
        {/* Head */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-gray-200">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-orange-600">
              {slot.sec.page} · {slot.sec.title}
            </p>
            <h3 id="si-editor-title" className="text-lg font-bold text-gray-900 truncate">{slot.label}</h3>
          </div>
          <button
            type="button"
            onClick={() => !saving && onClose()}
            className={`${btn} w-10 h-10 border border-gray-200 text-gray-500 hover:bg-gray-100`}
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          {/* Left: focus point, crops, alt text */}
          <div className="p-5 flex flex-col gap-3.5 md:overflow-y-auto border-b md:border-b-0 md:border-r border-gray-200">
            <div className="flex justify-center rounded-xl border border-gray-200 p-2.5" style={checker}>
              {contain ? (
                <img src={src} alt="" className="block max-w-full max-h-[34vh] object-contain bg-orange-500 rounded-lg p-6" />
              ) : (
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Focus point. Arrow keys move it, Shift moves faster, Home centres it."
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={x}
                  aria-valuetext={`${x}% across, ${y}% down`}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onKeyDown={onStageKey}
                  className="relative inline-block touch-none cursor-crosshair rounded-lg overflow-hidden leading-[0] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                >
                  <img ref={imgRef} src={src} alt="" draggable={false} className="block max-w-full max-h-[34vh] select-none" />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute w-8 h-8 -ml-4 -mt-4 rounded-full border-[3px] border-white"
                    style={{ left: `${x}%`, top: `${y}%`, boxShadow: '0 0 0 2px #f97316, 0 4px 14px rgba(0,0,0,.4)' }}
                  >
                    <span className="absolute inset-[8px] rounded-full bg-orange-500" />
                  </span>
                </div>
              )}
            </div>

            {contain ? (
              <p className="text-xs text-gray-500">The logo is always shown whole, so it needs no focus point.</p>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <p className="text-xs text-gray-500 flex-1 min-w-[180px]">
                  Click or drag on the photo to mark what must always stay in view.
                </p>
                <label className="text-xs font-semibold text-gray-600">
                  Across %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={x}
                    onChange={numInput(setX)}
                    className="block mt-1 w-20 px-2 py-1.5 text-sm font-medium border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </label>
                <label className="text-xs font-semibold text-gray-600">
                  Down %
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={y}
                    onChange={numInput(setY)}
                    className="block mt-1 w-20 px-2 py-1.5 text-sm font-medium border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </label>
              </div>
            )}

            <p className="text-xs text-gray-500" aria-live="polite">
              {sel.file
                ? `New upload: ${sel.file.name}${d && d[0] ? ` · ${d[0]} × ${d[1]} px` : ''}`
                : sel.url
                  ? d && d[0]
                    ? `${d[0]} × ${d[1]} px`
                    : ''
                  : 'Default photo from the website'}
              {low && (
                <b className="text-amber-700"> · below {crop.min}px wide, may look soft</b>
              )}
            </p>
            {low && (
              <p className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 rounded-lg px-2.5 py-2" role="status">
                <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
                Low resolution: {d[0]}px wide. {crop.min}px or wider looks sharp here.
              </p>
            )}

            <div className="grid grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] gap-3 items-end">
              {[
                ['Phone', crop.m, 1],
                ['Desktop', crop.d, 2.4],
              ].map(([label, a, cap]) => (
                <figure key={label} className="m-0">
                  <div
                    className="relative mx-auto w-full rounded-lg overflow-hidden bg-gray-100 border border-gray-200"
                    style={{ aspectRatio: ratio(a), maxWidth: `${Math.min(cap, a[0] / a[1]) * 170}px` }}
                  >
                    <img src={src} alt="" className={`absolute inset-0 w-full h-full ${fitCls}`} style={{ objectPosition: pos }} />
                  </div>
                  <figcaption className="text-xs text-gray-500 mt-1.5 text-center">
                    {label} · {ratioText(a)}
                  </figcaption>
                </figure>
              ))}
            </div>

            <label className="flex flex-col gap-1.5 text-sm font-semibold text-gray-900">
              Alt text
              <span className="text-xs font-medium text-gray-500">
                Describes the photo for Google and screen readers.
                {slot.defAlt
                  ? ' Leave it empty to use the default description.'
                  : ' Optional here — the photo is decorative.'}
              </span>
              <input
                value={alt}
                maxLength={160}
                onChange={(e) => setAlt(e.target.value)}
                placeholder={slot.defAlt || 'Leave empty for a decorative photo'}
                className="px-3 py-2.5 text-sm font-medium border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </label>
          </div>

          {/* Right: library */}
          <div className="p-5 flex flex-col gap-3 min-h-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-gray-900">Choose a photo</h4>
              <input
                ref={fileRef}
                type="file"
                accept={TYPES.join(',')}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  takeFile(f);
                }}
              />
              <button type="button" disabled={saving} onClick={() => fileRef.current?.click()} className={`${btnOrange} px-3 py-1.5`}>
                <Upload className="w-4 h-4" aria-hidden="true" /> Upload
              </button>
            </div>
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                takeFile(e.dataTransfer.files?.[0]);
              }}
              className={`border-[1.5px] border-dashed rounded-xl px-3 py-3 text-center text-xs transition-colors ${
                dragOver ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-300 text-gray-500'
              }`}
            >
              Drop a photo here · {contain ? 'PNG or WebP with a transparent background' : 'JPG, PNG or WebP'} up to 10 MB ·{' '}
              {crop.min}px+ wide looks sharp
            </div>

            <div className="flex flex-wrap gap-2">
              <div role="group" aria-label="Show photos" className="flex gap-1 p-0.5 border border-gray-200 rounded-lg">
                {[
                  ['all', 'All'],
                  ['upload', 'Uploaded'],
                  ['product', 'Product photos'],
                ].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={filter === k}
                    onClick={() => setFilter(k)}
                    className={`${btn} px-2.5 py-1.5 text-xs ${filter === k ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="relative flex-1 min-w-[120px]">
                <span className="sr-only">Search photos</span>
                <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search photos"
                  className="w-full pl-8 pr-2 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-3 lg:grid-cols-4 auto-rows-max gap-2 md:overflow-y-auto md:flex-1 md:min-h-[160px] p-0.5">
              {sel.file && (
                <div className="relative">
                  <button
                    type="button"
                    aria-pressed="true"
                    className="relative block w-full aspect-[4/5] rounded-lg overflow-hidden bg-gray-100 border-2 border-orange-500 ring-2 ring-orange-200"
                    title={sel.file.name}
                  >
                    <img src={sel.preview} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 px-1.5 pt-5 pb-1.5 text-[10px] leading-tight text-white text-left bg-gradient-to-t from-black/80 to-transparent truncate">
                      New · {sel.file.name}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={dropUpload}
                    className="absolute right-1 top-1 p-1 rounded-md bg-white/90 text-gray-600 hover:text-red-600 shadow-sm"
                    aria-label="Remove the new upload"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {shown.length === 0 && !sel.file ? (
                <p className="col-span-full text-center text-sm text-gray-500 py-10">
                  {filter === 'upload' ? 'No uploaded photos yet — use Upload.' : 'No photo matches.'}
                </p>
              ) : (
                shown.map((item) => {
                  const on = !sel.file && item.url === sel.url;
                  const used = usedBy[item.url]?.length || 0;
                  return (
                    <div key={item.url} className="relative">
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => choose(item.url)}
                        title={item.name}
                        className={`relative block w-full aspect-[4/5] rounded-lg overflow-hidden bg-gray-100 border-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                          on ? 'border-orange-500 ring-2 ring-orange-200' : 'border-transparent hover:border-gray-300'
                        }`}
                      >
                        <img src={item.url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 px-1.5 pt-5 pb-1.5 text-[10px] leading-tight text-white text-left bg-gradient-to-t from-black/80 to-transparent truncate">
                          {item.name}
                        </span>
                        {on && (
                          <span className="absolute left-1.5 top-1.5 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        )}
                        {used > 0 && (
                          <span className="absolute right-1.5 top-1.5 text-[10px] font-bold bg-gray-900/85 text-white px-1.5 py-0.5 rounded-full">
                            Used {used}×
                          </span>
                        )}
                      </button>
                      {item.source === 'upload' && item.id && (
                        <button
                          type="button"
                          disabled={!!deleting || saving}
                          onClick={() => del(item)}
                          className="absolute right-1 bottom-6 p-1.5 rounded-md bg-white/90 text-red-700 hover:bg-white shadow-sm disabled:opacity-50"
                          aria-label={`Delete ${item.name}`}
                          title={used ? 'In use — change those spots first' : 'Delete this upload'}
                        >
                          {deleting === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Foot */}
        <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-t border-gray-200">
          {slot.saved && (
            <button type="button" disabled={saving} onClick={onReset} className={btnLight}>
              Reset to default
            </button>
          )}
          <span className="flex-1" />
          {!changed && <span className="text-xs text-gray-500">No changes yet</span>}
          <button type="button" disabled={saving} onClick={onClose} className={btnLight}>
            Cancel
          </button>
          <button type="button" disabled={!changed || saving} onClick={save} className={btnDark}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {saving ? (sel.file ? 'Uploading…' : 'Saving…') : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SectionImages;

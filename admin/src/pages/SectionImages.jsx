import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import {
  Images,
  ImageOff,
  Upload,
  RefreshCcw,
  Search,
  Trash2,
  Check,
  X,
  Loader2,
  Info,
} from 'lucide-react';
import { backendUrl } from '../App';

const MAX_BYTES = 10 * 1024 * 1024; // same limit as the backend upload middleware
// Built at call time: App.jsx imports this page, so backendUrl is not ready while this module loads.
const api = () => `${backendUrl}/api/section-images`;

const SectionImages = ({ token }) => {
  const [sections, setSections] = useState([]);
  const [library, setLibrary] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(null); // the slot being edited
  const [busy, setBusy] = useState(''); // slot id (or library id) with a request in flight
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const fileRef = useRef(null);

  const headers = useMemo(() => ({ token }), [token]);

  const load = useCallback(async () => {
    try {
      setError('');
      const { data } = await axios.get(`${api()}/admin`, { headers });
      if (!data.success) throw new Error(data.message || 'Could not load section images');
      setSections(data.sections || []);
      setLibrary(data.library || []);
      setActiveId((cur) => cur || data.sections?.[0]?.id || '');
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }, [headers]);

  useEffect(() => {
    load();
  }, [load]);

  // Close the picker with Escape
  useEffect(() => {
    if (!picker) return undefined;
    const onKey = (e) => e.key === 'Escape' && !busy && setPicker(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picker, busy]);

  const active = sections.find((s) => s.id === activeId) || sections[0];
  const customCount = (s) => s.slots.filter((x) => x.url).length;

  const patchSlot = (slotId, url) =>
    setSections((prev) =>
      prev.map((s) => ({ ...s, slots: s.slots.map((x) => (x.id === slotId ? { ...x, url } : x)) }))
    );

  const openPicker = (slot) => {
    setFilter('all');
    setQuery('');
    setPicker(slot);
  };

  const saveSlot = async (slot, { url, file }) => {
    setBusy(slot.id);
    try {
      const form = new FormData();
      form.append('slot', slot.id);
      if (file) form.append('image', file);
      else form.append('url', url);
      const { data } = await axios.post(`${api()}/set`, form, { headers });
      if (!data.success) throw new Error(data.message || 'Could not save the image');
      patchSlot(slot.id, data.url);
      setPicker(null);
      toast.success(`${slot.label}: image saved`);
      if (file) load(); // refresh the library so the new upload shows up
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setBusy('');
    }
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !picker) return;
    if (!file.type.startsWith('image/')) return toast.error('Please select an image file');
    if (file.size > MAX_BYTES) return toast.error('Image must be smaller than 10MB');
    saveSlot(picker, { file });
  };

  const resetSlot = async (slot) => {
    setBusy(slot.id);
    try {
      const { data } = await axios.delete(`${api()}/slot/${encodeURIComponent(slot.id)}`, { headers });
      if (!data.success) throw new Error(data.message || 'Could not reset the image');
      patchSlot(slot.id, '');
      toast.success(`${slot.label}: back to the default image`);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setBusy('');
    }
  };

  const deleteLibraryItem = async (item) => {
    if (!window.confirm('Delete this uploaded photo from the library?')) return;
    setBusy(item.id);
    try {
      const { data } = await axios.delete(`${api()}/library/${item.id}`, { headers });
      if (!data.success) throw new Error(data.message || 'Could not delete the photo');
      setLibrary((prev) => prev.filter((l) => l.id !== item.id));
      toast.success('Photo deleted');
    } catch (err) {
      toast.error(err.response?.data?.message || err.message);
    } finally {
      setBusy('');
    }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return library.filter(
      (l) => (filter === 'all' || l.source === filter) && (!q || (l.name || '').toLowerCase().includes(q))
    );
  }, [library, filter, query]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-500">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading section images…
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-red-200 rounded-xl p-6 text-center">
        <p className="text-red-600 font-medium">{error}</p>
        <button
          onClick={() => { setLoading(true); load(); }}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800"
        >
          <RefreshCcw className="w-4 h-4" /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center shrink-0">
            <Images className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Section Images</h1>
            <p className="text-gray-600 text-sm mt-0.5">
              Pick a section, then choose the photo for each spot. What you choose is what the website shows.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-100 text-blue-800 rounded-xl px-4 py-3 text-sm">
        <Info className="w-4 h-4 mt-0.5 shrink-0" />
        <p>
          A spot left on <b>Default</b> shows the website&apos;s built-in photo, so nothing is ever empty.
          Product photos on the collection, product and cart pages still come from each product in All Products.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
        {/* Section list: dropdown on phones, list on desktop */}
        <div className="lg:hidden">
          <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1.5">Section</label>
          <select
            value={active?.id || ''}
            onChange={(e) => setActiveId(e.target.value)}
            className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
          >
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({customCount(s)}/{s.slots.length} custom)
              </option>
            ))}
          </select>
        </div>

        <aside className="hidden lg:block bg-white border border-gray-200 rounded-xl p-2 sticky top-0">
          <p className="px-3 pt-2 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-gray-500">Sections</p>
          {sections.map((s) => {
            const on = s.id === active?.id;
            const n = customCount(s);
            return (
              <button
                key={s.id}
                onClick={() => setActiveId(s.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm text-left transition-colors ${
                  on ? 'bg-gray-900 text-white font-semibold' : 'text-gray-700 hover:bg-gray-100'
                }`}
              >
                <span className="truncate">{s.name}</span>
                <span
                  className={`shrink-0 text-[11px] px-1.5 py-0.5 rounded-md font-medium ${
                    on ? 'bg-white/15 text-white' : n ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  {n}/{s.slots.length}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Slots of the active section */}
        {active && (
          <div className="bg-white border border-gray-200 rounded-xl">
            <div className="px-5 py-4 border-b border-gray-200">
              <h2 className="text-lg font-bold text-gray-900">{active.name}</h2>
              <p className="text-sm text-gray-600 mt-0.5">
                {active.note} {active.slots.length} {active.slots.length > 1 ? 'images' : 'image'}. Portrait 4:5 works best.
              </p>
            </div>
            <div className="p-4 sm:p-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
              {active.slots.map((slot) => {
                const working = busy === slot.id;
                return (
                  <div key={slot.id} className="border border-gray-200 rounded-xl overflow-hidden flex flex-col bg-white">
                    <button
                      type="button"
                      onClick={() => openPicker(slot)}
                      className="relative block w-full bg-gray-100"
                      style={{ aspectRatio: '4 / 5' }}
                      aria-label={`Change image for ${slot.label}`}
                    >
                      {slot.url ? (
                        <img src={slot.url} alt={slot.label} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                      ) : (
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-gray-400">
                          <ImageOff className="w-7 h-7" />
                          <span className="text-xs font-medium">Default photo</span>
                        </span>
                      )}
                      <span
                        className={`absolute left-2 top-2 text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                          slot.url ? 'bg-orange-500 text-white' : 'bg-white/90 text-gray-600 border border-gray-200'
                        }`}
                      >
                        {slot.url ? 'Custom' : 'Default'}
                      </span>
                      {working && (
                        <span className="absolute inset-0 bg-white/70 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 animate-spin text-gray-700" />
                        </span>
                      )}
                    </button>
                    <div className="p-3 flex flex-col gap-2.5 flex-1">
                      <p className="text-sm font-semibold text-gray-900 truncate" title={slot.label}>{slot.label}</p>
                      <div className="flex gap-2 mt-auto">
                        <button
                          type="button"
                          disabled={working}
                          onClick={() => openPicker(slot)}
                          className="flex-1 px-3 py-2 text-xs font-semibold text-white bg-gray-900 rounded-lg hover:bg-gray-800 disabled:opacity-50"
                        >
                          Change
                        </button>
                        {slot.url && (
                          <button
                            type="button"
                            disabled={working}
                            onClick={() => resetSlot(slot)}
                            className="px-3 py-2 text-xs font-semibold text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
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
          </div>
        )}
      </div>

      {/* Image picker */}
      {picker && (
        <div
          className="fixed inset-0 z-[60] bg-black/60 flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => e.target === e.currentTarget && !busy && setPicker(null)}
        >
          <div className="bg-white w-full sm:max-w-4xl max-h-[90vh] rounded-t-2xl sm:rounded-2xl flex flex-col shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-200">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-orange-600">Choose image</p>
                <h3 className="text-base font-bold text-gray-900 truncate">{active?.name} · {picker.label}</h3>
              </div>
              <button
                type="button"
                onClick={() => !busy && setPicker(null)}
                className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-gray-200 flex flex-wrap items-center gap-2">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
              <button
                type="button"
                disabled={!!busy}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-orange-500 rounded-lg hover:bg-orange-600 disabled:opacity-50"
              >
                {busy === picker.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Upload new photo
              </button>
              <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold">
                {[['all', 'All'], ['upload', 'Uploaded'], ['product', 'Product photos']].map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(k)}
                    className={`px-3 py-2 ${filter === k ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 min-w-[140px]">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto">
              {shown.length === 0 ? (
                <p className="text-center text-sm text-gray-500 py-12">
                  No photos here yet. Use &quot;Upload new photo&quot; to add one.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 sm:gap-3">
                  {shown.map((item) => {
                    const current = item.url === picker.url;
                    return (
                      <div key={item.url} className="relative">
                        <button
                          type="button"
                          disabled={!!busy}
                          onClick={() => saveSlot(picker, { url: item.url })}
                          className={`relative block w-full rounded-lg overflow-hidden bg-gray-100 border-2 transition-colors disabled:opacity-60 ${
                            current ? 'border-orange-500' : 'border-transparent hover:border-gray-300'
                          }`}
                          style={{ aspectRatio: '4 / 5' }}
                          title={item.name}
                        >
                          <img src={item.url} alt={item.name} className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                          <span className="absolute inset-x-0 bottom-0 px-1.5 pt-5 pb-1.5 text-[10px] leading-tight text-white text-left bg-gradient-to-t from-black/80 to-transparent truncate">
                            {item.name}
                          </span>
                          {current && (
                            <span className="absolute left-1.5 top-1.5 w-5 h-5 rounded-full bg-orange-500 text-white flex items-center justify-center">
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                        {item.source === 'upload' && item.id && (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => deleteLibraryItem(item)}
                            className="absolute right-1.5 top-1.5 p-1.5 rounded-md bg-white/90 text-gray-600 hover:text-red-600 shadow-sm disabled:opacity-50"
                            aria-label="Delete uploaded photo"
                          >
                            {busy === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SectionImages;

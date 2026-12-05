import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Loader2, X, CheckCircle2, AlertCircle, Info, MessageCircle, Mail, Send, Instagram, Inbox } from 'lucide-react';

export const cx = (...c) => c.filter(Boolean).join(' ');

// ── Buttons ─────────────────────────────────────────────────────────────────
const VARIANTS = {
  primary: 'bg-orange-500 text-white hover:bg-orange-600 shadow-sm shadow-orange-500/20',
  dark: 'bg-gray-900 text-white hover:bg-gray-800',
  secondary: 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 hover:border-gray-300',
  ghost: 'text-gray-600 hover:bg-gray-100',
  danger: 'bg-white text-red-600 border border-red-200 hover:bg-red-50',
};
export const Button = ({ variant = 'primary', size = 'md', loading, icon: Icon, children, className, ...props }) => (
  <button
    {...props}
    disabled={loading || props.disabled}
    className={cx(
      'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-60',
      size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm',
      VARIANTS[variant],
      className
    )}
  >
    {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
    {children}
  </button>
);

// ── Layout primitives ───────────────────────────────────────────────────────
export const Card = ({ className, children, ...p }) => (
  <div className={cx('card', className)} {...p}>
    {children}
  </div>
);

export const PageHeader = ({ title, subtitle, actions, icon: Icon }) => (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="flex items-start gap-3">
      {Icon && (
        <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-500">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-gray-500">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export const Spinner = ({ className }) => <Loader2 className={cx('h-5 w-5 animate-spin text-orange-500', className)} />;

export const PageLoader = () => (
  <div className="flex h-64 items-center justify-center">
    <Spinner className="h-7 w-7" />
  </div>
);

export const EmptyState = ({ icon: Icon = Inbox, title, children, action }) => (
  <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
      <Icon className="h-6 w-6" />
    </div>
    <p className="font-semibold text-gray-800">{title}</p>
    {children && <p className="mt-1 max-w-md text-sm text-gray-500">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorBox = ({ error, onRetry }) => (
  <Card className="flex items-center gap-3 border-red-100 bg-red-50/50 p-4 text-sm text-red-700">
    <AlertCircle className="h-5 w-5 shrink-0" />
    <span className="flex-1">{error?.message || String(error)}</span>
    {onRetry && (
      <Button size="sm" variant="secondary" onClick={onRetry}>
        Retry
      </Button>
    )}
  </Card>
);

// ── Badges ──────────────────────────────────────────────────────────────────
const TONES = {
  gray: 'bg-gray-100 text-gray-600',
  green: 'bg-emerald-50 text-emerald-700',
  orange: 'bg-orange-50 text-orange-700',
  blue: 'bg-sky-50 text-sky-700',
  red: 'bg-red-50 text-red-700',
  purple: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700',
};
export const Badge = ({ tone = 'gray', children, className }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', TONES[tone], className)}>
    {children}
  </span>
);

const STATUS_TONE = {
  sent: 'green', published: 'green', confirmed: 'green', won: 'green', converted: 'green', ok: 'green',
  simulated: 'purple', scheduled: 'blue', sending: 'blue', publishing: 'blue', contacted: 'blue', quoted: 'amber',
  pending: 'amber', draft: 'gray', new: 'orange', skipped: 'gray', deferred: 'gray', ignored: 'gray', no_response: 'amber',
  failed: 'red', error: 'red', cancelled: 'red', lost: 'red',
};
const STATUS_LABEL = { no_response: 'no response', simulated: 'simulated (test)' };
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || 'gray'}>{STATUS_LABEL[status] || status}</Badge>;

const CHANNEL = {
  whatsapp: { icon: MessageCircle, cls: 'text-emerald-600 bg-emerald-50', label: 'WhatsApp' },
  email: { icon: Mail, cls: 'text-sky-600 bg-sky-50', label: 'Email' },
  telegram: { icon: Send, cls: 'text-blue-600 bg-blue-50', label: 'Telegram' },
  instagram: { icon: Instagram, cls: 'text-pink-600 bg-pink-50', label: 'Instagram' },
};
export const ChannelIcon = ({ channel, withLabel }) => {
  const c = CHANNEL[channel] || CHANNEL.email;
  const Icon = c.icon;
  return (
    <span className="inline-flex items-center gap-1.5" title={c.label}>
      <span className={cx('inline-flex h-7 w-7 items-center justify-center rounded-lg', c.cls)}>
        <Icon className="h-3.5 w-3.5" />
      </span>
      {withLabel && <span className="text-xs font-medium text-gray-600">{c.label}</span>}
    </span>
  );
};

// ── Form controls ───────────────────────────────────────────────────────────
export const Toggle = ({ checked, onChange, disabled, size = 'md' }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cx(
      'relative inline-flex shrink-0 items-center rounded-full transition disabled:opacity-50',
      size === 'sm' ? 'h-5 w-9' : 'h-6 w-11',
      checked ? 'bg-orange-500' : 'bg-gray-200'
    )}
  >
    <span
      className={cx(
        'inline-block transform rounded-full bg-white shadow transition',
        size === 'sm' ? 'h-4 w-4' : 'h-5 w-5',
        checked ? (size === 'sm' ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0.5'
      )}
    />
  </button>
);

export const Field = ({ label, help, children, className }) => (
  <label className={cx('block', className)}>
    {label && <span className="label">{label}</span>}
    {children}
    {help && <span className="mt-1.5 block text-xs leading-relaxed text-gray-400">{help}</span>}
  </label>
);

export const Select = ({ options, className, ...p }) => (
  <select {...p} className={cx('input pr-8', className)}>
    {options.map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    ))}
  </select>
);

export const Tabs = ({ tabs, value, onChange }) => (
  <div className="mb-5 inline-flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1">
    {tabs.map((t) => (
      <button
        key={t.value}
        onClick={() => onChange(t.value)}
        className={cx(
          'rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
          value === t.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
        )}
      >
        {t.label}
        {t.count != null && <span className="ml-1.5 text-xs text-gray-400">{t.count}</span>}
      </button>
    ))}
  </div>
);

// ── Modal ───────────────────────────────────────────────────────────────────
export const Modal = ({ open, onClose, title, children, footer, wide }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-gray-950/50 p-4 backdrop-blur-sm sm:items-center" onMouseDown={onClose}>
      <div className={cx('w-full rounded-2xl bg-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h3 className="text-base font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-5 scrollbar-thin">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
};

// ── Stat tile ───────────────────────────────────────────────────────────────
export const Stat = ({ label, value, sub, icon: Icon, tone = 'orange' }) => {
  const tones = {
    orange: 'bg-orange-50 text-orange-500',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-sky-50 text-sky-600',
    purple: 'bg-violet-50 text-violet-600',
  };
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-gray-500">{label}</p>
        {Icon && (
          <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', tones[tone])}>
            <Icon className="h-4.5 w-4.5" size={18} />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-gray-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-500">{sub}</p>}
    </Card>
  );
};

// ── Toasts ──────────────────────────────────────────────────────────────────
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export const ToastProvider = ({ children }) => {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), type === 'error' ? 6000 : 3500);
  }, []);
  const icons = { success: CheckCircle2, error: AlertCircle, info: Info };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-80 flex-col gap-2">
        {items.map((t) => {
          const Icon = icons[t.type] || Info;
          return (
            <div
              key={t.id}
              className={cx(
                'animate-toast pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white px-4 py-3 text-sm font-medium shadow-lg',
                t.type === 'error' ? 'border-red-100 text-red-700' : 'border-gray-100 text-gray-800'
              )}
            >
              <Icon className={cx('mt-0.5 h-4 w-4 shrink-0', t.type === 'error' ? 'text-red-500' : t.type === 'info' ? 'text-sky-500' : 'text-emerald-500')} />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
};

// ── Data hook ───────────────────────────────────────────────────────────────
export const useAsync = (fn, deps = []) => {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const run = useCallback(async ({ silent } = {}) => {
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    run();
  }, [run]);
  return { ...state, reload: run };
};

/** Run an action with toast feedback. */
export const useAction = () => {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const run = useCallback(
    async (key, fn, successMsg) => {
      setBusy(key);
      try {
        const r = await fn();
        if (successMsg) toast(typeof successMsg === 'function' ? successMsg(r) : successMsg);
        return r;
      } catch (err) {
        toast(err.message, 'error');
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [toast]
  );
  return { busy, run };
};

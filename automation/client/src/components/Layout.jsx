import React, { useState } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Workflow, Megaphone, Instagram, Briefcase, ShieldCheck, Sparkles, Activity, Plug, Zap,
  FlaskConical, LogOut, Menu, X, Inbox, TrendingUp,
} from 'lucide-react';
import { cx } from './ui';
import { isEmbedded, session } from '../api';
import { useAppState } from '../state';

export const NAV = [
  { group: 'Overview', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    group: 'Grow sales',
    items: [
      { to: '/automations', label: 'Automations', icon: Workflow },
      { to: '/campaigns', label: 'Campaigns', icon: Megaphone },
      { to: '/instagram', label: 'Instagram', icon: Instagram },
      { to: '/trends', label: 'Trends', icon: TrendingUp },
      { to: '/leads', label: 'Bulk Leads', icon: Briefcase },
      { to: '/cod', label: 'COD Checks', icon: ShieldCheck },
    ],
  },
  { group: 'Customers', items: [{ to: '/inbox', label: 'Support Inbox', icon: Inbox }] },
  { group: 'AI', items: [{ to: '/ai', label: 'AI Studio', icon: Sparkles }] },
  {
    group: 'System',
    items: [
      { to: '/activity', label: 'Activity Log', icon: Activity },
      { to: '/integrations', label: 'Integrations', icon: Plug },
    ],
  },
];

const Brand = () => (
  <div className="flex items-center gap-2.5">
    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 shadow-lg shadow-orange-500/30">
      <Zap className="h-5 w-5 text-white" fill="white" />
    </div>
    <div>
      <p className="text-[15px] font-bold leading-tight text-white">Autopilot</p>
      <p className="text-[11px] text-gray-500">by InkDapper</p>
    </div>
  </div>
);

const DryRunBanner = () => {
  const { dryRun } = useAppState();
  if (!dryRun) return null;
  return (
    <div className="flex items-center gap-2 border-b border-violet-100 bg-violet-50 px-4 py-2 text-xs text-violet-800 lg:px-6">
      <FlaskConical className="h-3.5 w-3.5 shrink-0" />
      <span>
        <b>Test mode is on</b> — customer messages are simulated and logged, nothing is really sent.
      </span>
      <Link to="/integrations" className="ml-auto shrink-0 font-semibold underline underline-offset-2">
        Go live
      </Link>
    </div>
  );
};

const signOut = () => {
  session.clear();
  window.dispatchEvent(new Event('autopilot:logout'));
};

/** Inside the admin iframe: compact top tabs (the admin already has a sidebar). */
const EmbeddedLayout = () => (
  <div className="flex min-h-screen flex-col">
    <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/90 backdrop-blur">
      <div className="flex items-center gap-3 px-4 pt-3 lg:px-6">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-500">
            <Zap className="h-4 w-4 text-white" fill="white" />
          </div>
          <span className="text-sm font-bold">Autopilot</span>
        </div>
        <span className="ml-auto hidden text-xs text-gray-400 sm:block">AI growth automation for your store</span>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2 pt-2 scrollbar-thin lg:px-5">
        {NAV.flatMap((g) => g.items).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx(
                'flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition',
                isActive ? 'bg-orange-50 text-orange-600' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800'
              )
            }
          >
            <Icon className="h-4 w-4" /> {label}
          </NavLink>
        ))}
      </nav>
    </header>
    <DryRunBanner />
    <main className="flex-1 p-4 lg:p-6">
      <Outlet />
    </main>
  </div>
);

const SidebarLayout = () => {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  React.useEffect(() => setOpen(false), [loc.pathname]);

  return (
    <div className="flex h-screen overflow-hidden">
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={cx(
          'fixed left-0 top-0 z-50 flex h-full w-60 flex-col bg-gray-950 transition-transform lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <Brand />
          <button className="rounded-lg p-1 text-gray-500 hover:text-white lg:hidden" onClick={() => setOpen(false)}>
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4 scrollbar-thin">
          {NAV.map((g) => (
            <div key={g.group}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-gray-600">{g.group}</p>
              <div className="space-y-0.5">
                {g.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition',
                        isActive ? 'border-orange-500/20 bg-orange-500/15 text-orange-400' : 'border-transparent text-gray-400 hover:bg-white/5 hover:text-white'
                      )
                    }
                  >
                    <Icon className="h-[18px] w-[18px]" /> {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-400 hover:bg-white/5 hover:text-white">
            <LogOut className="h-[18px] w-[18px]" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b border-gray-100 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100">
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-bold">Autopilot</span>
        </header>
        <DryRunBanner />
        <main className="flex-1 overflow-y-auto p-4 scrollbar-thin lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

const Layout = () => (isEmbedded ? <EmbeddedLayout /> : <SidebarLayout />);
export default Layout;

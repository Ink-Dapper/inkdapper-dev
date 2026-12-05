import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

const WHATSAPP_NUMBER = '919994005696';

// Configure the next drop date in frontend/.env as VITE_NEXT_DROP_DATE, e.g.
//   VITE_NEXT_DROP_DATE=2026-12-01T18:00:00+05:30
// If it is missing or already in the past, we show an evergreen "new drops"
// state instead of a broken or negative timer.
const getTarget = () => {
  const raw = import.meta.env.VITE_NEXT_DROP_DATE;
  if (!raw) return null;
  const t = new Date(raw).getTime();
  return Number.isFinite(t) ? t : null;
};

const pad = (n) => String(n).padStart(2, '0');

const DropCountdown = () => {
  const [target] = useState(getTarget);
  const [remaining, setRemaining] = useState(() => (target ? target - Date.now() : 0));

  useEffect(() => {
    if (!target) return;
    const id = setInterval(() => setRemaining(target - Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);

  const isLive = target && remaining > 0;

  let d = 0, h = 0, m = 0, s = 0;
  if (isLive) {
    const sec = Math.floor(remaining / 1000);
    d = Math.floor(sec / 86400);
    h = Math.floor((sec % 86400) / 3600);
    m = Math.floor((sec % 3600) / 60);
    s = sec % 60;
  }

  const whatsappText = encodeURIComponent('Hi Ink Dapper! Please notify me about the next drop.');

  return (
    <section className="py-10 md:py-14" style={{ background: '#0a0a0b' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl overflow-hidden relative px-6 py-9 md:px-10 md:py-12 text-center" style={{ background: 'linear-gradient(135deg, rgba(249,115,22,0.14), rgba(13,13,14,0.6))', border: '1px solid rgba(249,115,22,0.25)' }}>
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full blur-3xl opacity-20 pointer-events-none" style={{ background: 'radial-gradient(circle, #f97316, transparent)' }} />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-extrabold uppercase tracking-[0.18em] text-orange-300 mb-4" style={{ background: 'rgba(249,115,22,0.15)', border: '1px solid rgba(249,115,22,0.3)' }}>
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" /> Limited Drop
            </span>

            {isLive ? (
              <>
                <h2 className="ragged-title mb-5" style={{ fontSize: 'clamp(1.7rem,4.5vw,2.8rem)' }}>Next drop goes live in</h2>
                <div className="flex items-center justify-center gap-3 sm:gap-5 mb-7" style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {[{ v: d, l: 'Days' }, { v: h, l: 'Hrs' }, { v: m, l: 'Min' }, { v: s, l: 'Sec' }].map((u) => (
                    <div key={u.l} className="flex flex-col items-center">
                      <div className="rounded-xl px-3 py-2.5 sm:px-4 sm:py-3 min-w-[52px] sm:min-w-[64px]" style={{ background: 'rgba(0,0,0,0.35)', border: '1px solid rgba(249,115,22,0.3)' }}>
                        <span className="font-extrabold text-white" style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 'clamp(1.6rem,4vw,2.4rem)' }}>{pad(u.v)}</span>
                      </div>
                      <span className="text-[10px] uppercase tracking-widest text-slate-500 mt-1.5">{u.l}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2 className="ragged-title mb-3" style={{ fontSize: 'clamp(1.7rem,4.5vw,2.8rem)' }}>New drops every week</h2>
                <p className="text-slate-400 text-sm max-w-md mx-auto mb-7">Fresh oversized fits, acid wash tees and custom prints land regularly. Be the first to grab them.</p>
              </>
            )}

            <div className="flex items-center justify-center gap-3 flex-wrap">
              <Link to="/collection" className="ragged-solid-btn px-6 py-3 font-bold text-sm uppercase tracking-wide">Shop the latest</Link>
              <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`} target="_blank" rel="noopener noreferrer" className="px-6 py-3 rounded-xl font-bold text-sm uppercase tracking-wide border border-orange-500/30 text-orange-400 hover:bg-orange-500/10 transition-all duration-200">
                Notify me
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DropCountdown;

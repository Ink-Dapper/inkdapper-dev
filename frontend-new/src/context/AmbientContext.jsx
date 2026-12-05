import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const AmbientContext = createContext(null);
export const useAmbient = () => useContext(AmbientContext);

const LS = 'ink_amb_v1';

export const PHASE_META = {
  dawn:    { hi: 'Good morning',   sub: 'Daybreak',      icon: 'sunrise', spin: false },
  morning: { hi: 'Good morning',   sub: 'Morning light', icon: 'sun',     spin: true  },
  noon:    { hi: 'Good afternoon', sub: 'Midday',        icon: 'sun',     spin: true  },
  evening: { hi: 'Good evening',   sub: 'Golden hour',   icon: 'sunrise', spin: false },
  night:   { hi: 'Good night',     sub: 'After dark',    icon: 'moon',    spin: false },
};
export const WX_LABEL = { clear: 'Clear skies', clouds: 'Cloudy', rain: 'Rain', mist: 'Misty' };

function phaseFor(h) {
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 12) return 'morning';
  if (h >= 12 && h < 16) return 'noon';
  if (h >= 16 && h < 19) return 'evening';
  return 'night';
}
// India-ish seasons by month index 0-11
function seasonFor(m) {
  if (m >= 11 || m <= 1) return 'Winter';
  if (m <= 4) return 'Summer';
  if (m <= 8) return 'Monsoon';
  return 'Festive';
}
function defaultWx(season, phase) {
  if (season === 'Monsoon') return 'rain';
  if (season === 'Winter') return (phase === 'night' || phase === 'dawn') ? 'mist' : 'clear';
  if (season === 'Summer') return 'clear';
  return 'clouds';
}
function autoVals() {
  const d = new Date(), ph = phaseFor(d.getHours()), se = seasonFor(d.getMonth());
  return { phase: ph, season: se, weather: defaultWx(se, ph) };
}
function load() {
  try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; }
}
function save(o) {
  try { localStorage.setItem(LS, JSON.stringify(o)); } catch { /* ignore */ }
}

export default function AmbientProvider({ children }) {
  const [state, setState] = useState(() => {
    const s = load();
    if (s.auto === undefined) s.auto = true;
    return s;
  });
  const [tick, setTick] = useState(0); // re-evaluate clock periodically

  const effective = useMemo(() => {
    const a = autoVals();
    if (state.auto) return { phase: a.phase, weather: a.weather, season: a.season };
    return { phase: state.phase || a.phase, weather: state.weather || a.weather, season: a.season };
    // tick forces recompute while on auto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, tick]);

  // apply data attributes on the document root
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-phase', effective.phase);
    root.setAttribute('data-weather', effective.weather);
  }, [effective.phase, effective.weather]);

  // refresh clock-based vibe every 2 min while in auto
  useEffect(() => {
    if (!state.auto) return;
    const id = setInterval(() => setTick(t => t + 1), 120000);
    return () => clearInterval(id);
  }, [state.auto]);

  const setPhase = useCallback((phase) => {
    setState(prev => {
      if (prev.auto) return prev;
      const next = { ...prev, phase, weather: prev.weather || autoVals().weather };
      save(next); return next;
    });
  }, []);
  const setWeather = useCallback((weather) => {
    setState(prev => {
      if (prev.auto) return prev;
      const next = { ...prev, weather, phase: prev.phase || autoVals().phase };
      save(next); return next;
    });
  }, []);
  const setAuto = useCallback((auto) => {
    setState(prev => {
      const a = autoVals();
      const next = { ...prev, auto };
      if (!auto) { if (!next.phase) next.phase = a.phase; if (!next.weather) next.weather = a.weather; }
      save(next); return next;
    });
  }, []);

  const value = useMemo(() => ({
    phase: effective.phase, weather: effective.weather, season: effective.season,
    auto: !!state.auto, setPhase, setWeather, setAuto,
  }), [effective, state.auto, setPhase, setWeather, setAuto]);

  return <AmbientContext.Provider value={value}>{children}</AmbientContext.Provider>;
}

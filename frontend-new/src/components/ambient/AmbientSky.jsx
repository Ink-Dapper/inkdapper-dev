import { useMemo } from 'react';

/**
 * Adaptive sky + weather layers. Drop inside a position:relative;overflow:hidden
 * host (e.g. the Hero). Visibility of each layer is driven by the
 * data-phase / data-weather attributes AmbientProvider sets on <html>, via ambient.css.
 * Purely decorative, pointer-events:none, GPU/CSS-only (no JS animation loop).
 */
export default function AmbientSky() {
  // generate a static starfield once (box-shadow list)
  const starShadow = useMemo(() => {
    const s = [];
    for (let i = 0; i < 46; i++) {
      s.push(`${(Math.random() * 1440) | 0}px ${(Math.random() * 560) | 0}px rgba(255,255,255,${(0.4 + Math.random() * 0.6).toFixed(2)})`);
    }
    return s.join(',');
  }, []);

  return (
    <div className="amb-layer" aria-hidden="true">
      <div className="amb-sky" />
      <div className="amb-wx">
        <div className="amb-stars"><i style={{ '--amb-stars': starShadow }} /></div>
        <div className="amb-rays" />
        <div className="amb-cloud c1" />
        <div className="amb-cloud c2" />
        <div className="amb-rain" />
        <div className="amb-mist" />
      </div>
    </div>
  );
}

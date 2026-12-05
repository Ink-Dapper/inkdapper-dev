import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ShopContext } from '../context/ShopContext';
import { storageUrl } from '../utils/storageUrl';
import Shell from './Shell';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad2 = (n) => String(n).padStart(2, '0');

const ANAT = [
  { i: '01 — NECK', b: 'Ribbed collar', p: 'Holds its shape after wash number thirty.', cls: 'l c1' },
  { i: '02 — SHOULDER', b: 'Drop shoulder cut', p: 'Sits wide and relaxed. The oversized look, done right.', cls: 'r c2' },
  { i: '03 — PRINT', b: 'DTF that stays', p: 'Your line or art. Sharp colour, no cracking.', cls: 'l c3' },
  { i: '04 — FABRIC', b: 'Heavy cotton', p: 'Thick enough to drape, soft enough for all day.', cls: 'r c4' },
];

const PROCESS = [
  { n: '01', c: '#ff5a1f', h: 'Pick or design', p: 'Choose a drop, type your own line or describe it to the AI Designer.' },
  { n: '02', c: '#ff2e55', h: 'We print it', p: 'DTF print, sharp colour, pressed onto heavy cotton.' },
  { n: '03', c: '#6fbfff', h: 'Checked by hand', p: 'Every tee is looked over before it goes in the bag.' },
  { n: '04', c: '#e9b060', h: 'To your door', p: 'Packed, shipped and tracked from your Orders page.' },
];

const REVIEWS = [
  { q: 'Fabric is thick. Fit is exactly oversized.', who: 'Maroon plain · Size L' },
  { q: 'Custom print came out sharper than my file.', who: 'Custom print · Size M' },
  { q: "Three washes in. Colour hasn't moved.", who: 'Mustard plain · Size XL' },
  { q: 'Ordered for the whole college fest team.', who: 'Bulk order · 40 tees' },
  { q: 'Drop shoulder sits just right. Ordering the beige next.', who: 'Beige plain · Size L' },
];

const MANI = [
  { t: "We don't do loud logos. We do heavy cotton, washed colour and prints that " },
  { t: 'stay.', hot: true },
  { t: ' Wear it to college, to the shoot, to the 2 a.m. chai run. Or type your own line and ' },
  { t: 'we print it.', hot: true },
];

export default function RedesignHome() {
  const { products, currency, navigate, reviewList } = useContext(ShopContext);

  const drops = useMemo(
    () => (products || []).filter((p) => p?.image?.[0]).slice(0, 6),
    [products]
  );
  const n = drops.length || 1;

  const startPrice = useMemo(() => {
    const prices = (products || []).map((p) => Number(p.price)).filter((x) => x > 0);
    return prices.length ? Math.min(...prices) : 699;
  }, [products]);

  const img = (p) => (p?.image?.[0] ? storageUrl(p.image[0]) : '');
  const nm = (p) => p?.name || 'Ink Dapper tee';
  const openProduct = (p) => { if (p?.slug) { navigate(`/product/${p.slug}`); window.scrollTo(0, 0); } };

  /* ---------- hero carousel ---------- */
  const [hi, setHi] = useState(0);
  const heroTimer = useRef(null);
  const teeRef = useRef(null);
  const wordRef = useRef(null);
  const startHero = () => {
    clearInterval(heroTimer.current);
    if (drops.length > 1) heroTimer.current = setInterval(() => setHi((v) => (v + 1) % drops.length), 5600);
  };
  useEffect(() => { startHero(); return () => clearInterval(heroTimer.current); }, [drops.length]);
  const goHero = (idx) => { setHi(((idx % n) + n) % n); startHero(); };

  // swap + word animation on hero index change
  useEffect(() => {
    const t = teeRef.current, w = wordRef.current;
    if (t) { t.classList.add('sw'); requestAnimationFrame(() => requestAnimationFrame(() => t.classList.remove('sw'))); }
    if (w) { w.classList.remove('in'); requestAnimationFrame(() => requestAnimationFrame(() => w.classList.add('in'))); }
  }, [hi]);

  const hero = drops[hi] || null;

  /* ---------- orbit rack ---------- */
  const orbitRef = useRef(null);
  const [rot, setRot] = useState(0);
  const step = 360 / n;
  const activeOrbit = ((Math.round(-rot / step) % n) + n) % n;
  useEffect(() => {
    const el = orbitRef.current; if (!el) return;
    let down = false, sx = 0, sr = 0;
    const d = (e) => { down = true; sx = (e.touches ? e.touches[0].clientX : e.clientX); sr = rot; };
    const m = (e) => { if (!down) return; const x = (e.touches ? e.touches[0].clientX : e.clientX); setRot(sr + (x - sx) * 0.4); };
    const u = () => { if (!down) return; down = false; setRot((r) => Math.round(r / step) * step); };
    el.addEventListener('mousedown', d); window.addEventListener('mousemove', m); window.addEventListener('mouseup', u);
    el.addEventListener('touchstart', d, { passive: true }); window.addEventListener('touchmove', m, { passive: true }); window.addEventListener('touchend', u);
    return () => { el.removeEventListener('mousedown', d); window.removeEventListener('mousemove', m); window.removeEventListener('mouseup', u); el.removeEventListener('touchstart', d); window.removeEventListener('touchmove', m); window.removeEventListener('touchend', u); };
  }, [rot, step]);

  /* ---------- reviews slider ---------- */
  const rvtRef = useRef(null);
  const [rv, setRv] = useState(0);
  const rvImg = (i) => img(drops[i % Math.max(drops.length, 1)]);
  const moveRv = (dir) => {
    const track = rvtRef.current; if (!track) return;
    const cards = track.children; if (!cards.length) return;
    const max = cards.length - 1;
    const next = clamp(rv + dir, 0, max);
    setRv(next);
  };
  useEffect(() => {
    const track = rvtRef.current; if (!track || !track.children.length) return;
    const card = track.children[0];
    const w = card.getBoundingClientRect().width + 12;
    track.style.transform = `translate3d(${-rv * w}px,0,0)`;
    const bar = track.parentElement.parentElement.querySelector('.rv-p i');
    if (bar) bar.style.transform = `scaleX(${(rv + 1) / track.children.length})`;
  }, [rv]);

  /* ---------- scroll-driven: anatomy pin, process track, manifesto ---------- */
  const anatRef = useRef(null);
  const procRef = useRef(null);
  const maniRef = useRef(null);
  const statsRef = useRef(null);
  const [anatStep, setAnatStep] = useState(0);
  const [anatProg, setAnatProg] = useState(0);
  const [litWords, setLitWords] = useState(0);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const vh = window.innerHeight;
        // anatomy
        const a = anatRef.current;
        if (a) {
          const r = a.getBoundingClientRect();
          const total = r.height - vh;
          const p = clamp(-r.top / (total || 1), 0, 1);
          setAnatProg(p);
          setAnatStep(clamp(Math.floor(p * 4), 0, 3));
        }
        // process horizontal
        const pr = procRef.current;
        if (pr) {
          const r = pr.getBoundingClientRect();
          const total = r.height - vh;
          const p = clamp(-r.top / (total || 1), 0, 1);
          const track = pr.querySelector('.ptrack');
          const prog = pr.querySelector('.pprog i');
          if (track) {
            const dist = track.scrollWidth - window.innerWidth + 24;
            track.style.transform = `translate3d(${-p * Math.max(dist, 0)}px,0,0)`;
          }
          if (prog) prog.style.transform = `scaleX(${p})`;
        }
        // manifesto word lighting
        const m = maniRef.current;
        if (m) {
          const r = m.getBoundingClientRect();
          const p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.3), 0, 1);
          setLitWords(Math.round(p * (MANI.length)));
        }
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);

  /* ---------- counters ---------- */
  useEffect(() => {
    const el = statsRef.current; if (!el) return;
    let done = false;
    const run = () => {
      if (done) return; done = true;
      el.querySelectorAll('b[data-count]').forEach((b) => {
        const to = Number(b.dataset.count), pre = b.dataset.pre || '', suf = b.dataset.suf || '';
        const t0 = performance.now(), dur = 1100;
        const tickc = (t) => { const k = clamp((t - t0) / dur, 0, 1); const e = 1 - Math.pow(1 - k, 3); b.textContent = pre + Math.round(to * e) + suf; if (k < 1) requestAnimationFrame(tickc); };
        requestAnimationFrame(tickc);
      });
    };
    const io = new IntersectionObserver((ents) => ents.forEach((e) => e.isIntersecting && run()), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [startPrice]);

  // anatomy cream radius + scan
  const creamR = `${(6 + anatProg * 150).toFixed(1)}%`;
  const scanTop = `${(anatProg * 100).toFixed(1)}%`;

  return (
    <Shell active="home">
      <main className="page on" data-page="home">

        {/* ===== HERO ===== */}
        <section className="hero" id="hero">
          <div className="hbg" id="hbg" />
          <div className="corner tl">Drop <b>{pad2(hi + 1)}</b> / {pad2(n)}<br />Made in India</div>
          <div className="corner tr">Streetwear · 2026<br />Printed &amp; shipped</div>

          <div className="teebox"><div className="tilt">
            <div className="ring" /><div className="ring r2" />
            {hero ? <img ref={teeRef} src={img(hero)} alt={nm(hero)} /> : <div style={{ width: '100%', height: '100%' }} />}
          </div></div>

          <div className="wserif">deep and loud</div>
          <div className="word" ref={wordRef}>
            <span style={{ fontSize: 'clamp(40px,14vw,190px)' }}>{(nm(hero).split(' ')[0] || 'INK').toUpperCase()}</span>
          </div>

          <div className="hinfo">
            <div>
              <div className="idx">{pad2(hi + 1)}</div>
              <h1>{nm(hero)}</h1>
              <p>{hero?.subCategory ? '' : ''}Plain, heavy, drop shoulder. Printed in India.</p>
            </div>
            <button className="btn" onClick={() => openProduct(hero)}>Shop the drop →</button>
          </div>

          <div className="hcard glass">
            <svg viewBox="0 0 130 70"><path d="M130 10 L70 10 L10 62" /><circle cx="10" cy="62" r="4" fill="#fff" /></svg>
            <h3>{nm(hero)}</h3>
            <ul>
              <li>Fit <b>OVERSIZED</b></li>
              <li>Shoulder <b>DROP</b></li>
              <li>Style <b>PLAIN</b></li>
            </ul>
            <div className="pr"><span>{currency}{hero?.price ?? startPrice}</span><span className="mono" style={{ color: 'var(--mute)' }}>S–XXL</span></div>
          </div>

          <div className="dial">
            <button className="ar" aria-label="Previous" onClick={() => goHero(hi - 1)}>←</button>
            <div className="dots">{drops.map((_, i) => <i key={i} className={i === hi ? 'on' : i < hi ? 'done' : ''} />)}</div>
            <button className="ar" aria-label="Next" onClick={() => goHero(hi + 1)}>→</button>
          </div>
        </section>

        {/* ===== MARQUEE ===== */}
        <div className="mq"><div>
          {['Heavy cotton', 'oversized', 'Drop shoulder', 'printed in India', 'Custom prints', 'your line', 'Acid wash', 'six colours',
            'Heavy cotton', 'oversized', 'Drop shoulder', 'printed in India', 'Custom prints', 'your line', 'Acid wash', 'six colours'].map((w, i) => <span key={i}>{w}</span>)}
        </div></div>

        {/* ===== MANIFESTO + STATS ===== */}
        <section className="sec gx">
          <span className="tag" data-r>Manifesto</span>
          <p className="mani" ref={maniRef} style={{ marginTop: 22 }}>
            {MANI.map((w, i) => (
              <span key={i} className={`${w.hot ? 'hot hw' : ''} ${i < litWords ? 'lit' : ''}`}>{w.t}</span>
            ))}
          </p>
          <div className="stats" ref={statsRef}>
            <div><b data-count={startPrice} data-pre={currency}>{currency}0</b><small>Starting price</small></div>
            <div><b data-count="6">0</b><small>Plain colours</small></div>
            <div><b data-count="7" data-suf=" day">0</b><small>Easy returns</small></div>
            <div><b data-count="100" data-suf="%">0</b><small>Custom prints</small></div>
          </div>
        </section>

        {/* ===== ANATOMY (pinned) ===== */}
        <section className="anat" ref={anatRef} data-s={anatStep >= 3 ? '2' : '1'}>
          <div className="pin">
            <div className="cream" style={{ clipPath: `circle(${creamR} at 50% 54%)` }} />
            <div className="atee">
              {hero && <img src={img(hero)} alt="" style={{ width: '100%', height: '100%' }} />}
              <div className="scan" style={{ top: scanTop }} />
            </div>
            <div className="blend">
              <div className="anat-h">
                <span className="mono">Scroll · Anatomy of a tee</span>
                <h2 className="h2" style={{ marginTop: 12 }}>Built slow.<br />Worn hard.</h2>
              </div>
              <div className="anat-n"><span>{pad2(anatStep + 1)}</span><small> / 04</small></div>
              {ANAT.map((c, i) => (
                <div key={i} className={`co ${c.cls} ${i <= anatStep ? 'on' : ''} ${i === anatStep ? 'cur' : ''}`}>
                  <i>{c.i}</i><b>{c.b}</b><p>{c.p}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ===== ORBIT RACK ===== */}
        <section className="sec gx" style={{ overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20, flexWrap: 'wrap' }}>
            <div>
              <span className="tag" data-r>The drop</span>
              <h2 className="h2" data-r="2" style={{ marginTop: 14 }}>Spin the <span className="serif">rack.</span></h2>
            </div>
            <p data-r="3" style={{ color: 'var(--mute)', maxWidth: 320 }}>Drag, swipe or use the arrows. The one in front is the one you're shopping.</p>
          </div>
          <div className="orbit" ref={orbitRef}>
            <div className="opath" />
            <button className="oar p" aria-label="Previous" onClick={() => setRot((r) => r + step)}>←</button>
            <button className="oar n" aria-label="Next" onClick={() => setRot((r) => r - step)}>→</button>
            {drops.map((p, i) => {
              const ang = ((i * step + rot) * Math.PI) / 180;
              const x = Math.sin(ang), z = Math.cos(ang);
              const s = 0.58 + ((z + 1) / 2) * 0.46;
              const op = 0.28 + ((z + 1) / 2) * 0.72;
              return (
                <div key={p._id || i} className="oi" onClick={() => z > 0.6 && openProduct(p)}
                  style={{ transform: `translate(-50%,-50%) translateX(${(x * 34).toFixed(2)}vw) scale(${s.toFixed(3)})`, opacity: op, zIndex: Math.round((z + 1) * 100), transition: 'transform .5s cubic-bezier(.2,.7,.2,1),opacity .5s' }}>
                  <img src={img(p)} alt={nm(p)} />
                </div>
              );
            })}
            <div className="olabel">
              <span className="mono" style={{ color: 'var(--mute)' }}>Drop {pad2(activeOrbit + 1)}</span>
              <h3>{nm(drops[activeOrbit]).toUpperCase()}</h3>
              <button className="btn" style={{ height: 44, marginTop: 10 }} onClick={() => openProduct(drops[activeOrbit])}>View · {currency}{drops[activeOrbit]?.price ?? startPrice}</button>
            </div>
          </div>
        </section>

        {/* ===== BENTO ===== */}
        <section className="sec gx bsec" style={{ paddingTop: 0 }}>
          <span className="tag" data-r>Start anywhere</span>
          <h2 className="h2" data-r="2" style={{ marginTop: 14 }}>Four ways <span className="serif">in.</span></h2>
          <div className="bento" data-r="3">
            <button className="bt a" onClick={() => openProduct(drops[0])}>
              <div><span className="mono" style={{ color: 'var(--mute)' }}>Plain · {currency}{startPrice}</span><h3 style={{ marginTop: 10 }}>{(nm(drops[0]).split(' ')[0] || 'Black')}<br />oversized</h3><p>Plain, heavy, drop shoulder.</p></div>
              <span className="go">→</span>
              {drops[0] && <img src={img(drops[0])} alt="" loading="lazy" />}
            </button>
            <button className="bt b" onClick={() => { navigate('/ai-designer'); window.scrollTo(0, 0); }}>
              <div><h3>AI Design</h3><p>Describe it. See it on the tee.</p><div className="typer"><span>tiger in neon rain, chennai streets</span></div></div>
              <span className="go">→</span>
            </button>
            <button className="bt c" onClick={() => { navigate('/custom'); window.scrollTo(0, 0); }}>
              <div><h3>Your line</h3><p>Type it, we print it.</p></div><span className="go">→</span>
            </button>
            <button className="bt d" onClick={() => { navigate('/bulk'); window.scrollTo(0, 0); }}>
              <div><h3>Bulk orders</h3><p>College fests, teams, brands.</p></div><span className="go">→</span>
            </button>
          </div>
        </section>

        {/* ===== PROCESS (horizontal pin) ===== */}
        <section className="proc" ref={procRef}>
          <div className="ppin">
            <div className="phd gx">
              <div><span className="tag">How it reaches you</span><h2 className="h2" style={{ marginTop: 12 }}>From idea <span className="serif">to doorstep.</span></h2></div>
              <span className="mono" style={{ color: 'var(--mute)' }}>Keep scrolling →</span>
            </div>
            <div className="ptrack">
              {PROCESS.map((c, i) => (
                <article className="pc" key={i} style={{ '--c': c.c }}>
                  <b>{c.n}</b><div><h3>{c.h}</h3><p>{c.p}</p></div>
                  {drops[i] && <img src={img(drops[i])} alt="" loading="lazy" />}
                </article>
              ))}
            </div>
            <div className="pprog gx"><div><i /></div></div>
          </div>
        </section>

        {/* ===== REVIEWS ===== */}
        <section className="sec gx rvs">
          <div className="rv-h">
            <div><span className="tag" data-r>Worn by</span><h2 className="h2" data-r="2" style={{ marginTop: 14 }}>Real fits. <span className="serif">Real words.</span></h2></div>
            <div className="rv-s" data-r="3"><b>4.9</b><div><i className="sr">★★★★★</i><small>Sample rating <span className="ph">placeholder</span></small></div></div>
          </div>
          <div className="rv-r"><div className="rv-t" ref={rvtRef}>
            {REVIEWS.map((r, i) => (
              <article className="rvc" key={i}>
                <div className="tp"><i className="sr">★★★★★</i><span>Sample review</span></div>
                <p>&ldquo;{r.q}&rdquo;</p>
                <div className="bt2">{rvImg(i) ? <img src={rvImg(i)} alt="" loading="lazy" /> : <span />}<div><b>{r.who}</b><small>Real reviews load from your site</small></div></div>
              </article>
            ))}
          </div></div>
          <div className="rv-n"><div className="rv-p"><i /></div>
            <button aria-label="Previous reviews" onClick={() => moveRv(-1)}>←</button>
            <button aria-label="Next reviews" onClick={() => moveRv(1)}>→</button>
          </div>
        </section>

        {/* ===== CTA ===== */}
        <section className="sec gx cta">
          <span className="tag" data-r>Your move</span>
          <div className="big" data-r="2" style={{ margin: '22px 0 30px' }}>
            {'Drip again?'.split('').map((ch, i) => <span key={i}>{ch === ' ' ? ' ' : ch}</span>)}
          </div>
          <div data-r="3" style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => { navigate('/collection'); window.scrollTo(0, 0); }}>Shop all drops →</button>
            <button className="btn ghost" onClick={() => { navigate('/ai-designer'); window.scrollTo(0, 0); }}>Design your own</button>
          </div>
        </section>

      </main>
    </Shell>
  );
}

import { useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { assets } from '../assets/assets';
import { storageUrl } from '../utils/storageUrl';

/* Shared scroll/pointer FX for the redesign shell: progress bar, custom cursor,
   and [data-r] scroll-reveal via IntersectionObserver. Call once from Shell. */
export function useRedesignFx(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const bar = root.querySelector('#bar');
    const cur = root.querySelector('#cur');

    const onScroll = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const p = h > 0 ? window.scrollY / h : 0;
      if (bar) bar.style.transform = `scaleX(${p})`;
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    // custom cursor (fine pointers only)
    let raf = 0, tx = 0, ty = 0, cx = 0, cy = 0;
    const fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches;
    const onMove = (e) => { tx = e.clientX; ty = e.clientY; if (!raf) raf = requestAnimationFrame(tick); };
    const tick = () => { cx += (tx - cx) * 0.22; cy += (ty - cy) * 0.22; if (cur) cur.style.transform = `translate(${cx}px,${cy}px)`; raf = (Math.abs(tx - cx) > 0.4 || Math.abs(ty - cy) > 0.4) ? requestAnimationFrame(tick) : 0; };
    const over = (e) => { if (cur && e.target.closest('a,button,.card,.oi,.bt')) cur.classList.add('big'); };
    const out = (e) => { if (cur && e.target.closest('a,button,.card,.oi,.bt')) cur.classList.remove('big'); };
    if (fine) {
      window.addEventListener('mousemove', onMove, { passive: true });
      root.addEventListener('mouseover', over);
      root.addEventListener('mouseout', out);
    }

    // scroll reveal
    const io = new IntersectionObserver((ents) => {
      ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    root.querySelectorAll('[data-r]').forEach((el) => io.observe(el));

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('mousemove', onMove);
      root.removeEventListener('mouseover', over);
      root.removeEventListener('mouseout', out);
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [rootRef]);
}

const ICON = {
  bag: <svg viewBox="0 0 24 24"><path d="M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  heart: <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  user: <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>,
  home: <svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>,
  orders: <svg viewBox="0 0 24 24"><path d="M3 8l9-4 9 4-9 4zM3 8v8l9 4 9-4V8M12 12v8" /></svg>,
};

const NAV_LINKS = [
  { k: 'home', label: 'Home', to: '/' },
  { k: 'collection', label: 'Collection', to: '/collection' },
  { k: 'studio', label: 'AI Design', to: '/ai-designer' },
  { k: 'about', label: 'About', to: '/about' },
  { k: 'contact', label: 'Contact', to: '/contact' },
];

const MENU_LINKS = [
  { k: 'home', label: 'Home', em: 'The drop, the story, the rack', to: '/', i: '01' },
  { k: 'collection', label: 'Collection', em: 'Every tee, every colour', to: '/collection', i: '02' },
  { k: 'studio', label: 'AI Design', em: 'Describe it, see it on the tee', to: '/ai-designer', i: '03' },
  { k: 'about', label: 'About', em: 'Why we print the slow way', to: '/about', i: '04' },
  { k: 'contact', label: 'Contact', em: 'WhatsApp, email, bulk orders', to: '/contact', i: '05' },
];

/* Layout wrapper for every redesigned page. */
export default function Shell({ active = 'home', children }) {
  const rootRef = useRef(null);
  const navigate = useNavigate();
  const { products, getCartCount, wishlist } = useContext(ShopContext);
  const [menuOpen, setMenuOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);

  useRedesignFx(rootRef);

  const bagN = (getCartCount && getCartCount()) || 0;
  const wlN = Object.keys(wishlist || {}).length;

  const go = useCallback((to) => { setMenuOpen(false); navigate(to); window.scrollTo(0, 0); }, [navigate]);

  // hide nav on scroll-down, show on scroll-up (desktop pill)
  useEffect(() => {
    let last = window.scrollY;
    const h = () => {
      const y = window.scrollY;
      setNavHidden(y > 120 && y > last);
      last = y;
    };
    window.addEventListener('scroll', h, { passive: true });
    return () => window.removeEventListener('scroll', h);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  // photos for the menu tiles, pulled from real products
  const tee = (i) => { const p = products?.[i]; return p?.image?.[0] ? storageUrl(p.image[0]) : assets.logo_only; };
  const mark = assets.logo_only;

  return (
    <div className="inkrd" ref={rootRef} data-phase="evening">
      <div className="grain" />
      <div id="bar" />
      <div id="cur" />

      {/* ===== floating pill nav ===== */}
      <nav className={`nav${navHidden ? ' hide' : ''}`}>
        <button className="logo" aria-label="Ink Dapper home" onClick={() => go('/')}>
          <img src={mark} alt="" /><span>INK<i>/</i>DAPPER</span>
        </button>
        <div className="nlinks">
          {NAV_LINKS.map((l) => (
            <button key={l.k} className={active === l.k ? 'on' : ''} onClick={() => go(l.to)}>{l.label}</button>
          ))}
        </div>
        <div className="nact" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="bagbtn" onClick={() => go('/cart')}>Cart <span>{bagN}</span></button>
          <button className="nic burger" aria-label="Menu" onClick={() => setMenuOpen(true)}
            style={{ width: 42, height: 42, borderRadius: '50%', border: '1px solid var(--line)', display: 'grid', placeItems: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 8h16M4 15h10" /></svg>
          </button>
        </div>
      </nav>

      {/* ===== page ===== */}
      {children}

      {/* ===== footer ===== */}
      <footer>
        <div className="ft gx">
          <div className="ft-b">
            <button className="logo lg2" onClick={() => go('/')}><img src={mark} alt="Ink Dapper logo" /><span>INK<i>/</i>DAPPER</span></button>
            <p>Streetwear and custom tees, printed in India.</p>
            <div className="ft-c">
              <button className="chip" onClick={() => go('/contact')}>WhatsApp</button>
              <button className="chip" onClick={() => go('/contact')}>Instagram</button>
              <button className="chip" onClick={() => go('/contact')}>Email</button>
            </div>
          </div>
          <nav className="ft-l" aria-label="Footer">
            <details open><summary>Shop</summary><p>
              <a onClick={() => go('/collection')}>All drops</a>
              <a onClick={() => go('/custom')}>Custom studio</a>
              <a onClick={() => go('/ai-designer')}>AI Designer</a>
            </p></details>
            <details open><summary>Brand</summary><p>
              <a onClick={() => go('/about')}>About</a>
              <a onClick={() => go('/blog')}>Journal</a>
              <a onClick={() => go('/bulk')}>Bulk orders</a>
            </p></details>
            <details open><summary>Help</summary><p>
              <a onClick={() => go('/orders')}>Orders</a>
              <a onClick={() => go('/contact')}>Contact</a>
              <a onClick={() => go('/shipping-and-delivery')}>Shipping &amp; returns</a>
            </p></details>
          </nav>
        </div>
        <div className="ft-x gx">
          <span>© {new Date().getFullYear()} Ink Dapper · Made in India</span>
          <span>
            <a onClick={() => go('/terms-and-conditions')}>Terms</a>
            <a onClick={() => go('/shipping-and-delivery')}>Shipping</a>
            <a onClick={() => go('/cancellation-and-refund')}>Refunds</a>
          </span>
        </div>
        <div className="fword"><span>Ink Dapper</span></div>
      </footer>

      {/* ===== mobile unified bottom bar (dock) ===== */}
      <div className="dock">
        <button className={active === 'home' ? 'on' : ''} aria-label="Home" onClick={() => go('/')}>{ICON.home}</button>
        <button aria-label="Cart" onClick={() => go('/cart')}>{ICON.bag}</button>
        <button aria-label="Wishlist" onClick={() => go('/wishlist')}>{ICON.heart}</button>
        <button aria-label="Account" onClick={() => go('/profile')}>{ICON.user}</button>
        <button aria-label="Menu" onClick={() => setMenuOpen(true)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" style={{ width: 20, height: 20 }}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
        </button>
      </div>

      {/* ===== full-screen photo menu ===== */}
      <div className={`fmenu${menuOpen ? ' on' : ''}`}>
        <div className="fm-top gx">
          <span className="mono fm-lg"><img src={mark} alt="" />Menu</span>
          <button className="nic" aria-label="Close menu" onClick={() => setMenuOpen(false)}
            style={{ width: 40, height: 40, borderRadius: '50%', border: '1px solid var(--line)', display: 'grid', placeItems: 'center' }}>✕</button>
        </div>
        <div className="fm-links gx">
          {MENU_LINKS.map((l, idx) => (
            <a key={l.k} className={active === l.k ? 'cur' : ''} onClick={() => go(l.to)}>
              <i>{l.i}</i><span>{l.label}<em>{l.em}</em></span><u><img src={tee(idx)} alt="" /></u>
            </a>
          ))}
        </div>
        <div className="fm-q gx">
          <a onClick={() => go('/cart')}>{ICON.bag}Cart<b>{bagN}</b></a>
          <a onClick={() => go('/wishlist')}>{ICON.heart}Wishlist<b>{wlN}</b></a>
          <a onClick={() => go('/profile')}>{ICON.user}Profile</a>
          <a onClick={() => go('/orders')}>{ICON.orders}Orders</a>
        </div>
        <div className="fm-bot gx">
          <span className="fm-st op"><i /><b style={{ fontWeight: 400 }}>Vellore store</b></span>
          <a onClick={() => go('/blog')}>Journal →</a>
        </div>
      </div>
    </div>
  );
}

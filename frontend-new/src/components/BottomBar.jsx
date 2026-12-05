import { useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { redirectToLogin } from '../utils/authRedirect';
import '../styles/bottombar.css';

const I = {
  home: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></svg>,
  bag: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  heart: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></svg>,
  user: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>,
  star: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15 9 22 9.3 16.5 14 18.3 21 12 17 5.7 21 7.5 14 2 9.3 9 9 12 2" /></svg>,
  close: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chat: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 21l1.9-5.7A8.5 8.5 0 1 1 21 11.5Z" /></svg>,
  spark: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /><circle cx="12" cy="12" r="2.4" /></svg>,
};

export default function BottomBar() {
  const { getCartCount, getWishlistCount, token, scrollToTop } = useContext(ShopContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const barRef = useRef(null);

  const path = location.pathname;
  const cart = getCartCount ? getCartCount() : 0;
  const wish = getWishlistCount ? getWishlistCount() : 0;

  const go = (to, needAuth) => {
    setOpen(false);
    if (needAuth && !(token || localStorage.getItem('token'))) {
      redirectToLogin(navigate, { message: null });
    } else {
      navigate(to);
    }
    scrollToTop?.();
  };

  // body class drives the revealed FABs; outside-click + route change close the dial
  useEffect(() => {
    document.body.classList.toggle('nbar-open', open);
    return () => document.body.classList.remove('nbar-open');
  }, [open]);

  useEffect(() => { setOpen(false); }, [path]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (barRef.current && barRef.current.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.nbar-fab')) return;
      setOpen(false);
    };
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, [open]);

  const Btn = ({ icon, active, badge, onClick, label }) => (
    <button type="button" className={`nbar-btn${active ? ' on' : ''}`} onClick={onClick} aria-label={label}>
      {icon}
      {badge > 0 && <span className="nbar-badge">{badge > 99 ? '99+' : badge}</span>}
    </button>
  );

  return (
    <>
      {/* revealed speed-dial actions */}
      <button type="button" className="nbar-fab chat" aria-label="Chat assistant"
        onClick={(e) => { e.stopPropagation(); go('/chatbot'); }}>
        <span className="fab-lab">Chat assistant</span>{I.chat}
      </button>
      <button type="button" className="nbar-fab ai" aria-label="AI Designer"
        onClick={(e) => { e.stopPropagation(); go('/ai-designer'); }}>
        <span className="fab-lab">AI Designer</span>{I.spark}
      </button>

      <nav ref={barRef} className={`nbar${open ? ' open' : ''}`} aria-label="Primary">
        <Btn icon={I.home} label="Home" active={path === '/'} onClick={() => go('/')} />
        <Btn icon={I.bag} label="Cart" active={path === '/cart'} badge={token ? cart : 0} onClick={() => go('/cart')} />
        <Btn icon={I.heart} label="Wishlist" active={path === '/wishlist'} badge={token ? wish : 0} onClick={() => go('/wishlist', true)} />
        <Btn icon={I.user} label="Account" active={path === '/profile' || path === '/orders'} onClick={() => go('/profile', true)} />
        <i className="nbar-sep" />
        <button type="button" className="nbar-btn nbar-tools" aria-label="Smart tools & assistant"
          onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}>
          <span className="nbar-dot" />
          <span className="ic-open">{I.star}</span>
          <span className="ic-close">{I.close}</span>
        </button>
      </nav>
    </>
  );
}

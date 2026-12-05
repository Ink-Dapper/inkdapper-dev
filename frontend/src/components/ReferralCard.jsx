import React, { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { ShopContext } from '../context/ShopContext';

const SITE_URL = 'https://www.inkdapper.com';

const ReferralCard = () => {
  const { backendUrl, token } = useContext(ShopContext);
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!token) { setLoading(false); return; }
    axios
      .post(`${backendUrl}/api/user/referral`, {}, { headers: { token } })
      .then((res) => {
        if (active && res.data?.success) setInfo(res.data);
      })
      .catch(() => { /* silently hide on error */ })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [backendUrl, token]);

  if (loading || !info) return null;

  const shareLink = `${SITE_URL}/login?ref=${info.referralCode}`;
  const shareText = `Join me on Ink Dapper and get ₹${info.rewardPoints} off your first order! Use my code ${info.referralCode} or sign up here: ${shareLink}`;

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.info(text);
    }
  };

  return (
    <div className="rounded-2xl p-6 sm:p-8" style={{ background: 'linear-gradient(135deg, rgba(249,115,22,0.12), rgba(245,158,11,0.06))', border: '1px solid rgba(249,115,22,0.25)' }}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h3 className="ragged-title text-xl mb-1">Refer &amp; Earn</h3>
          <p className="text-slate-400 text-xs">Give ₹{info.rewardPoints}, get ₹{info.rewardPoints}. Both earn credit when your friend's first order is placed.</p>
        </div>
        <div className="text-center">
          <p className="text-3xl font-extrabold text-orange-400 leading-none">{info.referralCount}</p>
          <p className="text-[10px] uppercase tracking-widest text-slate-500 mt-1">Friends joined</p>
        </div>
      </div>

      {/* Code */}
      <div className="mt-5 flex items-center gap-3 flex-wrap">
        <div className="flex-1 min-w-[160px] flex items-center justify-between rounded-xl px-4 py-3" style={{ background: 'rgba(0,0,0,0.25)', border: '1px dashed rgba(249,115,22,0.4)' }}>
          <span className="font-mono font-bold tracking-widest text-slate-100 text-lg">{info.referralCode}</span>
          <button onClick={() => copy(info.referralCode, 'Code')} className="text-orange-400 hover:text-orange-300 text-xs font-bold uppercase tracking-wide">Copy</button>
        </div>
      </div>

      {/* Share buttons */}
      <div className="mt-4 flex items-center gap-3 flex-wrap">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold transition-transform hover:scale-[1.02]"
          style={{ background: '#25D366' }}
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.945C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.82 9.82 0 001.599 5.317l-.999 3.648 3.9-1.004zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.074-.148-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
          Share on WhatsApp
        </a>
        <button onClick={() => copy(shareLink, 'Link')} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-orange-300 transition-colors hover:text-orange-200" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(249,115,22,0.25)' }}>
          Copy link
        </button>
      </div>
    </div>
  );
};

export default ReferralCard;

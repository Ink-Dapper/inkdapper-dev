import React, { useContext, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ShopContext } from '../context/ShopContext';
import { storageUrl } from '../utils/storageUrl';

const INSTAGRAM = 'https://www.instagram.com/ink_dapper';

// Pulls real customer photos already attached to products (their reviewImage
// galleries) and shows them as a social-proof wall. No stock or invented photos:
// if there are none yet, it shows a "tag us" call to action instead.
const UgcWall = () => {
  const { products } = useContext(ShopContext);

  const photos = useMemo(() => {
    const out = [];
    (products || []).forEach((p) => {
      (p.reviewImage || []).forEach((img) => {
        if (img) out.push({ img, slug: p.slug || p._id, name: p.name });
      });
    });
    return out.slice(0, 12);
  }, [products]);

  return (
    <section className="py-10 md:py-14 ragged-section relative overflow-hidden">
      <div className="ragged-noise" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6 md:mb-8">
          <div>
            <span className="ragged-pill text-[11px] font-bold uppercase tracking-widest px-2.5 py-1 inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500" /> #InkDapperFam
            </span>
            <h2 className="ragged-title mt-2" style={{ fontSize: 'clamp(1.6rem,4vw,2.6rem)' }}>Worn by our community</h2>
            <p className="text-slate-400 text-sm mt-1">Tag <span className="text-orange-400 font-semibold">@ink_dapper</span> to get featured here.</p>
          </div>
          <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm uppercase tracking-wide border border-orange-500/30 text-orange-400 hover:bg-orange-500/10 transition-all duration-200 self-start">
            Follow on Instagram
          </a>
        </div>

        {photos.length > 0 ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2 sm:gap-3">
            {photos.map((p, i) => (
              <Link key={i} to={`/product/${p.slug}`} className="group relative aspect-square rounded-xl overflow-hidden" style={{ border: '1px solid rgba(249,115,22,0.15)' }}>
                <img
                  src={storageUrl(p.img)}
                  alt={p.name ? `Customer wearing ${p.name}` : 'Customer photo'}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'linear-gradient(to top, rgba(13,13,14,0.6), transparent)' }} />
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl p-8 text-center" style={{ background: 'rgba(255,255,255,0.03)', border: '1px dashed rgba(249,115,22,0.3)' }}>
            <p className="text-slate-300 font-semibold mb-1">Be the first to feature here</p>
            <p className="text-slate-500 text-sm mb-5">Post your Ink Dapper fit and tag us on Instagram.</p>
            <a href={INSTAGRAM} target="_blank" rel="noopener noreferrer" className="ragged-solid-btn inline-flex px-6 py-3 font-bold text-sm uppercase tracking-wide">
              Tag @ink_dapper
            </a>
          </div>
        )}
      </div>
    </section>
  );
};

export default UgcWall;

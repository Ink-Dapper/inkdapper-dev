import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import { blogPosts } from '../data/blogPosts';

const SITE = 'https://www.inkdapper.com';

const Blog = () => {
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: blogPosts.map((p, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE}/blog/${p.slug}`,
      name: p.title,
    })),
  };

  return (
    <div className='min-h-screen ragged-section' style={{ background: '#0d0d0e' }}>
      <Helmet>
        <title>Streetwear Journal — Style, Custom Tees & Printing Guides | Ink Dapper</title>
        <meta
          name='description'
          content='Style guides, custom t-shirt tips and streetwear culture from Ink Dapper. Learn how to wear oversized and acid wash tees, design custom prints, and more.'
        />
        <link rel='canonical' href={`${SITE}/blog`} />
        <meta property='og:title' content='Ink Dapper Journal — Streetwear Style & Custom Tee Guides' />
        <meta property='og:description' content='Style guides, custom tee tips and streetwear culture from Ink Dapper.' />
        <meta property='og:type' content='website' />
        <meta property='og:url' content={`${SITE}/blog`} />
        <meta property='og:image' content={`${SITE}/og-image.jpg`} />
        <script type='application/ld+json'>{JSON.stringify(itemList)}</script>
      </Helmet>

      <div className='ragged-noise' />

      <div className='relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16'>
        {/* Header */}
        <div className='text-center mb-10 md:mb-14'>
          <span className='inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] text-orange-400' style={{ background: 'rgba(249,115,22,0.08)', border: '1px solid rgba(249,115,22,0.2)' }}>
            <span className='w-1.5 h-1.5 rounded-full bg-orange-500' /> The Journal
          </span>
          <h1 className='ragged-title mt-4' style={{ fontSize: 'clamp(2rem, 6vw, 3.4rem)' }}>Streetwear, styled.</h1>
          <p className='max-w-xl mx-auto mt-3 text-sm sm:text-base text-slate-400 leading-relaxed'>
            Style guides, custom tee tips and streetwear culture — straight from the Ink Dapper studio in Vellore.
          </p>
        </div>

        {/* Posts grid */}
        <div className='grid sm:grid-cols-2 lg:grid-cols-3 gap-5'>
          {blogPosts.map((p) => (
            <Link
              key={p.slug}
              to={`/blog/${p.slug}`}
              className='group flex flex-col rounded-2xl p-6 transition-all duration-300 hover:scale-[1.02]'
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(249,115,22,0.15)' }}
            >
              <span className='text-[11px] font-bold uppercase tracking-[0.16em] text-orange-400 mb-3'>{p.category}</span>
              <h2 className='text-slate-100 font-bold text-lg leading-snug mb-2 group-hover:text-orange-300 transition-colors'>{p.title}</h2>
              <p className='text-sm text-slate-500 leading-relaxed flex-1'>{p.excerpt}</p>
              <span className='mt-4 inline-flex items-center gap-1 text-sm font-semibold text-orange-400'>
                Read more
                <svg className='w-4 h-4 transition-transform group-hover:translate-x-1' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                  <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M17 8l4 4m0 0l-4 4m4-4H3' />
                </svg>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Blog;

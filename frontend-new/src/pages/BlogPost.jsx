import React from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useParams } from 'react-router-dom';
import { getPostBySlug, BLOG_PUBLISHED } from '../data/blogPosts';

const SITE = 'https://www.inkdapper.com';

const BlogPost = () => {
  const { slug } = useParams();
  const post = getPostBySlug(slug);

  // Unknown slug — graceful fallback, no crash.
  if (!post) {
    return (
      <div className='min-h-screen ragged-section flex items-center justify-center px-4' style={{ background: '#0d0d0e' }}>
        <div className='relative z-10 text-center'>
          <h1 className='ragged-title' style={{ fontSize: 'clamp(1.6rem,5vw,2.4rem)' }}>Article not found</h1>
          <p className='text-slate-400 mt-3 mb-6 text-sm'>This post may have moved. Browse the journal instead.</p>
          <Link to='/blog' className='ragged-solid-btn inline-flex px-6 py-3 text-white text-sm font-extrabold uppercase tracking-wide'>Back to Journal</Link>
        </div>
      </div>
    );
  }

  const url = `${SITE}/blog/${post.slug}`;

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.metaDescription,
    image: `${SITE}/og-image.jpg`,
    datePublished: BLOG_PUBLISHED,
    dateModified: BLOG_PUBLISHED,
    author: { '@type': 'Organization', name: 'Ink Dapper' },
    publisher: {
      '@type': 'Organization',
      name: 'Ink Dapper',
      logo: { '@type': 'ImageObject', url: `${SITE}/ink_dapper_logo.svg` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  };

  const faqLd = post.faq && post.faq.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: post.faq.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      }
    : null;

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Journal', item: `${SITE}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ],
  };

  return (
    <div className='min-h-screen ragged-section' style={{ background: '#0d0d0e' }}>
      <Helmet>
        <title>{post.metaTitle}</title>
        <meta name='description' content={post.metaDescription} />
        <meta name='keywords' content={post.keywords} />
        <link rel='canonical' href={url} />
        <meta property='og:type' content='article' />
        <meta property='og:title' content={post.metaTitle} />
        <meta property='og:description' content={post.metaDescription} />
        <meta property='og:url' content={url} />
        <meta property='og:image' content={`${SITE}/og-image.jpg`} />
        <meta name='twitter:card' content='summary_large_image' />
        <meta name='twitter:title' content={post.metaTitle} />
        <meta name='twitter:description' content={post.metaDescription} />
        <meta name='twitter:image' content={`${SITE}/og-image.jpg`} />
        <script type='application/ld+json'>{JSON.stringify(articleLd)}</script>
        {faqLd && <script type='application/ld+json'>{JSON.stringify(faqLd)}</script>}
        <script type='application/ld+json'>{JSON.stringify(breadcrumbLd)}</script>
      </Helmet>

      <div className='ragged-noise' />

      <article className='relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16'>
        {/* Breadcrumb */}
        <nav className='flex items-center gap-2 text-xs text-slate-500 mb-6' aria-label='Breadcrumb'>
          <Link to='/' className='hover:text-orange-400 transition-colors'>Home</Link>
          <span>/</span>
          <Link to='/blog' className='hover:text-orange-400 transition-colors'>Journal</Link>
        </nav>

        <span className='text-[11px] font-bold uppercase tracking-[0.16em] text-orange-400'>{post.category} · {post.readMins} min read</span>
        <h1 className='ragged-title mt-3 mb-5' style={{ fontSize: 'clamp(1.8rem,5vw,2.8rem)' }}>{post.title}</h1>

        <p className='text-slate-300 text-base sm:text-lg leading-relaxed mb-8'>{post.intro}</p>

        {post.sections.map((s) => (
          <section key={s.h2} className='mb-8'>
            <h2 className='text-slate-100 font-bold mb-3' style={{ fontFamily: "'Bebas Neue', sans-serif", letterSpacing: '0.04em', fontSize: '1.5rem' }}>{s.h2}</h2>
            {s.paras.map((p, i) => (
              <p key={i} className='text-slate-400 text-sm sm:text-base leading-relaxed mb-3'>{p}</p>
            ))}
          </section>
        ))}

        {/* FAQ */}
        {post.faq && post.faq.length > 0 && (
          <section className='mb-10'>
            <h2 className='text-slate-100 font-bold mb-4' style={{ fontFamily: "'Bebas Neue', sans-serif", letterSpacing: '0.04em', fontSize: '1.5rem' }}>Frequently asked</h2>
            <div className='flex flex-col gap-3'>
              {post.faq.map((f) => (
                <div key={f.q} className='rounded-xl p-4' style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(249,115,22,0.12)' }}>
                  <p className='text-slate-200 font-semibold text-sm mb-1'>{f.q}</p>
                  <p className='text-slate-500 text-sm leading-relaxed'>{f.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* CTA */}
        <div className='rounded-2xl p-6 sm:p-8 text-center mb-10' style={{ background: 'linear-gradient(120deg, rgba(139,92,246,0.12), rgba(249,115,22,0.1))', border: '1px solid rgba(249,115,22,0.22)' }}>
          <p className='text-slate-200 font-bold text-lg mb-4'>Ready when you are.</p>
          <Link to={post.cta.to} className='ragged-solid-btn inline-flex px-7 py-3.5 text-white text-sm font-extrabold uppercase tracking-wide'>{post.cta.text}</Link>
        </div>

        {/* Related links */}
        {post.related && post.related.length > 0 && (
          <div className='border-t border-white/10 pt-6'>
            <p className='text-slate-400 text-xs font-bold uppercase tracking-widest mb-3'>Keep reading</p>
            <div className='flex flex-wrap gap-3'>
              {post.related.map((r) => (
                <Link key={r.to} to={r.to} className='inline-flex items-center gap-1.5 text-sm text-orange-400 hover:text-orange-300 transition-colors'>
                  <span className='text-orange-500'>→</span> {r.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </article>
    </div>
  );
};

export default BlogPost;

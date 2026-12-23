// SEO + free-listing endpoints.
//
//   GET /api/seo/products-sitemap.xml   product URLs + image sitemap tags
//   GET /api/seo/merchant-feed.xml      Google Merchant Center feed (free Shopping listings)
//   GET /api/seo/product-page/:slug     the storefront index.html with product-specific
//                                       <title>, meta, Open Graph and Product JSON-LD
//                                       injected, so Google and link previews
//                                       (WhatsApp, Instagram, Facebook) see the real
//                                       product without running JS. nginx routes
//                                       /product/* here (see nginx/seo-snippet.conf).
//
// Every endpoint degrades safely: on any error the product page falls back to the
// untouched index.html, so the storefront can never break because of this file.

import express from 'express'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import productModel from '../models/productModel.js'
import reviewModel from '../models/reviewModel.js'

const seoRouter = express.Router()
const __dirname = path.dirname(fileURLToPath(import.meta.url))

const SITE = 'https://www.inkdapper.com'
const BRAND = 'Ink Dapper'
const INDEX_HTML = process.env.STOREFRONT_INDEX_HTML
  || path.join(__dirname, '../../frontend/dist/index.html')
const STORAGE_BASE = process.env.STORAGE_PUBLIC_URL || 'https://storage.inkdapper.com'

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const xmlEsc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;')

const absImage = (img) => {
  if (!img || typeof img !== 'string') return ''
  if (/^https?:\/\//i.test(img)) return img
  return `${STORAGE_BASE}/${img.replace(/^\/+/, '')}`
}

// Link previews (WhatsApp caps at ~600 KB) want a light 1200x630 JPG.
const ogImage = (url) => /res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(url)
  ? url.replace('/image/upload/', '/image/upload/c_pad,b_rgb:f2efe9,w_1200,h_630,f_jpg,q_80/')
  : url

// First sentence(s) up to max chars, cut on a word boundary, no dangling punctuation.
const blurbOf = (s = '', max = 140) => {
  const t = plainText(s, 2000).replace(/\.(?=[A-Za-z])/g, '. ')
  if (t.length <= max) return t.replace(/[\s.,;:–-]+$/, '')
  const cut = t.slice(0, max)
  const sentence = cut.lastIndexOf('. ')
  const end = sentence > 35 ? sentence : cut.lastIndexOf(' ')
  return cut.slice(0, end > 0 ? end : max).replace(/[\s.,;:–-]+$/, '')
}

const productPath = (p) => `/product/${p.slug || p._id}`

const plainText = (s = '', max = 5000) => String(s)
  .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

const lastmodOf = (p) => {
  const d = new Date(p.date || Date.now())
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
}

// Real customer reviews only: { productId: { avg, count } }
async function ratingsByProduct () {
  const rows = await reviewModel.aggregate([
    { $group: { _id: '$productId', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
  ])
  const map = {}
  for (const r of rows) if (r._id) map[String(r._id)] = { avg: r.avg, count: r.count }
  return map
}

const googleCategory = (p) => {
  // 212 = Apparel & Accessories > Clothing > Shirts & Tops
  return '212'
}

const productType = (p) => {
  const sub = String(p.subCategory || '').toLowerCase()
  if (sub.includes('acid')) return 'T-Shirts > Acid Wash Oversized T-Shirts'
  if (sub.includes('solid')) return 'T-Shirts > Solid Oversized T-Shirts'
  if (sub.includes('custom')) return 'T-Shirts > Graphic & Custom Printed T-Shirts'
  return 'T-Shirts > Oversized T-Shirts'
}

const genderOf = (p) => {
  const c = String(p.category || '').toLowerCase()
  if (c === 'men') return 'male'
  if (c === 'women') return 'female'
  return 'unisex'
}

const colorOf = (p) => {
  if (Array.isArray(p.colors) && p.colors.length) {
    const c = p.colors[0]
    const name = typeof c === 'string' ? c : (c?.name || c?.color)
    if (name && !/^#/.test(name)) return String(name)
  }
  const m = String(p.name || '').match(/^(\w+)/)
  return m ? m[1] : ''
}

// ── Product sitemap ────────────────────────────────────────────────────────
seoRouter.get('/products-sitemap.xml', async (req, res) => {
  try {
    const products = await productModel
      .find({}, '_id slug name date image soldout').lean()
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
      + ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
    for (const p of products) {
      if (!p || (!p.slug && !p._id)) continue
      const images = (Array.isArray(p.image) ? p.image : []).map(absImage).filter(Boolean).slice(0, 5)
      xml += `\n  <url>\n    <loc>${xmlEsc(SITE + productPath(p))}</loc>`
        + `\n    <lastmod>${lastmodOf(p)}</lastmod>`
        + '\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>'
      for (const img of images) {
        xml += `\n    <image:image><image:loc>${xmlEsc(img)}</image:loc>`
          + `<image:title>${xmlEsc(String(p.name || BRAND).trim())}</image:title></image:image>`
      }
      xml += '\n  </url>'
    }
    xml += '\n</urlset>\n'
    res.set('Content-Type', 'application/xml; charset=utf-8')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('[seo] products sitemap failed:', err)
    res.status(500).set('Content-Type', 'text/plain').send('sitemap unavailable')
  }
})

// ── Google Merchant Center feed (RSS 2.0, g: namespace) ──────────────────
// Add this URL in Merchant Center → Products → Feeds → "Scheduled fetch".
// Free listings then show the products in Google Shopping, Images and Search.
seoRouter.get('/merchant-feed.xml', async (req, res) => {
  try {
    const products = await productModel.find({}).lean()
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n<channel>\n'
      + `<title>${BRAND}</title>\n<link>${SITE}</link>\n`
      + `<description>${xmlEsc('Oversized, acid wash and custom printed t-shirts from Ink Dapper, India.')}</description>\n`
    for (const p of products) {
      const images = (Array.isArray(p.image) ? p.image : []).map(absImage).filter(Boolean)
      if (!images.length || !p.price) continue
      const sizes = Array.isArray(p.sizes) ? p.sizes.filter(s => typeof s === 'string') : []
      const desc = plainText(p.description, 4900)
        || `${p.name} — premium oversized streetwear t-shirt by ${BRAND}.`
      const hasSale = Number(p.beforePrice) > Number(p.price)
      const color = colorOf(p)
      xml += '<item>\n'
        + `<g:id>${xmlEsc(p.code || String(p._id))}</g:id>\n`
        + `<g:item_group_id>${xmlEsc(String(p._id))}</g:item_group_id>\n`
        + `<g:title>${xmlEsc(`${String(p.name).trim()} | Oversized T-Shirt | ${BRAND}`.slice(0, 150))}</g:title>\n`
        + `<g:description>${xmlEsc(desc)}</g:description>\n`
        + `<g:link>${xmlEsc(SITE + productPath(p))}</g:link>\n`
        + `<g:image_link>${xmlEsc(images[0])}</g:image_link>\n`
        + images.slice(1, 10).map(i => `<g:additional_image_link>${xmlEsc(i)}</g:additional_image_link>\n`).join('')
        + `<g:availability>${p.soldout ? 'out_of_stock' : 'in_stock'}</g:availability>\n`
        + (hasSale
          ? `<g:price>${Number(p.beforePrice).toFixed(2)} INR</g:price>\n<g:sale_price>${Number(p.price).toFixed(2)} INR</g:sale_price>\n`
          : `<g:price>${Number(p.price).toFixed(2)} INR</g:price>\n`)
        + `<g:brand>${BRAND}</g:brand>\n`
        + '<g:condition>new</g:condition>\n'
        + '<g:identifier_exists>no</g:identifier_exists>\n'
        + `<g:google_product_category>${googleCategory(p)}</g:google_product_category>\n`
        + `<g:product_type>${xmlEsc(productType(p))}</g:product_type>\n`
        + `<g:gender>${genderOf(p)}</g:gender>\n`
        + '<g:age_group>adult</g:age_group>\n'
        + (color ? `<g:color>${xmlEsc(color)}</g:color>\n` : '')
        + (sizes.length ? `<g:size>${xmlEsc(sizes.join('/'))}</g:size>\n` : '')
        + '<g:shipping><g:country>IN</g:country><g:service>Standard</g:service><g:price>0.00 INR</g:price></g:shipping>\n'
        + '</item>\n'
    }
    xml += '</channel>\n</rss>\n'
    res.set('Content-Type', 'application/xml; charset=utf-8')
    res.set('Cache-Control', 'public, max-age=3600')
    res.send(xml)
  } catch (err) {
    console.error('[seo] merchant feed failed:', err)
    res.status(500).set('Content-Type', 'text/plain').send('feed unavailable')
  }
})

// ── Server-side product meta for crawlers and link previews ───────────────
let indexCache = { html: null, mtime: 0 }
function readIndex () {
  const st = fs.statSync(INDEX_HTML)
  if (!indexCache.html || st.mtimeMs !== indexCache.mtime) {
    indexCache = { html: fs.readFileSync(INDEX_HTML, 'utf8'), mtime: st.mtimeMs }
  }
  return indexCache.html
}

function setTag (html, re, tag) {
  return re.test(html) ? html.replace(re, tag) : html.replace('</head>', `    ${tag}\n  </head>`)
}

seoRouter.get('/product-page/:slug', async (req, res) => {
  let html
  try {
    html = readIndex()
  } catch (err) {
    console.error('[seo] storefront index.html not readable:', err.message)
    return res.status(502).send('storefront unavailable')
  }
  res.set('Content-Type', 'text/html; charset=utf-8')
  res.set('Cache-Control', 'no-cache')
  try {
    const slug = String(req.params.slug || '').slice(0, 200)
    let product = await productModel.findOne({ slug }).lean()
    if (!product && /^[a-f0-9]{24}$/i.test(slug)) product = await productModel.findById(slug).lean()
    if (!product) return res.status(404).send(html)
    product = { ...product, name: String(product.name || "").trim() }

    const url = SITE + productPath(product)
    const images = (Array.isArray(product.image) ? product.image : []).map(absImage).filter(Boolean)
    const image = images[0] ? ogImage(images[0]) : `${SITE}/og-image.jpg`
    const title = `${product.name} | Oversized T-Shirt — ₹${product.price} | ${BRAND}`
    const blurb = blurbOf(product.description)
    const description = `Buy ${product.name} online at ${BRAND} for ₹${product.price}. ${blurb ? blurb + '. ' : ''}Premium oversized streetwear, free shipping across India, COD available.`.slice(0, 300)

    const ratings = await ratingsByProduct().catch(() => ({}))
    const r = ratings[String(product._id)]
    const jsonLd = {
      '@context': 'https://schema.org/',
      '@type': 'Product',
      name: product.name,
      image: images.length ? images : [image],
      description: plainText(product.description, 5000) || `${product.name} — premium oversized streetwear by ${BRAND}.`,
      sku: product.code || String(product._id),
      brand: { '@type': 'Brand', name: BRAND },
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'INR',
        price: product.price,
        itemCondition: 'https://schema.org/NewCondition',
        availability: product.soldout ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        seller: { '@type': 'Organization', name: BRAND },
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'INR' },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN' }
        }
      },
      // Real customer reviews only — never shown when there are none.
      ...(r && r.count > 0 ? {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: Number(r.avg).toFixed(1),
          reviewCount: r.count,
          bestRating: 5,
          worstRating: 1
        }
      } : {})
    }
    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Collection', item: `${SITE}/collection` },
        { '@type': 'ListItem', position: 3, name: product.name, item: url }
      ]
    }

    let out = html
    out = setTag(out, /<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`)
    out = setTag(out, /<meta\s+name="description"[\s\S]*?>/i, `<meta name="description" content="${esc(description)}">`)
    out = setTag(out, /<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${esc(url)}" />`)
    out = setTag(out, /<meta\s+property="og:type"[^>]*>/i, '<meta property="og:type" content="product">')
    out = setTag(out, /<meta\s+property="og:url"[^>]*>/i, `<meta property="og:url" content="${esc(url)}">`)
    out = setTag(out, /<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${esc(title)}">`)
    out = setTag(out, /<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${esc(description)}">`)
    out = setTag(out, /<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${esc(image)}">`)
    out = setTag(out, /<meta\s+(?:property|name)="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${esc(title)}">`)
    out = setTag(out, /<meta\s+(?:property|name)="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${esc(description)}">`)
    out = setTag(out, /<meta\s+(?:property|name)="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${esc(image)}">`)
    out = setTag(out, /<meta\s+(?:property|name)="twitter:url"[^>]*>/i, `<meta name="twitter:url" content="${esc(url)}">`)
    const extra = [
      `<meta property="product:price:amount" content="${esc(product.price)}">`,
      '<meta property="product:price:currency" content="INR">',
      `<meta property="og:image:alt" content="${esc(product.name)}">`,
      `<script type="application/ld+json" data-seo="product">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
      `<script type="application/ld+json" data-seo="breadcrumb">${JSON.stringify(breadcrumb).replace(/</g, '\\u003c')}</script>`
    ].join('\n    ')
    out = out.replace('</head>', `    ${extra}\n  </head>`)
    return res.send(out)
  } catch (err) {
    console.error('[seo] product page meta failed, serving plain index:', err)
    return res.send(html)
  }
})

export default seoRouter

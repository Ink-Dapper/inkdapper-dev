// Idempotent patcher run ON THE SERVER by remote.sh.
//   node patch.mjs server <backend/server.js>
//   node patch.mjs nginx  <site.conf> <seo-snippet.conf>
//   node patch.mjs index  <dist/index.html> <ldjson.html>
// Exits non-zero (and writes nothing) when an anchor is missing.
import fs from 'fs'

const [mode, file, extra] = process.argv.slice(2)
const src = fs.readFileSync(file, 'utf8')
const die = (m) => { console.error('patch failed: ' + m); process.exit(1) }

function patchServer (s) {
  if (s.includes('seoRouter')) return null
  const nl = s.includes('\r\n') ? '\r\n' : '\n'
  const lines = s.split(nl)
  const imp = lines.findIndex(l => /^import\s+productRouter\s+from/.test(l))
  if (imp < 0) die('productRouter import not found in server.js')
  lines.splice(imp + 1, 0, "import seoRouter from './routes/seoRoute.js'")
  const use = lines.findIndex(l => /app\.use\(\s*['"]\/api\/product['"]/.test(l))
  if (use < 0) die("app.use('/api/product') not found in server.js")
  lines.splice(use + 1, 0, "app.use('/api/seo', seoRouter)")
  return lines.join(nl)
}

// Top-level `server { ... }` blocks as [start, end) offsets, ignoring # comments and quotes.
function serverBlocks (s) {
  const out = []
  let depth = 0; let start = -1; let i = 0; let boundary = 0
  while (i < s.length) {
    const ch = s[i]
    if (ch === '#') { while (i < s.length && s[i] !== '\n') i++; continue }
    if (ch === '"' || ch === "'") {
      const q = ch; i++
      while (i < s.length && s[i] !== q) { if (s[i] === '\\') i++; i++ }
      i++; continue
    }
    if (ch === '{') {
      if (depth === 0) {
        const head = s.slice(boundary, i).replace(/#[^\n]*/g, '')
        start = /(^|\s)server\s*$/.test(head) ? boundary + s.slice(boundary, i).lastIndexOf('server') : -1
      }
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        if (start >= 0) out.push([start, i + 1])
        start = -1; boundary = i + 1
      }
    } else if (ch === ';' && depth === 0) boundary = i + 1
    i++
  }
  if (depth !== 0) die('unbalanced braces in nginx conf')
  return out
}

function patchNginx (s, snippet) {
  if (s.includes('/api/seo/product-page/')) return null
  const blocks = serverBlocks(s).filter(([a, b]) => {
    const body = s.slice(a, b)
    return /server_name[^;]*\bwww\.inkdapper\.com\b/.test(body) &&
      /listen\s+[^;]*443/.test(body) &&
      /^\s*root\s+[^;]+;/m.test(body)
  })
  if (!blocks.length) die('no 443 server block with server_name www.inkdapper.com and a root found')
  const body = snippet.split('\n').filter(l => !/^# /.test(l) && !/^# =+/.test(l) && l !== '#').join('\n')
  let out = s
  for (const [a, b] of blocks.reverse()) {
    const blk = out.slice(a, b)
    const m = blk.match(/^[ \t]*server_name[^;]*;[^\n]*\n/m)
    if (!m) die('server_name line not found')
    const at = a + m.index + m[0].length
    out = out.slice(0, at) + '\n    # ---- SEO (added by scripts/deploy-seo.sh) ----\n' + body + '\n    # ---- /SEO ----\n\n' + out.slice(at)
  }
  return out
}

function patchIndex (s, ld) {
  let out = s
  const re = /<script type="application\/ld\+json">[\s\S]*?<\/script>/
  const m = out.match(re)
  if (!m) die('ld+json block not found in index.html')
  if (!m[0].includes('OnlineStore')) out = out.replace(re, ld.trim())
  out = out
    .replace(/(<meta property="og:image" content=")[^"]*ink_dapper_logo\.svg(")/, '$1https://www.inkdapper.com/og-image.jpg$2')
    .replace(/(<meta property="twitter:image" content=")[^"]*ink_dapper_logo\.svg(")/, '$1https://www.inkdapper.com/og-image.jpg$2')
  if (!out.includes('og:image:width')) {
    out = out.replace(/(<meta property="og:image" content="[^"]*">)/,
      '$1\n    <meta property="og:image:width" content="1200">\n    <meta property="og:image:height" content="630">\n    <meta property="og:image:alt" content="Ink Dapper — Oversized &amp; Custom Streetwear Tees">')
  }
  if (!out.includes('id="root"') || !/<script[^>]+type="module"/.test(out)) die('index.html lost its app root or module script')
  return out === s ? null : out
}

let result
if (mode === 'server') result = patchServer(src)
else if (mode === 'nginx') result = patchNginx(src, fs.readFileSync(extra, 'utf8'))
else if (mode === 'index') result = patchIndex(src, fs.readFileSync(extra, 'utf8'))
else die('unknown mode ' + mode)

if (result === null) console.log(`${mode}: already patched, unchanged`)
else { fs.writeFileSync(file, result); console.log(`${mode}: patched ${file}`) }

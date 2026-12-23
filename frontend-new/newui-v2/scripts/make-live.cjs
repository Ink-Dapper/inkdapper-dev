#!/usr/bin/env node
/* Builds the live storefront from the approved design.
 *   design/  — the approved prototype, never edited by hand
 *   live/    — api.js (data layer), inblock.js (live layer), patches.txt (anchored edits)
 *   dist/    — output; this is what gets deployed
 * Every patch anchor must match exactly (once unless stated), so a design change that moves
 * an anchor fails the build loudly instead of silently shipping a half-patched page.
 * Usage: node scripts/make-live.cjs [--rzp=rzp_live_xxx] [--out=dist] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const DESIGN = path.join(ROOT, 'design'), LIVE = path.join(ROOT, 'live');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d };
const OUT = path.resolve(ROOT, arg('out', 'dist'));
// Razorpay *key id* is public (it ships in every checkout page); the secret never leaves the backend.
const RZP = arg('rzp', process.env.RZP_KEY_ID || 'rzp_live_TU6n8J8sif4vRQ');
const SKIP = new Set(['admin.html', 'admin.js', 'screens.html']);

const die = (m) => { console.error('\n✖ ' + m + '\n'); process.exit(1) };
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/* ---------- parse patches.txt ---------- */
function parsePatches(txt) {
  const out = []; let curP = null;
  const flush = () => { if (!curP) return; while (curP.lines.length && curP.lines[curP.lines.length - 1].trim() === '') curP.lines.pop(); const parts = [[]]; curP.lines.forEach((l) => (l === '~~~' ? parts.push([]) : parts[parts.length - 1].push(l))); curP.parts = parts.map((p) => p.join('\n')); out.push(curP); curP = null };
  txt.split('\n').forEach((line, i) => {
    if (line.startsWith('### ')) { flush(); const [file, op, n] = line.slice(4).trim().split(/\s+/); curP = { file, op, n: n || '1', line: i + 1, lines: [] }; return }
    if (line.startsWith('########') || (!curP && line.startsWith('#'))) { flush(); return }
    if (curP) curP.lines.push(line);
  });
  flush();
  return out;
}
const count = (s, a) => (a ? s.split(a).length - 1 : 0);

function applyPatch(src, p, sub) {
  const fill = (t) => t.replace(/@@(\w+)@@/g, (m, k) => (k in sub ? sub[k] : m));
  const where = `patches.txt:${p.line} (${p.file} ${p.op})`;
  if (p.op === 'R') {
    const [a, b] = p.parts; if (p.parts.length !== 2) die(where + ': R needs find ~~~ replace');
    const n = count(src, a);
    if (p.n === 'all' ? n < 1 : n !== +p.n) die(`${where}: anchor found ${n}× (want ${p.n}):\n  ${a.slice(0, 160)}`);
    return src.split(a).join(fill(b));
  }
  if (p.op === 'B') {
    const [a, e, b] = p.parts; if (p.parts.length !== 3) die(where + ': B needs start ~~~ end ~~~ replace');
    if (count(src, a) !== 1) die(`${where}: start anchor found ${count(src, a)}×:\n  ${a.slice(0, 160)}`);
    const i = src.indexOf(a), j = src.indexOf(e, i + a.length);
    if (j < 0) die(`${where}: end anchor not found after start:\n  ${e.slice(0, 160)}`);
    const gone = src.slice(i, j), tail = /\s*$/.exec(gone)[0];
    return src.slice(0, i) + fill(b).replace(/\s*$/, '') + tail + src.slice(j);
  }
  if (p.op === 'L') {
    const [a, b] = p.parts; if (p.parts.length !== 2) die(where + ': L needs prefix ~~~ text');
    const lines = src.split('\n'), hit = lines.map((l, k) => (l.startsWith(a) ? k : -1)).filter((k) => k >= 0);
    if (hit.length !== 1) die(`${where}: line prefix found ${hit.length}×:\n  ${a.slice(0, 160)}`);
    lines[hit[0]] = fill(b);
    return lines.join('\n');
  }
  die(where + ': unknown op ' + p.op);
}

/* ---------- build ---------- */
const t0 = Date.now();
const inblock = read(path.join(LIVE, 'inblock.js'));
const cut = inblock.indexOf('/* ==== BOOT ==== */');
if (cut < 0) die('inblock.js: missing the /* ==== BOOT ==== */ marker');
const sub = { PARTA: inblock.slice(0, cut).trim(), PARTB: inblock.slice(cut).trim(), RZPKEY: RZP };

const files = { 'app.js': read(path.join(DESIGN, 'app.js')), 'index.html': read(path.join(DESIGN, 'index.html')), 'slots.js': read(path.join(DESIGN, 'slots.js')) };
const patches = parsePatches(read(path.join(LIVE, 'patches.txt')));
// build id = content hash of everything that ships, so caches bust only when something changed
// CACHE_EPOCH: bump when a CDN cached a bad response for the current build id (2026-12-11: Cloudflare cached 404-fallback HTML for af81be9a1b)
const CACHE_EPOCH = '3'; // 3: slots.js logo default was unversioned
const LIVE_CSS = fs.readFileSync(path.join(LIVE, 'live.css'), 'utf8');
const h = crypto.createHash('sha1');
h.update(CACHE_EPOCH);
[files['app.js'], files['slots.js'], inblock, read(path.join(LIVE, 'patches.txt')), read(path.join(LIVE, 'api.js')), read(path.join(DESIGN, 'app.css')), LIVE_CSS].forEach((x) => h.update(x));
sub.BUILD = h.digest('hex').slice(0, 10);

for (const p of patches) {
  if (!(p.file in files)) die(`patches.txt:${p.line}: unknown file ${p.file}`);
  files[p.file] = applyPatch(files[p.file], p, sub);
}

// cache-bust the other static assets with the same build id
for (const f of ['index.html', 'app.js', 'slots.js']) files[f] = files[f].split('img/logo.svg').join('img/logo.svg?v=' + sub.BUILD);
files['index.html'] = files['index.html'].replace(/(href|src)="(app\.css|data\.js|lqip\.js|slots\.js)"/g, `$1="$2?v=${sub.BUILD}"`);

/* ---------- write dist/ ---------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(DESIGN)) {
  if (SKIP.has(f)) continue;
  fs.cpSync(path.join(DESIGN, f), path.join(OUT, f), { recursive: true });
}
for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(OUT, f), s);
fs.copyFileSync(path.join(LIVE, 'api.js'), path.join(OUT, 'api.js'));
fs.appendFileSync(path.join(OUT, 'app.css'), '\n' + LIVE_CSS);

/* ---------- checks ---------- */
for (const f of ['app.js', 'slots.js', 'api.js']) {
  try { cp.execFileSync(process.execPath, ['--check', path.join(OUT, f)], { stdio: 'pipe' }) } catch (e) { die(`${f} has a syntax error:\n${String(e.stderr || e.message)}`) }
}
// the studio code is unreachable (#ai / #custom go to the live tools), so its mock-up notes are skipped
const s0 = files['app.js'].indexOf('/* ---------- AI Designer + Custom studio'), s1 = files['app.js'].indexOf('/* ---------- more data');
if (s0 < 0 || s1 < s0) die('studio section markers moved');
const app = files['app.js'].slice(0, s0) + files['app.js'].slice(s1);
const left = ['Preview', 'sample data', 'Orders marked', '2,000+', '10,000+', '10K+', '4.9 ·', 'XXL'].filter((w) => app.includes(w));
if (left.length) die('placeholder text still present: ' + left.map((w) => w + ' → …' + app.slice(Math.max(0, app.indexOf(w) - 60), app.indexOf(w) + 40).replace(/\n/g, ' ') + '…').join('\n  '));
for (const f of ['index.html', 'app.js', 'slots.js']) if (/img\/logo\.svg(?!\?v=)/.test(files[f])) die(f + ': unversioned img/logo.svg (Cloudflare caches it)');
if (!files['index.html'].includes('api.js?v=' + sub.BUILD)) die('index.html does not load api.js');

console.log(`✔ dist built in ${Date.now() - t0} ms · ${patches.length} patches · build ${sub.BUILD}\n  ${OUT}`);

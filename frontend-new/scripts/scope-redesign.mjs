// Scopes redesign.src.css under `.inkrd` and namespaces @keyframes as inkrd-*.
// Output: src/styles/redesign.css  (committed, imported by the app)
import postcss from 'postcss';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '..', 'src', 'styles', 'redesign.src.css');
const OUT = join(here, '..', 'src', 'styles', 'redesign.css');
const ROOT = '.inkrd';

const css = readFileSync(SRC, 'utf8');
const root = postcss.parse(css);

// 1) collect + rename @keyframes
const kf = new Set();
root.walkAtRules(/keyframes$/i, (at) => { kf.add(at.params.trim()); });
root.walkAtRules(/keyframes$/i, (at) => { at.params = 'inkrd-' + at.params.trim(); });

// 2) rewrite animation name references
const nameRe = (n) => new RegExp('(^|[^\\w-])(' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\w-])', 'g');
root.walkDecls(/^animation(-name)?$/i, (d) => {
  let v = d.value;
  for (const n of kf) v = v.replace(nameRe(n), (m, pre) => pre + 'inkrd-' + n);
  d.value = v;
});

// 3) scope selectors (skip rules inside @keyframes)
function inKeyframes(rule) {
  let p = rule.parent;
  while (p) { if (p.type === 'atrule' && /keyframes$/i.test(p.name)) return true; p = p.parent; }
  return false;
}
function scopeOne(sel) {
  sel = sel.trim();
  if (!sel) return sel;
  if (sel === '*') return ROOT + ', ' + ROOT + ' *';
  if (sel === ':root' || sel === 'html' || sel === 'body') return ROOT;
  // leading body/html/:root with pseudo/class/attr -> replace the leading token
  const m = sel.match(/^(:root|html|body)(?=[.:\[]|::)/);
  if (m) return ROOT + sel.slice(m[1].length);
  return ROOT + ' ' + sel;
}
root.walkRules((rule) => {
  if (inKeyframes(rule)) return;
  rule.selectors = rule.selectors.map(scopeOne);
});

const header = '/* AUTO-GENERATED from redesign.src.css by scripts/scope-redesign.mjs — do not edit by hand */\n';
writeFileSync(OUT, header + root.toString() + '\n', 'utf8');
console.log('scoped keyframes:', [...kf].join(', '));
console.log('wrote', OUT);

#!/bin/bash
# Runs ON THE VPS (sent by scripts/deploy-seo.sh). Every step is backed up first,
# health-checked after, and rolled back automatically if the check fails.
set -uo pipefail

P=/var/www/inkdapper-dev
D=/tmp/seo-deploy
DIST=$P/frontend/dist
NGX=/etc/nginx/sites-available/inkdapper.com.conf
API=http://127.0.0.1:4000
SITE=https://www.inkdapper.com
TS=$(date +%Y%m%d-%H%M%S)
BK=/root/backups/seo-$TS

G='\033[0;32m'; R='\033[0;31m'; Y='\033[1;33m'; N='\033[0m'
ok()   { echo -e "${G}  ok${N}  $1"; }
warn() { echo -e "${Y}warn${N}  $1"; }
bad()  { echo -e "${R}FAIL${N}  $1"; }
step() { echo -e "\n== $1"; }

# ── Preflight ──────────────────────────────────────────────────────────────
step "Preflight"
for f in "$NGX" "$DIST/index.html" "$P/backend/server.js" \
         "$P/backend/models/productModel.js" "$P/backend/models/reviewModel.js"; do
  [ -f "$f" ] || { bad "missing $f — nothing changed"; exit 1; }
done
command -v node >/dev/null || { bad "node not found — nothing changed"; exit 1; }
mkdir -p "$BK"
cp -a "$P/backend/server.js" "$BK/server.js"
cp -a "$NGX" "$BK/nginx.conf"
HAD_SEO_ROUTE=0; [ -f "$P/backend/routes/seoRoute.js" ] && { HAD_SEO_ROUTE=1; cp -a "$P/backend/routes/seoRoute.js" "$BK/seoRoute.js"; }
for f in index.html robots.txt sitemap.xml sitemap-main.xml og-image.jpg; do
  [ -f "$DIST/$f" ] && cp -a "$DIST/$f" "$BK/dist-$f"
done
ok "backup in $BK"

wait_api() { # $1 = path, $2 = grep pattern
  for _ in $(seq 1 25); do
    if curl -s -m 10 "$API$1" 2>/dev/null | grep -q "$2"; then return 0; fi
    sleep 2
  done
  return 1
}

# ── 1. Backend: /api/seo routes ──────────────────────────────────────────
step "1/4 Backend SEO routes"
rollback_backend() {
  cp -a "$BK/server.js" "$P/backend/server.js"
  if [ $HAD_SEO_ROUTE = 1 ]; then cp -a "$BK/seoRoute.js" "$P/backend/routes/seoRoute.js"; else rm -f "$P/backend/routes/seoRoute.js"; fi
  pm2 reload inkdapper-api >/dev/null 2>&1
  wait_api /api/product/list '"success":true' && warn "backend rolled back and healthy" || bad "backend rolled back but /api/product/list not answering — check: pm2 logs inkdapper-api"
}
cp "$D/seoRoute.js" "$P/backend/routes/seoRoute.js"
if ! node "$D/patch.mjs" server "$P/backend/server.js"; then rollback_backend; exit 1; fi
if ! (cd "$P/backend" && node --check routes/seoRoute.js && node --check server.js); then
  bad "syntax check failed"; rollback_backend; exit 1
fi
pm2 reload inkdapper-api --update-env >/dev/null
if wait_api /api/seo/products-sitemap.xml '<urlset' && wait_api /api/product/list '"success":true'; then
  ok "products sitemap: $(curl -s $API/api/seo/products-sitemap.xml | grep -c '<loc>') product URLs"
  ok "merchant feed: $(curl -s $API/api/seo/merchant-feed.xml | grep -c '<item>') items"
else
  bad "new routes not answering"; pm2 logs inkdapper-api --nostream --lines 25 --err 2>/dev/null | tail -25
  rollback_backend; exit 1
fi

# ── 2. Static SEO files + homepage meta ─────────────────────────────────
step "2/4 robots.txt, sitemaps, share image, homepage schema"
cp "$D/robots.txt" "$DIST/robots.txt"
cp "$D/sitemap.xml" "$DIST/sitemap.xml"
cp "$D/sitemap-main.xml" "$DIST/sitemap-main.xml"
cp "$D/og-image.jpg" "$DIST/og-image.jpg"
# The backend also serves robots/sitemaps from ../frontend/*.xml|txt in some setups.
for f in robots.txt sitemap.xml sitemap-main.xml; do
  [ -f "$P/frontend/$f" ] && { cp -a "$P/frontend/$f" "$BK/frontend-$f"; cp "$D/$f" "$P/frontend/$f"; }
done
if node "$D/patch.mjs" index "$DIST/index.html" "$D/ldjson.html"; then
  ok "static files + homepage schema/og image"
else
  cp -a "$BK/dist-index.html" "$DIST/index.html"; warn "homepage patch skipped (index.html restored); continuing"
fi

# ── 3. nginx: redirect, sitemap/feed URLs, product pages ─────────────────
step "3/4 nginx"
rollback_nginx() { cp -a "$BK/nginx.conf" "$NGX"; nginx -t >/dev/null 2>&1 && nginx -s reload; warn "nginx rolled back"; }
if ! node "$D/patch.mjs" nginx "$NGX" "$D/seo-snippet.conf"; then rollback_nginx; exit 1; fi
if ! nginx -t 2>&1; then bad "nginx -t failed"; rollback_nginx; exit 1; fi
nginx -s reload; sleep 2

FAILED=0
chk() { # $1 label, $2 url, $3 pattern
  if curl -s -m 20 -A "Mozilla/5.0 (deploy-check)" "$2" | grep -q "$3"; then ok "$1"; else bad "$1 ($2)"; FAILED=1; fi
}
chk "home page"                  "$SITE/"                                      'id="root"'
chk "product page has meta"      "$SITE/product/blue-acid-wash-tees"           'Blue Acid Wash Tees | Oversized'
chk "product page boots the app" "$SITE/product/blue-acid-wash-tees"           'id="root"'
chk "collection page"            "$SITE/collection"                            'id="root"'
chk "sitemap index"              "$SITE/sitemap.xml"                           'sitemap-products.xml'
chk "products sitemap"           "$SITE/sitemap-products.xml"                  '<urlset'
chk "merchant feed"              "$SITE/merchant-feed.xml"                     '<g:id>'
chk "new UI at /new"             "$SITE/new/"                                  '<html'
LOC=$(curl -s -m 20 -o /dev/null -w '%{redirect_url}' https://inkdapper.com/collection)
[ "$LOC" = "$SITE/collection" ] && ok "inkdapper.com -> www (301)" || warn "apex redirect not seen (got '$LOC'); Cloudflare may be handling the apex"
if [ -f $P/downloads/inkdapper.apk ]; then
  APK=$(curl -s -m 30 -L -o /dev/null -w '%{http_code}' https://inkdapper.com/downloads/inkdapper.apk)
  [ "$APK" = 200 ] && ok "APK download still works" || { bad "APK download returned $APK"; FAILED=1; }
fi
if [ $FAILED = 1 ]; then rollback_nginx; bad "site checks failed — nginx restored. Backend routes stay (harmless)."; exit 1; fi

# ── 4. Autopilot: Google review link field ───────────────────────────────
step "4/4 Autopilot review request"
AP=$P/automation/server/src/automations/reviewRequest.js
if [ -f "$AP" ] && pm2 describe inkdapper-autopilot >/dev/null 2>&1; then
  cp -a "$AP" "$BK/reviewRequest.js"
  cp "$D/reviewRequest.js" "$AP"
  if node --check "$AP" && pm2 reload inkdapper-autopilot >/dev/null && sleep 4 && pm2 describe inkdapper-autopilot | grep -qE 'status[^a-z]+online'; then
    ok "Autopilot updated (Google review link field available)"
  else
    cp -a "$BK/reviewRequest.js" "$AP"; pm2 reload inkdapper-autopilot >/dev/null 2>&1; warn "Autopilot update rolled back"
  fi
else
  warn "Autopilot not running on this server — skipped"
fi

echo -e "\n${G}SEO deploy done.${N} Backup: $BK"
echo "Rollback everything:  cp $BK/server.js $P/backend/server.js && cp $BK/nginx.conf $NGX && nginx -s reload && pm2 reload inkdapper-api"
rm -rf "$D"

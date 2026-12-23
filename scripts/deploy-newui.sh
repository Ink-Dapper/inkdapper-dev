#!/bin/bash
# One-command deploy of the new UI (Full App Upgrade) to www.inkdapper.com/new/
#
#   bash scripts/deploy-newui.sh          (from the repo root, in Git Bash)
#
# The old UI at / and the backend are not touched.
# Asks for the VPS root password ONCE, then on the server:
#   backs up frontend-new/dist -> installs the new build -> checks the live URLs
#   -> restores the backup automatically if any check fails
#   -> sets Cache-Control: no-cache on /new/ HTML in nginx (nginx -t checked, auto-restored on failure).
set -euo pipefail

VPS="${VPS:-root@159.198.42.243}"
REMOTE_ENV="${REMOTE_ENV:-}"   # test hook only
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/frontend-new/newui-v2/dist"
LOG="$ROOT/frontend-new/newui-v2/.deploy-last.log"
exec > >(tee "$LOG") 2>&1
echo "deploy-newui $(date)"
command -v node >/dev/null || { echo "ERROR: node not found. Run this from Git Bash (or double-click deploy-newui.cmd), not WSL bash."; exit 1; }

node "$ROOT/frontend-new/newui-v2/scripts/make-live.cjs"
BUILD="$(grep -oE "INK_CFG=\{build:'[0-9a-f]+'" "$DIST/index.html" | grep -oE "[0-9a-f]{6,}")"
[ -n "$BUILD" ] || { echo "build id not found in dist/index.html"; exit 1; }
echo "Deploying build $BUILD ($(find "$DIST" -type f | wc -l) files) to $VPS:/new/"
echo "Enter the server password when asked."

REMOTE=$(cat <<'EOS'
set -euo pipefail
D=${D:-/var/www/inkdapper-dev/frontend-new/dist}
TS=$(date +%Y%m%d-%H%M%S)
STG=/tmp/newui-$TS
BKROOT=${BKROOT:-/root/backups}
BK=$BKROOT/newui-$TS
mkdir -p "$BKROOT" "$STG"
tar -xzf - -C "$STG"
grep -q "api.js?v=$BUILD" "$STG/index.html" || { echo "payload check failed"; exit 1; }
[ -d "$D" ] || { echo "$D missing"; exit 1; }
OWN=$(stat -c %U:%G "$D")
cp -a "$D" "$BK"
echo "backup: $BK"
rollback() {
  echo "!! check failed: $1 -> restoring backup"
  rm -rf "$D" && cp -a "$BK" "$D"
  echo "restored. live /new/ is back to the previous version."
  exit 1
}
{ find "$D" -mindepth 1 -delete && cp -a "$STG"/. "$D"/ && ${CHOWN:-chown} -R "$OWN" "$D"; } || rollback "install"
rm -rf "$STG"
U=${U:-https://www.inkdapper.com}
RES=()
if [ -z "${NO_RESOLVE:-}" ] && [ "$(curl -sk -o /dev/null -w %{http_code} --max-time 10 --resolve www.inkdapper.com:443:127.0.0.1 https://www.inkdapper.com/)" = 200 ]; then
  RES=(--resolve www.inkdapper.com:443:127.0.0.1); echo "checks: direct to nginx on this server"
else echo "checks: via public URL"; fi
q() { curl -s ${RES[@]+"${RES[@]}"} -H 'Cache-Control: no-cache' --max-time 20 "$@"; }
check() {
  q "$U/new/?nc=$TS" | grep -q "api.js?v=$BUILD"                     || rollback "$1: /new/ index"
  for f in api.js app.js data.js lqip.js slots.js; do
    ct=$(q -o /dev/null -w '%{http_code} %{content_type}' "$U/new/$f?v=$BUILD")
    case "$ct" in 200\ *javascript*) ;; *) rollback "$1: $f -> $ct";; esac
  done
  ct=$(q -o /dev/null -w '%{http_code} %{content_type}' "$U/new/app.css?v=$BUILD")
  case "$ct" in 200\ text/css*) ;; *) rollback "$1: app.css -> $ct";; esac
  ct=$(q -o /dev/null -w '%{http_code} %{content_type}' "$U/new/img/logo.svg?v=$BUILD")
  case "$ct" in 200\ image/*) ;; *) rollback "$1: img/logo.svg -> $ct";; esac
  }
check nginx
# then through Cloudflare, exactly as visitors get it
RES=()
check cloudflare
q "$U/" | grep -q 'id="root"' || rollback "old UI at / changed"
echo "OK: new UI build $BUILD is live at $U/new/"
# --- HTML of /new/ must never be cached by browsers (else phones keep an old page for hours) ---
nginx_nocache() {
  [ -n "${NO_NGINX:-}" ] && { echo "nginx: skipped (test)"; return 0; }
  NF=$(grep -lE 'location[^{]*/new/' ${NGX_DIR:-/etc/nginx/sites-enabled}/* 2>/dev/null | head -1 || true)
  [ -n "$NF" ] || { echo "nginx: /new/ location not found, header step skipped"; return 0; }
  NF=$(readlink -f "$NF")
  echo "nginx: config $NF"; grep -nE 'location[^{]*/new/' "$NF" | sed 's/^/nginx:   /'
  if grep -q 'inkd_newui_expires' "$NF"; then echo "nginx: no-cache already set"; return 0; fi
  cp -a "$NF" "$BKROOT/nginx-$(basename "$NF")-$TS"
  { printf 'map $uri $inkd_newui_expires { default off; ~^/new/(.*\\.html)?$ epoch; }\n'; cat "$NF"; } > "$NF.new"
  sed -i -E 's#(location[^{]*/new/[[:space:]]*\{)#\1 expires $inkd_newui_expires;#' "$NF.new"
  cp "$NF.new" "$NF" && rm -f "$NF.new"
  ngx_undo() { echo "nginx: $1 -> config restored"; cp -a "$BKROOT/nginx-$(basename "$NF")-$TS" "$NF"; nginx -t >/dev/null 2>&1 && nginx -s reload; return 0; }
  { nginx -t 2>&1 || true; } | tail -2 | sed 's/^/nginx:   /'
  nginx -t >/dev/null 2>&1 || { ngx_undo "nginx -t failed"; return 0; }
  nginx -s reload || { ngx_undo "reload failed"; return 0; }; sleep 2
  cc=$(curl -skI --max-time 15 --resolve www.inkdapper.com:443:127.0.0.1 "https://www.inkdapper.com/new/" | grep -i '^cache-control' | tr -d '\r' || true)
  js=$(curl -skI --max-time 15 --resolve www.inkdapper.com:443:127.0.0.1 "https://www.inkdapper.com/new/app.js?v=$BUILD" | grep -i '^cache-control' | tr -d '\r' || true)
  root=$(curl -sk -o /dev/null -w %{http_code} --max-time 15 --resolve www.inkdapper.com:443:127.0.0.1 "https://www.inkdapper.com/" || true)
  echo "nginx: /new/ -> ${cc:-none} | app.js -> ${js:-none} | / -> $root"
  case "$cc" in *no-cache*) ;; *) ngx_undo "header missing"; return 0;; esac
  [ "$root" = 200 ] || { ngx_undo "root not 200"; return 0; }
  echo "nginx: OK, /new/ HTML is now no-cache"
}
nginx_nocache
echo "rollback later with:  rm -rf $D && cp -a $BK $D"
EOS
)

B64=$(printf %s "$REMOTE" | base64 | tr -d "\n")
tar -C "$DIST" -czf - . | ${SSH_CMD:-ssh -o StrictHostKeyChecking=accept-new} "$VPS" "BUILD=$BUILD $REMOTE_ENV bash -c \"\$(echo $B64 | base64 -d)\""

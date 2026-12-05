#!/bin/bash
# =============================================================================
# AI Autopilot — one-time VPS setup (nginx site + HTTPS certificate)
#
# Usage (on the VPS, from the project root):
#   sudo bash scripts/setup-vps-autopilot.sh
#
# Safe to re-run. It never touches the existing inkdapper.conf, and it reloads
# nginx only after `nginx -t` passes.
#
# Prerequisite: a DNS A record  autopilot.inkdapper.com → this VPS's IP.
# =============================================================================

set -e

DOMAIN="autopilot.inkdapper.com"
PROJECT_PATH="$(cd "$(dirname "$0")/.." && pwd)"
CONF_SRC="$PROJECT_PATH/nginx/$DOMAIN.conf"
CONF_DST="/etc/nginx/sites-available/$DOMAIN.conf"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()  { echo -e "${GREEN}[INFO]${NC}  $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

[ "$(id -u)" -ne 0 ] && error "Run with sudo."
[ -f "$CONF_SRC" ] || error "Missing $CONF_SRC"

mkdir -p /var/log/pm2

# ── 1. DNS check ──────────────────────────────────────────────────────────
SERVER_IP=$(curl -s -4 https://ifconfig.me || true)
DNS_IP=$(getent hosts "$DOMAIN" | awk '{print $1}' | head -1 || true)
if [ -z "$DNS_IP" ]; then
  error "$DOMAIN does not resolve yet. Add a DNS A record: $DOMAIN → ${SERVER_IP:-<this VPS IP>}, wait a few minutes, then re-run."
fi
if [ -n "$SERVER_IP" ] && [ "$DNS_IP" != "$SERVER_IP" ]; then
  warn "$DOMAIN points to $DNS_IP but this VPS is $SERVER_IP (fine if you use a proxy/CDN)."
fi
info "DNS OK: $DOMAIN → $DNS_IP"

# ── 2. nginx site (only installed the first time — certbot edits it later) ─
if [ ! -f "$CONF_DST" ]; then
  cp "$CONF_SRC" "$CONF_DST"
  info "Installed $CONF_DST"
else
  info "$CONF_DST already exists — leaving it (it may contain certbot's SSL block)"
fi
ln -sf "$CONF_DST" "/etc/nginx/sites-enabled/$DOMAIN.conf"
nginx -t || error "nginx config test failed — nothing was reloaded"
systemctl reload nginx
info "nginx reloaded"

# ── 3. HTTPS certificate ──────────────────────────────────────────────────
if [ -d "/etc/letsencrypt/live/$DOMAIN" ]; then
  info "Certificate already exists for $DOMAIN"
else
  certbot --nginx -d "$DOMAIN" --non-interactive --redirect --agree-tos --register-unsafely-without-email \
    || certbot --nginx -d "$DOMAIN" --redirect
  info "HTTPS enabled for $DOMAIN"
fi

# ── 4. Health check ───────────────────────────────────────────────────────
sleep 1
CODE=$(curl -s -o /dev/null -w "%{http_code}" "https://$DOMAIN/api/health" || true)
if [ "$CODE" = "200" ]; then
  info "Autopilot is live at https://$DOMAIN"
else
  warn "https://$DOMAIN/api/health returned $CODE — start it with: pm2 startOrReload ecosystem.config.cjs --env production"
fi

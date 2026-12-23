#!/bin/bash
# One-command SEO deploy for www.inkdapper.com.
#
#   bash scripts/deploy-seo.sh            (from the repo root, in Git Bash)
#
# Asks for the VPS root password ONCE, then on the server:
#   backs up -> adds /api/seo routes -> sitemaps/robots/share image -> nginx
#   -> checks the live site -> rolls back automatically if any check fails.
# Safe to run twice: every patch is idempotent.
set -euo pipefail

VPS="${VPS:-root@159.198.42.243}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp "$ROOT/backend/routes/seoRoute.js"                              "$STAGE/"
cp "$ROOT/nginx/seo-snippet.conf"                                  "$STAGE/"
cp "$ROOT/frontend/robots.txt"                                     "$STAGE/"
cp "$ROOT/frontend/sitemap.xml"                                    "$STAGE/"
cp "$ROOT/frontend/public/og-image.jpg"                            "$STAGE/"
cp "$ROOT/automation/server/src/automations/reviewRequest.js"      "$STAGE/"
cp "$ROOT/scripts/seo-deploy/patch.mjs" "$ROOT/scripts/seo-deploy/remote.sh" "$STAGE/"

# The live storefront is the older build without /blog and /bulk: leave those out
# of its sitemap until that build is released (else Google sees soft-404s).
node -e '
const fs=require("fs");
const s=fs.readFileSync(process.argv[1],"utf8");
const out=s.replace(/\s*<url>\s*<loc>https:\/\/www\.inkdapper\.com\/(blog|bulk)[^<]*<\/loc>[\s\S]*?<\/url>/g,"");
if(!/<urlset/.test(out)||out.split("<url>").length!==out.split("</url>").length) throw new Error("sitemap-main filter broke the XML");
fs.writeFileSync(process.argv[2],out);
' "$ROOT/frontend/sitemap-main.xml" "$STAGE/sitemap-main.xml"

# The homepage JSON-LD block from frontend/index.html.
node -e '
const fs=require("fs");
const m=fs.readFileSync(process.argv[1],"utf8").match(/<script type="application\/ld\+json">[\s\S]*?<\/script>/);
if(!m||!m[0].includes("OnlineStore")) throw new Error("ld+json block not found");
fs.writeFileSync(process.argv[2],m[0]);
' "$ROOT/frontend/index.html" "$STAGE/ldjson.html"

echo "Live sitemap-main: $(grep -c '<url>' "$STAGE/sitemap-main.xml") pages (blog/bulk held back)"
echo "Deploying to $VPS — enter the server password when asked."

PAYLOAD="$(tar -C "$STAGE" -czf - . | base64 | tr -d '\n')"
{
  echo "rm -rf /tmp/seo-deploy && mkdir -p /tmp/seo-deploy"
  echo "echo '$PAYLOAD' | base64 -d | tar -xzf - -C /tmp/seo-deploy"
  echo "sed -i 's/\r$//' /tmp/seo-deploy/remote.sh"
  echo "bash /tmp/seo-deploy/remote.sh"
} | ${SSH_CMD:-ssh -o StrictHostKeyChecking=accept-new} "$VPS" 'bash -s'

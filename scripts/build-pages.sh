#!/usr/bin/env bash
# Static export for GitHub Pages.
#
# The app has two faces:
#   - server mode (dev / Node deploy): API routes, Prisma, admin backend
#   - pages export (GitHub Pages): pure static storefront + SEO
#
# Dynamic API routes ([id] handlers) cannot be exported statically, so the
# api/ directory is moved aside for the duration of the build and restored
# afterwards (also on failure, via the EXIT trap). The static /admin page
# stays in the export and explains that a server is required.
set -euo pipefail

# Static export does not touch the database, but env validation requires
# the variable names to exist; provide placeholders when .env is absent.
# (The export contains no server runtime — these values never ship.)
export DATABASE_URL="${DATABASE_URL:-postgresql://placeholder:placeholder@localhost:5432/placeholder}"
export SESSION_SECRET="${SESSION_SECRET:-static-export-placeholder-not-used-0123456789}"
export DIRECT_DATABASE_URL="${DIRECT_DATABASE_URL:-$DATABASE_URL}"
export SITE_URL="https://deepmindq.github.io/Dhara"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

API_SRC="src/app/api"
API_BAK=".build-excluded/api"
PRODUCT_SRC="src/app/products/[slug]/page.tsx"
PRODUCT_BAK=".build-excluded/product-page.tsx"

restore() {
  if [ -f "$PRODUCT_BAK" ]; then mv "$PRODUCT_BAK" "$PRODUCT_SRC"; fi
  if [ -d "$API_BAK" ]; then
    rm -rf "$API_SRC"
    mv "$API_BAK" "$API_SRC"
    rmdir .build-excluded 2>/dev/null || true
  fi
}
trap restore EXIT

if [ -d "$API_SRC" ]; then
  rm -rf ".build-excluded"
  mkdir -p ".build-excluded"
  mv "$API_SRC" "$API_BAK"
fi

mkdir -p .build-excluded
cp "$PRODUCT_SRC" "$PRODUCT_BAK"
# Only the static preview enumerates bundled product slugs.
node --input-type=module - "$PRODUCT_SRC" <<'JS'
import fs from "node:fs";
const p=process.argv[2];
const original=fs.readFileSync(p,"utf8");
const marker='export const dynamic="force-dynamic";';
if(!original.includes(marker))throw Error("Product route export marker missing");
fs.writeFileSync(p,original.replace(marker,'import {CATALOG} from "@/lib/catalog";\nexport function generateStaticParams(){return CATALOG.map(p=>({slug:p.slug}));}'));
JS
# Use the supported webpack compiler consistently for server and static builds.
node scripts/build-header-logo.mjs
PAGES_EXPORT=1 next build --webpack
touch out/.nojekyll

# Next 16 emits `admin.html` + `admin/` payload dirs; GitHub Pages needs
# admin/index.html and account/index.html so clean URLs resolve.
for route in admin account demo/admin demo/customer admin/setup policies/privacy policies/terms policies/shipping policies/cancellation policies/refund policies/returns; do
  if [ -f "out/${route}.html" ]; then
    mkdir -p "out/${route}"
    cp "out/${route}.html" "out/${route}/index.html"
  fi
done
if [ -d out/products ]; then
  for file in out/products/*.html; do
    [ -f "$file" ] || continue
    mkdir -p "${file%.html}"
    cp "$file" "${file%.html}/index.html"
  done
fi

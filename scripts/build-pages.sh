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
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

API_SRC="src/app/api"
API_BAK=".build-excluded/api"

restore() {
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

PAGES_EXPORT=1 next build
touch out/.nojekyll

# Next 16 emits `admin.html` + `admin/` payload dir; GitHub Pages needs
# admin/index.html so /Dhara/admin resolves as a clean URL.
if [ -f out/admin.html ]; then
  mkdir -p out/admin
  cp out/admin.html out/admin/index.html
fi

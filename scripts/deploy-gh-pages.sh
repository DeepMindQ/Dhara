#!/bin/bash
# Dhara Naturals — one-command deploy to GitHub Pages.
#
# GitHub Pages serves this repo from the `gh-pages` branch (root path),
# so we ship the static export (`out/`) there as an orphan commit.
#
# Usage:
#   bun run deploy            (build + push in one go)
#   or manually:
#   bun run build:pages && scripts/deploy-gh-pages.sh
#
# Auth uses the stored credential helper (scripts/.git-creds), which the
# sandbox configured for https://github.com/DeepMindQ/Dhara.git.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$(pwd)"
CRED="${ROOT}/scripts/.git-creds"

if [ ! -f out/index.html ]; then
  echo "out/ is missing or stale — building first: bun run build:pages"
  exit 1
fi
if [ ! -f "${CRED}" ]; then
  echo "credential file ${CRED} not found — cannot push."
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git init -q -b gh-pages "$TMP"
cp -a out/. "$TMP"/
git -C "$TMP" add -A
git -C "$TMP" \
  -c user.email="z@container" -c user.name="Z User" \
  commit -qm "Deploy: $(date '+%Y-%m-%d %H:%M') — static export of Dhara Naturals"
git -C "$TMP" remote add origin https://github.com/DeepMindQ/Dhara.git
git -C "$TMP" \
  -c credential.helper="store --file=${CRED}" \
  push -f origin gh-pages

echo "✓ Deployed to gh-pages."
echo "  Live at https://deepmindq.github.io/Dhara/ — Pages rebuilds automatically (~1-2 min)."

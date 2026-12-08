#!/usr/bin/env bash
# v1.63 (+ Classic back-button): build the frozen Classic (Season 1) from the v1.62 commit, for /ember-crypt/classic/ on gh-pages.
# usage: scripts/classic-freeze.sh <v1.62 commit> <out dir>   (run from a Season 2 checkout; needs node_modules and .env.local)
set -euo pipefail
REF=${1:-f20f519}
OUT=${2:-/tmp/ec-classic-dist}
HERE=$(cd "$(dirname "$0")/.." && pwd)
WT=/tmp/ec-classic-src
rm -rf "$WT" && git -C "$HERE" worktree add -f --detach "$WT" "$REF" >/dev/null
ln -s "$HERE/node_modules" "$WT/node_modules"
[ -f "$HERE/.env.local" ] && cp "$HERE/.env.local" "$WT/.env.local"
node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs';
import { patchClassicSw, patchClassicVite, patchClassicHeroes, patchClassicCss } from '$HERE/scripts/classic-patch.mjs';
writeFileSync('$WT/public/sw.js', patchClassicSw(readFileSync('$WT/public/sw.js', 'utf8')));
writeFileSync('$WT/vite.config.ts', patchClassicVite(readFileSync('$WT/vite.config.ts', 'utf8')));
writeFileSync('$WT/src/heroes.ts', patchClassicHeroes(readFileSync('$WT/src/heroes.ts', 'utf8')));
writeFileSync('$WT/src/styles.css', patchClassicCss(readFileSync('$WT/src/styles.css', 'utf8')));
"
(cd "$WT" && npx vite build --outDir "$OUT" --emptyOutDir >/dev/null)
echo "classic built from $REF into $OUT"

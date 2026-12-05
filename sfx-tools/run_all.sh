#!/bin/sh
# rebuild everything for the sfx v2 prototype (run from the repo root)
set -e
npx vite-node sfx-tools/names.ts
npx vite-node sfx-tools/trace.ts > /dev/null
EC_SFX_WAVS=1 python3 sfx-tools/make_sfx.py
python3 sfx-tools/compare.py
python3 sfx-tools/skill_reels.py > /dev/null
python3 sfx-tools/credits.py

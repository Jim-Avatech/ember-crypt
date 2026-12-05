# VFX mocks (NOT shipped): Earthquake, Ground Stomp, Chain Blades, Berserker hair
Pick variants by URL on a `?debug` build: `?quakefx=a|b &stompfx=a|b &chainsfx=a|b &hairfx=a|b` (default off = current game).
Stills are here; mp4 clips live on James's box in the same folder name (ember-crypt/screenshots/quake-stomp-mocks/).
Capture: `node scripts/vfx-mocks.mjs <quake|stomp|chains|hair> <a|b> [outDir]` (dev server on :5185). Perf: `node scripts/vfx-perf.mjs`.

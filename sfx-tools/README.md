# sfx v2 sound tools (the default sound set since v1.40)

- Default since v1.40. `?sfx=classic` plays the old v1 synth for a session (debug/compare). The sprite is bundled by Vite (hashed name under assets/), so the service worker caches it like any build file.
- Sources: CC0 packs in /workspace/side-projects/ember-crypt-sfx-media/sources (not committed). Credits: src/assets/sfx/CREDITS.md.
- `sfx-tools/run_all.sh` rebuilds: skill trace -> sprite (src/assets/sfx/sfx.mp3 + sfx.json) -> src/sfxV2Map.ts -> reels + catalogue in ember-crypt-sfx-media.
- recipes.py = every sound group (what it is, how it is layered, voice cap, gap, priority). rules.py = (old sound name, context) -> group.
- Game side: Game.sfxCtx / Game.snd() add a context (skill id, weapon kind, species|rank, item quality...) to the old sound names.
  New v2-only names: "spellhit", "meteor_fall" (the v1 synth ignores unknown names).
- Checks: npx vite-node sfx-tools/trace.ts; node sfx-tools/browser-check.mjs; node sfx-tools/ingame-check.mjs (dev server on :5180).

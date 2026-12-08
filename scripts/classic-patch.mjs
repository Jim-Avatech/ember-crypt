// v1.63: the only changes the frozen Classic (Season 1 = v1.62) build gets so it can live at /ember-crypt/classic/ beside Season 2:
// its own base path, and its own service-worker caches (so neither season's worker deletes or prunes the other's files).
// Used by scripts/classic-freeze.sh on a v1.62 checkout; tested in tests/v1-63.test.ts.
export const CLASSIC_BASE = "/ember-crypt/classic/";

function must(src, re, to, what) {
  if (!re.test(src)) throw new Error(`classic patch: ${what} not found`);
  return src.replace(re, to);
}

/** public/sw.js: Classic caches are ember-crypt-classic-*, and activate deletes only its own old ones */
export function patchClassicSw(src) {
  let s = must(src, /const SHELL = "ember-crypt-shell-v\d+";/, 'const SHELL = "ember-crypt-classic-shell-v1";', "SHELL");
  s = must(s, /const ASSETS = "ember-crypt-assets";/, 'const ASSETS = "ember-crypt-classic-assets";', "ASSETS");
  s = must(
    s,
    /for \(const k of await caches\.keys\(\)\) if \(!KEEP\.includes\(k\)\) await caches\.delete\(k\);/,
    'for (const k of await caches.keys()) if (k.startsWith("ember-crypt-classic-") && !KEEP.includes(k)) await caches.delete(k);',
    "activate cleanup",
  );
  return "/* Classic (Season 1, frozen v1.62) at /ember-crypt/classic/: own caches (ember-crypt-classic-*), scope ./classic/. Season 2's worker leaves all of it alone. */\n" + s;
}

/** vite.config.ts: base path */
export function patchClassicVite(src) {
  return must(src, /base: "\/ember-crypt\/"/, `base: "${CLASSIC_BASE}"`, "vite base");
}

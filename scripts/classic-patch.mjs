// v1.63: the only changes the frozen Classic (Season 1 = v1.62) build gets so it can live at /ember-crypt/classic/ beside Season 2:
// its own base path, and its own service-worker caches (so neither season's worker deletes or prunes the other's files).
// Dec 7 2026 (James): Classic gets a "Season 2 ›" button on its hero select (beside Dashboard), so players can go back to
// Season 2. It is styled like Season 2's "Classic Season 1 ›" button. Classic's cache is bumped to classic-shell-v2.
// Used by scripts/classic-freeze.sh on a v1.62 checkout; tested in tests/v1-63.test.ts.
export const CLASSIC_BASE = "/ember-crypt/classic/";
/** Classic's own shell cache: v2 since the "Season 2 ›" button (installed copies pick the button up on their next open) */
export const CLASSIC_SHELL = "ember-crypt-classic-shell-v2";

export const SEASON2_BTN = `<button class="gbtn sp-s2btn" data-hact="season2">Season 2 <small>›</small></button>`;

function must(src, re, to, what) {
  if (!re.test(src)) throw new Error(`classic patch: ${what} not found`);
  return src.replace(re, to);
}

/** public/sw.js: Classic caches are ember-crypt-classic-*, and activate deletes only its own old ones */
export function patchClassicSw(src) {
  let s = must(src, /const SHELL = "ember-crypt-shell-v\d+";/, `const SHELL = "${CLASSIC_SHELL}";`, "SHELL");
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

/** src/heroes.ts: "Season 2 ›" beside Dashboard on the hero list and on the empty New hero screen; opens Season 2 */
export function patchClassicHeroes(src) {
  let s = must(src, /export class HeroSelect/, (m) => "\nconst SEASON2_BTN = `" + SEASON2_BTN + "`;\n\n" + m, "module const");
  s = must(s, /<div class="hbtns"><button class="gbtn hot" data-hact="dash">📊 Dashboard<\/button>\$\{this\.closable/, '<div class="hbtns"><button class="gbtn hot" data-hact="dash">📊 Dashboard</button>${SEASON2_BTN}${this.closable', "list buttons");
  s = must(s, /\$\{heroes\.length \? "" : `<button class="gbtn hot" data-hact="dash">📊 Dashboard<\/button>`\}/, () => '${heroes.length ? "" : `<button class="gbtn hot" data-hact="dash">📊 Dashboard</button>${SEASON2_BTN}`}', "new-hero buttons");
  s = must(
    s,
    /\n    else if \(a === "dash"\) \{\n/,
    `\n    else if (a === "season2") {
      // Classic back-button: save, then go to Season 2 (one folder up from this build's base). A plain navigation also works
      // from the installed Home Screen app. Classic's worker only covers /classic/, so Season 2's own worker answers it.
      window.dispatchEvent(new Event("pagehide"));
      location.href = new URL("../", location.origin + import.meta.env.BASE_URL).href;
      return;
    } else if (a === "dash") {
`,
    "dash click handler",
  );
  return s;
}

/** src/styles.css: the same look as Season 2's "Classic Season 1 ›" button */
export function patchClassicCss(src) {
  return src.trimEnd() + "\n\n/* Classic back-button: same look as Season 2's Classic Season 1 button */\n.sp-s2btn { display: inline-flex; align-items: center; gap: 6px; color: #c9d6ec !important; border-color: #5a6a8a !important; }\n.sp-s2btn small { font-size: 12px; font-family: system-ui, sans-serif; opacity: 0.85; }\n";
}

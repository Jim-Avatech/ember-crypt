/**
 * art/kit-all-mocks: ?kit=2 draws EVERY screen in the game-UI kit (gold-trimmed frames, one tab look, one button look).
 * MOCKS ONLY. Without the flag nothing here does anything and every screen is today's. The class on <html> is what the
 * CSS (.k2 ...) hangs on, so overlays outside #app (hero select, What's new, nickname, report form) get it too.
 */
export const K2: boolean = (() => {
  try {
    return new URLSearchParams(location.search).get("kit") === "2";
  } catch {
    return false;
  }
})();
if (K2 && typeof document !== "undefined") document.documentElement.classList.add("k2");

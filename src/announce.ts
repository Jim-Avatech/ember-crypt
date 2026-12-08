/**
 * v1.18: the "A new version is live" announcement. The first time a player opens a version newer than the last one they
 * saw, a modal shows that version's patch notes (all the notes since their last-seen version if they skipped some, newest
 * first, capped) before play, with one big Play button. The last-seen version lives in its own localStorage key, apart from
 * the hero save (no save change). A brand-new player's first launch records the version silently and shows nothing.
 */
import type { PatchNote } from "./data/patchNotes";
import type { KV } from "./metrics";

export const LAST_SEEN_KEY = "ember-crypt-last-seen-ver";
/** players from before announcements existed have no last-seen version: they last saw the release before this one shipped */
export const LEGACY_LAST_SEEN = "1.16";
/** at most this many versions in one announcement (the rest are one line pointing at Settings) */
export const MAX_VERSIONS = 5;
export const FOOTER = "All patch notes can be viewed in Settings.";

/** "1.9.2" < "1.10" < "1.10.1": numeric, segment by segment (a missing segment is 0) */
export function compareVersions(a: string, b: string): number {
  const pa = String(a).split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b).split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export interface Plan {
  current: string;
  /** newest first, at most MAX_VERSIONS */
  notes: PatchNote[];
  /** how many older unseen versions were left out */
  more: number;
}

/** the notes newer than `lastSeen` and no newer than `current`, newest first, capped */
export function notesSince(all: PatchNote[], lastSeen: string, current: string): { notes: PatchNote[]; more: number } {
  const unseen = all
    .filter((n) => compareVersions(n.version, lastSeen) > 0 && compareVersions(n.version, current) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version));
  return { notes: unseen.slice(0, MAX_VERSIONS), more: Math.max(0, unseen.length - MAX_VERSIONS) };
}

function read(store: KV | null): string | null {
  try {
    const v = store?.getItem(LAST_SEEN_KEY);
    return v && /^\d+(\.\d+)*$/.test(v) ? v : null;
  } catch {
    return null;
  }
}
function write(store: KV | null, v: string) {
  try {
    store?.setItem(LAST_SEEN_KEY, v);
  } catch {
    /* private mode: it may show again next time, which is harmless */
  }
}

/**
 * Decide what to announce, and record the current version as seen right away (so closing the app counts, and it shows once).
 * `firstEver`: nothing of this game exists on the device yet.
 */
export function planAnnouncement(o: { store: KV | null; current: string; notes: PatchNote[]; firstEver: boolean }): Plan | null {
  const last = read(o.store);
  if (last === null && o.firstEver) {
    write(o.store, o.current); // a new player: nothing to announce, just remember
    return null;
  }
  const since = last ?? LEGACY_LAST_SEEN;
  if (compareVersions(since, o.current) >= 0) return null; // already seen it (or a newer build was opened before)
  const { notes, more } = notesSince(o.notes, since, o.current);
  write(o.store, o.current);
  if (!notes.length) return null;
  return { current: o.current, notes, more };
}

/** "first ever launch": no last-seen version and no hero save, last-slot or settings on the device (ask before anything else writes) */
export function isFirstEverLaunch(store: { length: number; key(i: number): string | null; getItem(k: string): string | null } | null): boolean {
  try {
    if (!store) return false;
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i) ?? "";
      if (k === LAST_SEEN_KEY) return false;
      if (/^ember-crypt-(s2-)?(save|last-slot|settings)/.test(k)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------------------------- the modal
let el: HTMLElement | null = null;
export const announcementOpen = () => !!el;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function openAnnouncement(plan: Plan, onClose: () => void) {
  if (el) return;
  const root = document.createElement("div");
  root.className = "announce";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", `A new version is live: v${plan.current}`);
  const body = plan.notes
    .map((n) => `<section class="annver"><h3>v${esc(n.version)} <span>${esc(n.title)}</span></h3><ul>${n.notes.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>`)
    .join("");
  const more = plan.more ? `<p class="annmore">…and ${plan.more} older version${plan.more === 1 ? "" : "s"}. They're in Settings too.</p>` : "";
  root.innerHTML = `<div class="annbox">
    <div class="annhead"><b>A new version is live: v${esc(plan.current)}</b></div>
    <div class="annscroll" tabindex="0">${body}${more}</div>
    <div class="annfoot"><button type="button" class="gbtn hot annplay" id="ann-play">Play</button><p>${FOOTER}</p></div>
  </div>`;
  document.body.appendChild(root);
  el = root;
  const close = () => {
    if (!el) return;
    document.removeEventListener("keydown", onKey, true);
    root.remove();
    el = null;
    onClose();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Enter") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  root.querySelector("#ann-play")!.addEventListener("click", close);
}

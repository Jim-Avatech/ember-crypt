import { stackPotions } from "./inventory";
import { CLASS_NAME, SEASON, SKILLS, isSeasonClass } from "./data/skills";
import "./styles.css";
import { AFFIXES, craftAffix, enchant, mergeDuplicateMods, rollDrop } from "./data/affixes";
import { ITEM_BASES, lookOf, makeItem, migrateItem } from "./data/items";
import type { HeroClass } from "./data/skills";
import { HeroSelect, type HeroCard } from "./heroes";
import { Sfx } from "./audio";
import { SfxV2 } from "./audioV2";
import { Game, type GameEvents, type SaveData, isHeroClass } from "./game";
import { Input } from "./input";
import { LOW_LIFE, Renderer } from "./render";
import {
  canSave, clearGame, exportCode, importCode, lastSavedAt, listBackups, loadBackup, loadFromIdb, loadGame, loadSettings, cleanSettings,
  keepDamaged, pauseSaving, requestPersist, saveGame, saveSettings, lastFileBackup, markFileBackup, backupFileName, takeBackupReminder,
  setSlot, lastSlot, currentSlot, listHeroes, readSlot, freeSlot, loadSharedStash, saveSharedStash, parseSave, seasonCopy, classicOnlyHeroes,
  MAX_HEROES, deleteHero, deletedAt,
} from "./save";
import { Cloud, cloudConfig } from "./cloud";
import { Telemetry } from "./telemetry";
import { MetricsClient, joinError, metricsConfig } from "./metrics";
import { nickPromptOpen, openNickPrompt } from "./nickPrompt";
import { ActionLog, FeedbackQueue, FeedbackService, PromptGate, buildContext, makeReport, type FbCategory } from "./feedback";
import { feedbackOpen, openReportForm, showFeedbackCard, showFeedbackToast, type CardKind } from "./feedbackUi";
import { GAME_VERSION, PATCH_NOTES } from "./data/patchNotes";
import { announcementOpen, isFirstEverLaunch, openAnnouncement, planAnnouncement } from "./announce";
import { Ui } from "./ui";


// v1.18: is this the very first launch on this device? Asked before anything else writes (the announcement skips new players)
const FIRST_EVER = (() => {
  try {
    return isFirstEverLaunch(window.localStorage);
  } catch {
    return false;
  }
})();

const app = document.getElementById("app")!;
app.innerHTML = `<canvas id="view"></canvas><canvas id="fx"></canvas>`;
const canvas = document.getElementById("view") as HTMLCanvasElement;
const fxCanvas = document.getElementById("fx") as HTMLCanvasElement;

const settings = loadSettings();
const sfx = new Sfx();
sfx.enabled = settings.sound;
// v1.40: recorded sound set (sfx v2) is the default. ?sfx=classic plays the old synth for this session (compare/debug).
if (new URLSearchParams(location.search).get("sfx") !== "classic") {
  try {
    localStorage.removeItem("ec_sfx"); // the prototype's opt-in flag is retired
  } catch {
    /* private mode */
  }
  sfx.v2 = new SfxV2();
  void sfx.v2.load().catch(() => {
    sfx.v2 = null; // no sprite (offline first run, old browser): keep the v1 synth
  });
}
const renderer = new Renderer(canvas, fxCanvas);
renderer.shakeOn = settings.shake;
const input = new Input(canvas);

// v1.11: play stats are part of playing: recorded on the device, and uploaded under the player's nickname once they have one
// (see syncSender() below). The one choice is to turn them off in Settings.
const tele = new Telemetry({
  store: (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })(),
  ver: GAME_VERSION,
  season: SEASON,
});
// v1.10: the optional link to the stats server (null when this build has no server settings)
const mcfg = metricsConfig(import.meta.env as Record<string, unknown>);
const mclient = mcfg ? new MetricsClient(mcfg, tele.storage) : null;
/** plug the uploader in while stats are on and this device has a nickname (until then events wait on the device) */
function syncSender() {
  tele.setSender(mclient && mclient.joined && tele.sharing ? mclient.sender() : null);
}
syncSender();
// v1.17: Report / Feedback. The action log is a short in-memory ring that only leaves the device inside a report the player sends.
const actionLog = new ActionLog();
const fbSvc = mclient ? new FeedbackService(new FeedbackQueue(tele.storage), (r) => mclient.sendFeedback(r as unknown as Record<string, unknown>)) : null;
const fbGate = new PromptGate(tele.storage);
let fbPending: { kind: CardKind; at: number } | null = null;
let adminOpen = false;
let dirty = false;
/** sfx v2: the context of the sound being played (the game may not exist yet while it is being built) */
function sfxCtxNow(): string {
  try {
    return game ? game.sfxCtx : "";
  } catch {
    return "";
  }
}
const events: GameEvents = {
  metric: (type, ctx, data) => {
    actionLog.push(type, data);
    tele.track(type, ctx, data);
  },
  sound: (n) => sfx.play(n, sfxCtxNow()),
  toast: (t) => ui.toast(t),
  changed: () => {
    dirty = true;
    scheduleSave();
    ui.refresh();
  },
  died: () => {
    input.reset();
    if (fbSvc) fbPending = { kind: "death", at: Date.now() };
    setTimeout(() => ui.showDeath(), 900);
  },
  levelUp: (lvl) => {
    ui.toast(`Level ${lvl}! +1 skill point, +5 stat points`);
    const tabsBefore = game.stashUnlocked();
    refreshStashUnlock();
    if (game.stashUnlocked() > tabsBefore) setTimeout(() => ui.toast("A new town stash tab is open", 4000), 2900);
    setTimeout(() => doSave(true), 0);
    remindBackup(3500);
  },
  bossKilled: () => {
    remindBackup(4500);
    if (fbSvc && !fbPending) fbPending = { kind: "boss", at: Date.now() };
  },
  shake: (a) => (renderer.shake = Math.max(renderer.shake, a)),
};

const params = new URLSearchParams(location.search);
// test/debug switches only work in dev builds or with ?debug
const DEBUG = import.meta.env.DEV || params.has("debug");
const fresh = DEBUG && params.has("new");
// v1.63 Season 2: the first launch copies (never moves) the Classic heroes of the Season 2 classes and the shared stash
const seasonCopied = seasonCopy();
// v1.0: open the hero played last (slot 1 = the original hero, so an existing save is simply hero #1)
setSlot(DEBUG && params.has("slot") ? Number(params.get("slot")) : lastSlot());
if (fresh) clearGame();
type BootShell = { ok(): void; show(title: string, detail?: string): void; done: boolean; after?: boolean };
const boot = (window as unknown as { __ecBoot?: BootShell }).__ecBoot;
const loaded = fresh ? null : loadGame();
let saved = loaded?.data ?? null;
// v1.63: the hero select opens first; with no hero in this slot, the game behind it is a stand-in that is never saved
// (so closing the app on hero select can't write a level 1 hero into a free slot)
const showSelect = !DEBUG || params.has("select");
let standIn = !saved && showSelect;
/** v0.8.1: if a save can't be turned into a game, keep it (as the damaged copy) and try the backups instead of crashing. */
function startGame(): Game {
  const seed = DEBUG && params.has("seed") ? Number(params.get("seed")) : undefined;
  try {
    return new Game(events, saved, seed, saved ? undefined : showSelect ? { cls: "wizard", name: "" } : undefined);
  } catch (err) {
    console.error("Ember Crypt: save failed to load", err);
    keepDamaged();
    for (const b of listBackups()) {
      const d = loadBackup(b.key);
      if (!d) continue;
      try {
        const g = new Game(events, d, seed);
        saved = d;
        setTimeout(() => ui.toast(`Your save couldn't be opened, so your level ${d.player.level} backup was loaded. The original is kept.`, 8000), 800);
        return g;
      } catch {
        /* try the next one */
      }
    }
    boot?.show("Your save couldn't be opened by this version. It is kept on this phone; use Export save to keep a copy.", String((err as Error)?.message ?? err));
    pauseSaving();
    throw err;
  }
}
const cloudCfg = cloudConfig(import.meta.env as Record<string, string | undefined>, location.search);
const cloud = cloudCfg ? new Cloud(cloudCfg) : null;
cloud?.setSlot(currentSlot());
let game = startGame();
syncStash();
tele.setHero(game.player.hid, game.player.cls);

const ui = new Ui(app, () => game, input, settings, {
  report: fbSvc ? () => openFeedback("bug") : undefined,
  settingsChanged: () => {
    saveSettings(settings);
    sfx.setEnabled(settings.sound); // v1.22: off → on rebuilds the audio inside this tap
    renderer.shakeOn = settings.shake;
    applyAuto();
    scheduleSave();
    ui.updateJoystick();
  },
  dashboard: () => {
    location.hash = "#/admin";
  },
  stats: {
    enabled: () => tele.enabled,
    set: (on) => {
      tele.setConsent(on);
      if (on) game.metricSnapshot("consent");
      syncSender();
    },
    info: () => {
      const m = Math.round(tele.playToday() / 60);
      return `Today: ${m} min played · ${tele.queued} event${tele.queued === 1 ? "" : "s"} stored${tele.droppedCount ? ` (${tele.droppedCount} oldest dropped)` : ""} · ${tele.senderName === "none" ? "not shared" : "shared with the developer"}`;
    },
    clear: () => tele.clear(),
    share: mclient
      ? {
          state: () => ({ joined: mclient.joined, nickname: mclient.account?.nickname ?? "" }),
          setNickname: async (nick) => {
            const had = mclient.joined;
            const r = had ? await mclient.rename(nick) : await mclient.join(nick);
            if (!r.ok) return joinError(r.error);
            if (!had) {
              if (!tele.enabled) tele.setConsent(true); // choosing a nickname means sharing
              tele.markTold();
              syncSender();
              game.metricSnapshot("consent");
              void tele.flush(true);
            }
            return null;
          },
          deleteMine: async () => {
            const r = await mclient.deleteMine();
            if (!r.ok) return joinError(r.error);
            tele.setConsent(false); // stop, and wipe what was waiting to be sent
            syncSender();
            return null;
          },
          dashboard: () => {
            location.hash = "#/admin";
          },
        }
      : undefined,
  },
  newGame: () => {
    // start THIS hero over (same slot and class); the old one goes into this slot's backups
    const hero = { cls: game.player.cls, name: game.player.name };
    game.metricEnd("restart");
    clearGame();
    game = new Game(events, null, undefined, hero);
    tele.setHero(game.player.hid, game.player.cls);
    syncStash();
    applyAuto();
    doSave();
    ui.refresh();
    ui.toast(`A new ${hero.name} enters the Ember Crypt (your old hero is in the backups)`);
  },
  heroes: () => heroSelect.show({ closable: true }),
  classic: () => void openClassic(),
  classicHeroes: () => (classicCount ??= classicOnlyHeroes().length),
  save: {
    lastSaved: () => lastSavedAt(),
    canSave: () => canSave(),
    exportCode: () => exportCode(withSettings()),
    exportJson: () => JSON.stringify(bundle(), null, 1),
    importCode: (text: string) => seasonImport(text),
    whyNot: () => importWhy,
    backups: () => listBackups(),
    loadBackup: (key: string) => loadBackup(key),
    replace: (d: SaveData) => replaceGame(d),
    lastFileBackup: () => lastFileBackup(),
    markFileBackup: () => markFileBackup(),
    fileName: () => backupFileName(game.player.level, new Date(), game.player.cls),
    cloud: cloud ? cloudHooks(cloud) : undefined,
  },
  click: () => sfx.play("click"),
  testSound: () => sfx.test(),
  soundState: () => sfx.state,
});
// v1.9: W swaps the weapon sets on a keyboard (not while typing, and not with the bag open)
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "w" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
  ui.swapTap();
});
renderer.setMinimap(ui.minimap);
// v0.9.2: the boss bar stays clear of the menu buttons, buffs and minimap; toasts drop below the bar
const toastEl = document.getElementById("toast");
let toastTop = "";
function placeToast() {
  const bb = renderer.lastBossBar;
  const top = bb ? `${Math.round(bb.y + bb.h + 10)}px` : "";
  if (toastEl && top !== toastTop) toastEl.style.top = toastTop = top;
}
{
  const els = ["#hud .hud-tr", "#buffs", "#where", "#minimap", "#xpbar"].map((s) => document.querySelector<HTMLElement>(s));
  renderer.hudAvoid = () => {
    const c = canvas.getBoundingClientRect();
    return els.filter((e): e is HTMLElement => !!e).map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left - c.left, top: r.top - c.top, right: r.right - c.left, bottom: r.bottom - c.top };
    });
  };
}
function applyAuto() {
  game.auto = { hp: settings.autoHp, hpAt: settings.autoHpAt, mp: settings.autoMp };
}
applyAuto();
if (game.inTown && game.maxFloor <= 1 && game.player.kills === 0)
  setTimeout(() => game.inTown && game.maxFloor <= 1 && ui.toast("Walk to the glowing waypoint ✦ to enter the crypt", 6000), 1800);

// ---- v1.0: heroes (slots) and the shared stash
function publishStash() {
  game.stashTabs[game.stashTab] = game.player.stash;
  saveSharedStash(game.stashAt || Date.now(), game.stashTabs, game.stashUnlocked(), game.mats);
}

/** Tabs open from the highest hero on the device (this hero's level counts before it is saved). */
function refreshStashUnlock() {
  game.stashUnlockLevel = Math.max(game.player.level, ...listHeroes().map((h) => h.level), 1);
}

/** Newest stash wins: take the shared copy if it changed after this hero's, else publish this hero's. */
function syncStash() {
  refreshStashUnlock();
  const sh = loadSharedStash();
  if (sh && sh.at > game.stashAt) {
    const mine = new Set<number>();
    for (const e of game.player.bag) mine.add(e.item.uid);
    for (const it of Object.values(game.player.equip)) if (it) mine.add(it.uid);
    const tabs = (sh.tabs as typeof game.stashTabs).map((items) =>
      items.filter((e) => e && e.item && typeof e.item.baseId === "string" && ITEM_BASES.some((b) => b.id === e.item.baseId)),
    );
    for (const tab of tabs) for (const e of tab) if (mine.has(e.item.uid)) e.item = { ...e.item, uid: e.item.uid + 7 + Math.floor(Math.random() * 1e6) };
    // v1.4: an old shared stash can hold items with the same stat twice: merge them (higher value kept)
    let merged = 0;
    for (const tab of tabs) for (const e of tab) if (mergeDuplicateMods(e.item) > 0) merged++;
    for (const tab of tabs) stackPotions(tab); // v1.6.3: loose potions in an older shared stash become stacks (same count)
    game.applySharedTabs(tabs, sh.open, sh.at, sh.mats);
    if (merged) {
      game.mergedItems += merged;
      publishStash();
    }
  } else if (!sh || game.stashAt > sh.at) publishStash();
  afterLoad();
}
/**
 * v1.3.2: after a hero is loaded and the shared stash is in place: an Amazon's old off-hand weapon that fit in neither
 * the bag nor the stash goes into the stash now if there is room (and the shared stash is saved), otherwise it waits on
 * the ground in camp; then tell the player once where it went.
 */
function afterLoad() {
  if (game.placeUnclaimed()) publishStash();
  if (game.mergedItems > 0) {
    const n = game.mergedItems;
    game.mergedItems = 0;
    setTimeout(() => ui.toast(`${n} item${n === 1 ? " had" : "s had"} the same affix twice: merged into one row, keeping the higher value.`, 7000), 4200);
    setTimeout(() => doSave(true), 0);
  }
  const note = game.takeOffhandNote();
  if (note) {
    setTimeout(() => ui.toast(note, 8000), 2600); // after the "walk to the waypoint" hint (1.8 s) so it is not covered
    setTimeout(() => doSave(true), 0);
  }
}
function lookOfSave(d: SaveData) {
  const e = d.player.equip as Record<string, { baseId: string } | undefined>;
  const L = (k: string) => lookOf(e[k] as Parameters<typeof lookOf>[0]);
  return { main: L("main"), off: L("off"), head: L("head"), chest: L("chest"), gloves: L("gloves"), boots: L("boots") };
}
function heroCards(): HeroCard[] {
  // v1.63: Season 2 never lists a Barbarian, Amazon or Sorceress (they are played in Classic; none is copied or restored here)
  return listHeroes().filter((h) => isSeasonClass(h.cls)).map((h) => {
    const d = readSlot(h.slot);
    return { ...h, cls: (isHeroClass(h.cls) ? h.cls : "barbarian") as HeroClass, look: d ? lookOfSave(d) : {} };
  });
}
/** Save the current hero, then load (or create) another one. */
function switchHero(n: number, hero?: { cls: HeroClass; name: string }) {
  if (canSave()) doSave();
  standIn = false;
  game.metricEnd("switch");
  setSlot(n);
  cloud?.setSlot(n);
  const r = hero ? null : loadGame();
  let g: Game;
  try {
    g = r?.data ? new Game(events, r.data) : new Game(events, null, undefined, hero ?? { cls: "wizard", name: "" });
  } catch (err) {
    console.error("Ember Crypt: hero failed to load", err);
    keepDamaged();
    pauseSaving();
    ui.toast("That hero couldn't be opened by this version. It is kept untouched.", 6000);
    g = new Game(events, null, undefined, { cls: "wizard", name: "" });
  }
  game = g;
  tele.setHero(game.player.hid, game.player.cls);
  saved = r?.data ?? null;
  syncStash();
  applyAuto();
  input.reset();
  ui.close();
  if (!r?.data && canSave()) doSave(true);
  ui.refresh();
  lastTown = game.inTown;
  ui.toast(hero ? `${game.player.name} the ${CLASS_NAME[hero.cls] ?? "hero"} arrives at Ember Camp` : `Playing ${game.player.name} · level ${game.player.level}`, 3500);
  if (cloud) setTimeout(() => void cloudSync(), 1500);
}
const heroSelect = new HeroSelect(app, {
  heroes: heroCards,
  current: () => currentSlot(),
  canCreate: () => freeSlot() !== null,
  pick: (n) => {
    if (n !== currentSlot() || standIn) switchHero(n);
  },
  create: (cls, name) => {
    const n = freeSlot();
    if (n !== null) switchHero(n, { cls, name });
  },
  click: () => sfx.play("click"),
  dashboard: () => {
    location.hash = "#/admin";
  },
  classic: () => void openClassic(),
  classicHeroes: () => (classicCount ??= classicOnlyHeroes().length),
  /** v1.0.1: delete a hero. Returns true when it was the hero being played (the select then stays open). */
  remove: (n) => {
    const cur = n === currentSlot();
    if (cur) {
      if (canSave()) doSave(); // publishes the shared stash first, so it keeps the latest items
      pauseSaving(); // the paused game must not write the deleted hero back
    }
    if (!deleteHero(n)) return false;
    if (cloud) void cloud.remove(n).catch(() => {});
    ui.toast("Hero deleted. Your other heroes and the shared stash are untouched.", 4000);
    return cur;
  },
});
/** v1.63: Classic heroes this device has (counted once per launch: Season 2 never changes them) */
let classicCount: number | null = null;
/**
 * v1.63: open Classic (Season 1). Save first. If a newer Season 2 service worker is still taking over, wait for it (up to 3 s),
 * so the navigation to /classic/ is never answered by an older worker that doesn't know to leave /classic/ alone.
 */
async function openClassic() {
  if (canSave()) doSave();
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && (reg.installing || reg.waiting)) {
      await Promise.race([new Promise((res) => navigator.serviceWorker.addEventListener("controllerchange", res, { once: true })), new Promise((res) => setTimeout(res, 3000))]);
    }
  } catch {
    /* no service worker: just go */
  }
  location.href = `${import.meta.env.BASE_URL}classic/`;
}
/**
 * v1.63: a Files backup or save code holding a Barbarian, Amazon or Sorceress can't be played in Season 2. If the backup also
 * carries Season 2 heroes, the first of them is restored instead (the rest into their slots); otherwise nothing is changed and
 * the player is told to restore it in Classic.
 */
let importWhy = "";
function seasonImport(text: string): SaveData | null {
  importWhy = "";
  const d = importCode(text);
  if (!d || isSeasonClass(d.player.cls ?? "barbarian")) return d;
  const extra = (d as unknown as { heroes?: { slot: number; data: unknown }[] }).heroes;
  const ok = (Array.isArray(extra) ? extra : [])
    .map((h) => ({ slot: h?.slot, data: h ? parseSave(JSON.stringify(h.data)).data : null }))
    .filter((h): h is { slot: number; data: SaveData } => !!h.data && isSeasonClass(h.data.player.cls ?? "barbarian"));
  if (ok.length) return { ...ok[0].data, settings: d.settings, heroes: ok.slice(1) } as SaveData;
  importWhy = `That save is a Classic hero (${CLASS_NAME[d.player.cls ?? "barbarian"] ?? "Classic"}, level ${d.player.level}). Season 2 has only the Wizard, Berserker and Wildlance: restore it in Classic (Change hero, then Classic · Season 1).`;
  return null;
}
/** v1.0 Files backup: the current hero plus every other hero on this device and the shared stash. */
function bundle() {
  const heroes = listHeroes()
    .filter((h) => h.slot !== currentSlot())
    .map((h) => ({ slot: h.slot, data: readSlot(h.slot) }))
    .filter((h) => h.data);
  return { ...withSettings(), slot: currentSlot(), heroes, sharedStash: loadSharedStash() };
}
/** Restore the other heroes of a Files backup into their slots when those are empty or older (never overwrites newer). */
function restoreBundle(d: SaveData): number {
  const extra = (d as unknown as { heroes?: { slot: number; data: unknown }[] }).heroes;
  if (!Array.isArray(extra)) return 0;
  let n = 0;
  const cur = currentSlot();
  for (const h of extra) {
    if (!h || typeof h.slot !== "number" || h.slot === cur || h.slot < 1 || h.slot > MAX_HEROES) continue;
    const hd = parseSave(JSON.stringify(h.data)).data;
    if (!hd || !isSeasonClass(hd.player.cls ?? "barbarian")) continue; // v1.63: Classic-only classes stay in Classic
    const have = readSlot(h.slot);
    if (have && (have.savedAt ?? 0) >= (hd.savedAt ?? 0)) continue;
    setSlot(h.slot);
    if (saveGame(hd, { force: true })) n++;
    setSlot(cur);
  }
  return n;
}

// ---- v0.9: cloud save (off unless the build has a free Supabase project configured and VITE_CLOUD=1, or ?cloud)
function cloudHooks(c: Cloud) {
  return {
    signedIn: () => c.signedIn,
    email: () => c.session?.email ?? "",
    status: () => (c.lastSyncAt ? `synced ${new Date(c.lastSyncAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "not synced yet"),
    sendCode: (email: string) => c.sendCode(email).catch((e) => String(e?.message ?? e)),
    verify: (email: string, code: string) => c.verify(email, code).catch((e) => String(e?.message ?? e)),
    syncNow: () => cloudSync(true),
    signOut: () => c.signOut(),
  };
}
let cloudBusy = false;
async function cloudSync(manual = false): Promise<string> {
  if (!cloud?.signedIn || cloudBusy || !canSave()) return "";
  cloudBusy = true;
  try {
    if (dirty) doSave();
    const local = lastSavedAt() ? { ...withSettings(), savedAt: lastSavedAt() } : null;
    const r = await cloud.sync(local);
    if (r.kind === "pulled") {
      replaceGame(r.data); // the hero on this device goes into Backups first
      cloud.adopted(lastSavedAt());
      ui.toast(`Cloud save: loaded your level ${r.data.player.level} hero from your other device. This device's hero is in Backups.`, 6000);
      return "Loaded the newer hero from the cloud.";
    }
    await pullOtherHeroes();
    if (r.kind === "pushed") return manual ? "Saved to the cloud." : "";
    if (r.kind === "none") return manual ? "Already in sync." : "";
    if (r.kind === "offline") return "Offline: will sync when you're back online.";
    if (r.kind === "signed-out") return "Signed out (session expired). Sign in again to sync.";
    return `Sync failed: ${r.message ?? "unknown error"}`;
  } finally {
    cloudBusy = false;
  }
}
/** v1.0: heroes that exist only in the cloud (made on another device) are copied into their empty slots here. */
async function pullOtherHeroes() {
  if (!cloud) return;
  try {
    const rows = await cloud.pullAll();
    for (const row of rows) {
      const n = row.slot ?? 1;
      if (n === currentSlot() || n < 1 || n > MAX_HEROES || readSlot(n) || row.saved_at <= deletedAt(n)) continue;
      const d = parseSave(JSON.stringify({ ...row.data, savedAt: row.saved_at })).data;
      if (!d) continue;
      const cur = currentSlot();
      setSlot(n);
      const ok = saveGame(d, { force: true });
      const at = d.savedAt ?? 0;
      setSlot(cur);
      if (ok) cloud.markSynced(n, row.saved_at, at);
    }
  } catch {
    /* next time */
  }
}
if (cloud) {
  setTimeout(() => void cloudSync(), 2500);
  setInterval(() => void cloudSync(), 60_000);
  addEventListener("online", () => void cloudSync());
  document.addEventListener("visibilitychange", () => void cloudSync());
}

// ---- v1.17: Report / Feedback
function openFeedback(category: FbCategory = "bug") {
  if (!fbSvc || feedbackOpen()) return;
  input.reset();
  const acct = mclient?.account;
  // what gets attached is captured now, the moment the player chose to report
  const ctx = buildContext({ game, ver: GAME_VERSION, season: SEASON, log: actionLog, account: acct ? { player: acct.player, nickname: acct.nickname } : null });
  openReportForm({
    category,
    submit: (cat, msg) => fbSvc.submit(makeReport(cat, msg, ctx, GAME_VERSION)),
    done: (d) => showFeedbackToast(d === "sent" ? "Thanks, logged!" : "Thanks, logged! It sends when you're back online."),
  });
}
/** "Anything feel off?" after a death (once the player is back up) or a boss kill: small, never pauses, at most once per 10 minutes */
function pumpFeedbackPrompt() {
  const p = fbPending;
  if (!p || !fbSvc) return;
  const age = Date.now() - p.at;
  if (age > 90_000) return void (fbPending = null);
  if (age < (p.kind === "boss" ? 2500 : 0)) return;
  const deathUp = game.player.dead || document.getElementById("death")?.hidden === false;
  if (deathUp || portrait || document.hidden || ui.openTab !== null || heroSelect.open || adminOpen || nickPromptOpen() || feedbackOpen() || announcementOpen()) return;
  fbPending = null;
  if (!fbGate.due()) return;
  fbGate.mark();
  showFeedbackCard({ kind: p.kind, onReport: () => openFeedback("balance") });
}
setInterval(pumpFeedbackPrompt, 700);
// queued reports go out later: at start, when the connection comes back, and every few minutes
if (fbSvc) {
  setTimeout(() => void fbSvc.flush(true), 4000);
  window.addEventListener("online", () => void fbSvc.flush(true));
  setInterval(() => void fbSvc.flush(), 3 * 60_000);
}

/** v0.8.3: a gentle nudge to back up to Files when the last file backup is over a day old. */
function remindBackup(delay: number) {
  if (!takeBackupReminder(game.player.level)) return;
  setTimeout(() => ui.toast("Your hero hasn't been backed up to Files in a while: Settings → 📁 Back up to Files.", 7000), delay);
}

// ---- saving: debounced after any change, right away on level-up / town, every 8 s, and when the app is hidden
function withSettings(): SaveData {
  const { tutorialSeen: _t, ...rest } = settings;
  return { ...game.toSave(), settings: rest };
}
function doSave(backup = false) {
  dirty = false;
  if (standIn) return;
  saveT = 0;
  if (saveGame(withSettings(), { backup })) ui.savedChanged();
  const sh = loadSharedStash();
  if (!sh || game.stashAt > sh.at) publishStash();
}
let saveTimer = 0;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    doSave();
  }, 400);
}
/** Swap in another hero (import or backup); the current one is kept as a backup first. */
function replaceGame(d: SaveData) {
  if (!isSeasonClass(d.player.cls ?? "barbarian")) return void ui.toast("That is a Classic hero: restore it in Classic.", 5000);
  // v0.8.3: the current hero always goes into the backups first
  if (!standIn) saveGame(withSettings(), { force: true });
  standIn = false;
  const others = restoreBundle(d);
  game.metricEnd("restore");
  game = new Game(events, d);
  tele.setHero(game.player.hid, game.player.cls);
  syncStash();
  if (others) setTimeout(() => ui.toast(`Also restored ${others} other hero${others === 1 ? "" : "es"} from the backup (Settings → Change hero).`, 6000), 2500);
  if (d.settings) {
    Object.assign(settings, cleanSettings(d.settings, settings));
    saveSettings(settings);
    sfx.enabled = settings.sound;
    renderer.shakeOn = settings.shake;
  }
  applyAuto();
  ui.close();
  doSave(true);
  ui.refresh();
  if (d.refundedPoints) setTimeout(() => ui.toast(`Skill tree updated to match Diablo II: ${d.refundedPoints} point${d.refundedPoints === 1 ? "" : "s"} refunded (${d.refundedSkills!.join(", ")}).`, 7000), 3000);
}
if (loaded?.recovered) {
  setTimeout(() => ui.toast(`Your last save was damaged. Restored the backup from ${new Date(lastSavedAt()).toLocaleString()}.`), 700);
} else if (loaded?.newer) {
  setTimeout(() => ui.toast("This device has a save from a newer version. Reload to update; saving is paused so it isn't overwritten."), 700);
} else if (!saved && !fresh) {
  // nothing in localStorage: Safari may have cleared it, so try the IndexedDB mirror
  void loadFromIdb().then((d) => {
    if (d && game.player.level === 1 && game.player.kills === 0 && game.player.xp === 0) {
      standIn = false;
      game = new Game(events, d);
      syncStash();
      applyAuto();
      ui.refresh();
      ui.toast(`Restored your level ${d.player.level} hero from backup storage`);
    }
  });
}
input.onJoyChange = () => ui.updateJoystick();
// v1.0: the game opens on the hero select (test runs with ?debug skip it unless ?select is given)
if (showSelect) heroSelect.show({ closable: false });
if (seasonCopied?.failed.length)
  setTimeout(() => ui.toast("Season 2 couldn't copy all your heroes: this device's storage is full. They are safe in Classic; it tries again next launch.", 8000), 1500);

let tutorial = !settings.tutorialSeen;
let tutorialT = 0;
ui.showTutorial(tutorial);
// v1.18: "A new version is live" comes first; the tutorial hint and the nickname prompt wait until it is closed
function maybeAnnounce() {
  if (DEBUG && !params.has("announce")) return; // test runs with ?debug skip it unless ?announce is given
  const plan = planAnnouncement({ store: tele.storage, current: GAME_VERSION, notes: PATCH_NOTES, firstEver: FIRST_EVER });
  if (!plan) return;
  input.reset();
  ui.showTutorial(false);
  openAnnouncement(plan, () => ui.showTutorial(tutorial));
}
maybeAnnounce();
if (saved?.migratedSold !== undefined) {
  const n = saved.migratedSold;
  const what = saved.migratedFrom === 1 ? "Your bag now uses a grid, like Diablo II." : "Your gear was converted to the new item classes.";
  setTimeout(() => ui.toast(n ? `${what} ${n} item${n === 1 ? "" : "s"} didn't fit and were sold.` : what), 600);
}
if (saved?.actsFrom !== undefined) {
  // converted from the single endless crypt: write the v6 save now, and explain the acts once
  setTimeout(() => doSave(true), 0);
  if (saved.actsFrom > 1) setTimeout(() => ui.toast("The crypt now leads to four acts of 20 levels. Your hero keeps their progress in Act I; the Ember Lich waits on level 20.", 7000), 5200);
}
if (saved?.cappedPoints) {
  const n = saved.cappedPoints;
  setTimeout(() => ui.toast(`Skills now follow Diablo II's level cap (1 point per character level after a skill unlocks). ${n} point${n === 1 ? "" : "s"} refunded from ${saved?.cappedSkills?.join(", ")}.`, 7000), 2600);
}
if (saved?.refundedPoints) {
  const n = saved.refundedPoints;
  setTimeout(
    () => ui.toast(`The skill tree now matches Diablo II. ${n} skill point${n === 1 ? "" : "s"} refunded (${saved?.refundedSkills?.join(", ")}): spend them again in Skills.`, 7000),
    1400,
  );
}
input.onFirstTouch = () => {
  void requestPersist();
};
// iOS audio: only the end of a tap counts as a gesture that may start sound, so unlock on
// touchend / pointerup / click / keydown, every time until it's running (also after backgrounding)
for (const ev of ["touchend", "pointerup", "click", "keydown"]) document.addEventListener(ev, () => sfx.unlock(), { capture: true, passive: true });
document.addEventListener("visibilitychange", () => sfx.visibility(document.visibilityState === "visible"));
window.addEventListener("pageshow", () => sfx.visibility(true));
// v1.22: if the audio is still silent 0.3 s after a tap / coming back to the app (and a rebuild didn't help), say so: one tap on this
// hint is the gesture that rebuilds it. It goes away by itself as soon as the audio runs.
let sndHint: HTMLButtonElement | null = null;
sfx.onSilent = (silent) => {
  if (silent && settings.sound) {
    if (!sndHint) {
      sndHint = document.createElement("button");
      sndHint.type = "button";
      sndHint.className = "sndhint";
      sndHint.textContent = "🔇 Tap for sound";
      sndHint.setAttribute("aria-label", "Sound is silent. Tap to turn it back on.");
      document.body.appendChild(sndHint);
    }
  } else if (sndHint) {
    sndHint.remove();
    sndHint = null;
  }
};

// ---- iOS hardening: no zoom, no scroll, no callouts
for (const ev of ["gesturestart", "gesturechange", "gestureend", "dblclick", "contextmenu"]) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  "touchmove",
  (e) => {
    const t = e.target as HTMLElement;
    // v0.8.2: the compare sheet's cards scroll by touch too
    // v1.11: the dashboard and the nickname prompt scroll by touch too (this was why parts of the dashboard would not scroll on iPhone)
    if (!t.closest?.(".pbody, .ccard, .hbox, #admin, .nickprompt, .fbform, .annscroll")) e.preventDefault();
  },
  { passive: false },
);

// ---- sizing / orientation
let portrait = false;
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  portrait = h > w;
  document.body.classList.toggle("portrait", portrait);
  renderer.resize(w, h);
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 200));
resize();

// v0.9.4: below 35% life a soft heartbeat plays once per beat, in step with the red edge pulse (renderer.lowLifeBeat)
let beatPh = 1;
function heartbeat(paused: boolean) {
  const p = game.player;
  const low = !paused && !p.dead && p.hp / game.derived().maxHp < LOW_LIFE;
  const ph = game.time % 1;
  if (low && ph < beatPh) sfx.play("heartbeat");
  beatPh = low ? ph : 1;
}

// ---- loop
let last = performance.now();
let saveT = 0;
let lastTown = game.inTown;
let fpsAcc = 0;
let fpsN = 0;
let fps = 60;
let frameErrs = 0;
let booted = false;
function frame(now: number) {
  requestAnimationFrame(frame);
  try {
    step(now);
    frameErrs = 0;
    if (!booted) {
      booted = true;
      boot?.ok();
    }
  } catch (err) {
    // v0.8.1: a bad frame is logged; a game that keeps failing shows the error instead of a black screen
    frameErrs++;
    if (frameErrs === 1) console.error("Ember Crypt frame error", err);
    if (frameErrs === 90 && boot) {
      boot.after = true;
      boot.show("The game stopped because of an error. Your progress up to now is saved.", String((err as Error)?.stack ?? err).slice(0, 400));
    }
  }
}
function step(now: number) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (!(dt > 0)) dt = 0;
  fpsAcc += dt;
  fpsN++;
  if (fpsAcc >= 1) {
    fps = Math.round(fpsN / fpsAcc);
    fpsAcc = 0;
    fpsN = 0;
  }
  const paused = portrait || ui.openTab !== null || document.hidden || heroSelect.open || adminOpen || nickPromptOpen() || feedbackOpen() || announcementOpen();
  if (!paused) {
    // taps on the world: pick up items
    for (const t of input.taps) {
      const g = renderer.hitTest(game, t.x, t.y);
      if (g) game.tapGround(g);
      else if (renderer.hitStash(game, t.x, t.y)) {
        if (game.nearStash()) ui.open("stash");
        else ui.toast("Walk up to the stash chest to open it");
      } else if (renderer.hitCube(game, t.x, t.y)) {
        if (game.nearCube()) ui.open("cube");
        else ui.toast("Walk up to the Horadric Cube to use it");
      } else if (renderer.hitCrafter(game, t.x, t.y)) {
        if (game.nearCrafter()) ui.open("craft");
        else ui.toast("Walk up to Brann to craft");
      } else if (renderer.hitVendor(game, t.x, t.y)) {
        if (game.nearVendor()) ui.open("shop");
        else ui.toast("Walk up to Hilde to trade");
      }
    }
    input.taps.length = 0;
    const v = input.vector();
    // a tap that went down and up between two frames still fires once
    game.update(dt, { ...v, attack: input.attack || input.pressedAttack, skills: input.skills.map((s, i) => s || input.pressedSkills[i]) });
    input.pressedAttack = false;
    input.pressedSkills.fill(false);
    if (tutorial) {
      tutorialT += dt;
      if (v.mag > 0 || input.attack || tutorialT > 9) {
        if (v.mag > 0 || tutorialT > 9) {
          tutorial = false;
          settings.tutorialSeen = true;
          saveSettings(settings);
          ui.showTutorial(false);
        }
      }
    }
  } else input.taps.length = 0;
  renderer.render(game, paused ? 0 : dt, settings.labels);
  heartbeat(paused);
  placeToast();
  ui.updateHud();
  ui.tick(dt);
  saveT += dt;
  if (game.inTown !== lastTown) {
    // arriving in camp (or leaving it) is a good checkpoint: save now and keep a backup
    lastTown = game.inTown;
    doSave(game.inTown);
  } else if ((dirty && saveT > 1) || saveT > 8) doSave();
}
requestAnimationFrame(frame);
window.addEventListener("pagehide", () => doSave());
document.addEventListener("freeze", () => doSave());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) doSave();
  last = performance.now();
});

// ---- v1.9.2: play stats plumbing (does nothing unless the player turned it on)
for (const ev of ["pointerdown", "pointermove", "touchstart", "touchmove", "keydown"]) window.addEventListener(ev, () => tele.activity(), { passive: true, capture: true });
setInterval(() => {
  if (tele.tick()) game.metricSnapshot("periodic");
}, 1000);
function statsHidden(hidden: boolean) {
  if (hidden) game.metricHide();
  tele.visibility(hidden);
}
document.addEventListener("visibilitychange", () => statsHidden(document.hidden));
window.addEventListener("pagehide", () => statsHidden(true));
window.addEventListener("online", () => void tele.flush(true));
// stats are part of playing (v1.11): ask for a nickname once (it can wait: "Not now" asks again on a later launch), and tell
// players who were already in that sharing is automatic now. People who turned stats off are left alone.
const NICK_SKIP = "ember-crypt-nick-skip";
function nickDue(): boolean {
  if (!mclient || mclient.joined || !tele.enabled) return false;
  try {
    const t = Number(localStorage.getItem(NICK_SKIP)) || 0;
    return Date.now() - t > 12 * 3600_000;
  } catch {
    return true;
  }
}
function askNickname() {
  if (!nickDue() || nickPromptOpen() || adminOpen) return;
  if (ui.openTab !== null || heroSelect.open || document.hidden || announcementOpen() || feedbackOpen()) return void setTimeout(askNickname, 4000);
  tele.markTold();
  openNickPrompt({
    submit: async (nick) => {
      const r = await mclient!.join(nick);
      if (!r.ok) return joinError(r.error);
      syncSender();
      game.metricSnapshot("consent");
      void tele.flush(true);
      return null;
    },
    later: () => {
      try {
        localStorage.setItem(NICK_SKIP, String(Date.now()));
      } catch {
        /* ignore */
      }
    },
    done: () => ui.toast("Thanks! Your nickname can be changed in Settings → Play stats."),
  });
}
if (!DEBUG || params.has("notice") || params.has("nick")) {
  if (mclient && nickDue()) setTimeout(askNickname, 3500);
  else if (mclient && mclient.joined && tele.needsNotice) {
    const tellStats = () => {
      if (announcementOpen()) return void setTimeout(tellStats, 4000);
      ui.toast("Play stats are now part of the game: they are shared with the developer under your nickname. You can stop in Settings → Play stats.", 9000);
      tele.markTold();
    };
    setTimeout(tellStats, 6000);
  }
}
// the developer's dashboard (its own lazy chunk; the server shows it only to an admin player)
function route() {
  if (location.hash !== "#/admin" || adminOpen) return;
  adminOpen = true;
  input.reset();
  const mock = DEBUG && params.has("adminmock") ? params.get("adminmock") || "admin" : "";
  void (async () => {
    try {
      const { openAdmin } = await import("./admin");
      const api = mock
        ? (await import("./adminMock")).mockApi(mock)
        : mclient
          ? {
              who: () => ({ joined: mclient.joined, nickname: mclient.account?.nickname ?? "", admin: mclient.canReadFeedback }),
              refresh: async () => {
                const r = await mclient.refresh();
                if (r.ok) return { state: "ok" as const, detail: "ok", admin: mclient.canReadFeedback };
                if (r.error === "offline") return { state: "offline" as const, detail: "offline" };
                if (r.error === "bad_key") return { state: "unjoined" as const, detail: "key not recognised (choose a nickname again)" };
                return { state: "error" as const, detail: r.error };
              },
              call: (fn: "admin_overview" | "admin_players" | "admin_hero" | "admin_balance" | "admin_feedback" | "admin_feedback_set", args?: Record<string, unknown>) => mclient.read<any>(fn, args).then((r) => (r.ok ? { ok: true as const, data: r.data } : r)),
            }
          : null;
      openAdmin({
        api,
        onClose: () => {
          adminOpen = false;
          if (location.hash === "#/admin") history.replaceState(null, "", location.pathname + location.search);
        },
      });
    } catch {
      adminOpen = false;
      ui.toast("Couldn't load the dashboard. Check your connection and try again.");
    }
  })();
}
window.addEventListener("hashchange", route);
route();

// ---- debug hooks for automated tests (dev builds or ?debug only)
if (DEBUG) (window as unknown as { __ec: unknown }).__ec = {
  sfx,
  get game() {
    return game;
  },
  renderer,
  input,
  ui,
  settings,
  tele,
  fb: { svc: fbSvc, log: actionLog, gate: fbGate, open: openFeedback, pending: (k: CardKind) => (fbPending = { kind: k, at: Date.now() }) },
  items: { makeItem, enchant, rollDrop, migrateItem, craftAffix },
  data: { ITEM_BASES, AFFIXES, SKILLS },
  get fps() {
    return fps;
  },
};

// ---- PWA
/**
 * v1.18: an app left open in the background keeps running its old code (a Home Screen app is resumed, not reopened), so a new
 * version would only show after it was force-closed. When the player comes back, look at the live index.html (the service
 * worker serves pages network-first); if it names a different bundle than the one running, save and reload once, so they get
 * the new version and its announcement. Never while a form, the dashboard or the hero select is open. Once per new bundle.
 */
const RUNNING_BUNDLE = (() => {
  try {
    return new URL(import.meta.url).pathname.split("/").pop() ?? "";
  } catch {
    return "";
  }
})();
let buildCheckAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void reloadForNewBuild();
});
async function reloadForNewBuild() {
  if (!import.meta.env.PROD || !RUNNING_BUNDLE || Date.now() - buildCheckAt < 30_000) return;
  if (feedbackOpen() || adminOpen || nickPromptOpen() || heroSelect.open) return;
  buildCheckAt = Date.now();
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}index.html`, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return;
    const m = /assets\/(index-[A-Za-z0-9_-]+\.js)/.exec(await r.text());
    if (!m || m[1] === RUNNING_BUNDLE) return;
    if (sessionStorage.getItem("ember-crypt-reloaded-for") === m[1]) return; // already tried for this one
    if (feedbackOpen() || adminOpen || nickPromptOpen() || heroSelect.open) return;
    sessionStorage.setItem("ember-crypt-reloaded-for", m[1]);
    doSave();
    location.reload();
  } catch {
    /* offline or blocked: the next open picks it up */
  }
}
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    // v0.8.1: always fetch a fresh sw.js (never from the HTTP cache) and check for updates when the app comes back
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .then((reg) => {
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  });
}

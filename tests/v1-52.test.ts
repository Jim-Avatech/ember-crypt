// v1.52: the shared town stash has up to 10 tabs (3 open at the start, more as the highest hero levels up),
// and Sort packs the open stash tab or the backpack. Save v8: every older stash grid becomes tab 1.
import { beforeEach, describe, expect, it } from "vitest";
import fixtureRaw from "./fixtures/v151-stash-save.json?raw";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import guideSrc from "../src/guide.ts?raw";

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}
const mem = new MemStorage();
(globalThis as unknown as { localStorage: MemStorage }).localStorage = mem;

const save = await import("../src/save");
const { Game, SAVE_VERSION, migrateSave } = await import("../src/game");
const { makeItem } = await import("../src/data/items");
const inv = await import("../src/inventory");
const { STASH_H, STASH_TABS, STASH_TAB_UNLOCK_LEVELS, STASH_TABS_START, STASH_W, GRID_H, GRID_W, sizeOf, sortGrid, stashTabsUnlocked } = inv;
type BagEntry = import("../src/inventory").BagEntry;
type SaveData = import("../src/game").SaveData;

const events = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const fixture = JSON.parse(fixtureRaw) as { save: SaveData; shared: { v: number; at: number; items: BagEntry[] } };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const uids = (l: BagEntry[]) => l.map((e) => e.item.uid).sort((a, b) => a - b);

beforeEach(() => { mem.clear(); save.setSlot(1); });

describe("v1.52 release", () => {
  it("version, patch note on top, cache v89, save version 8", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.52);
    expect(PATCH_NOTES.some((n) => n.version === "1.52")).toBe(true);
    const txt = PATCH_NOTES.find((n) => n.version === "1.52")!.notes.join(" ");
    expect(txt).toMatch(/tabs/i);
    expect(txt).toMatch(/Sort/);
    expect(txt).toMatch(/20, 30, 40/);
    expect(txt).toMatch(/tab 1/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(89|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("the Item Guide explains tabs, unlocks and Sort", () => {
    expect(guideSrc).toMatch(/STASH_TAB_UNLOCK_LEVELS/);
    expect(guideSrc).toMatch(/<b>Sort<\/b>/);
  });
});

describe("tab unlocks (exact levels as shipped)", () => {
  it("3 tabs open at the start; tabs 4–10 open at hero level 20, 30, 40, 50, 60, 70, 80", () => {
    expect(STASH_TABS).toBe(10);
    expect(STASH_TABS_START).toBe(3);
    expect([...STASH_TAB_UNLOCK_LEVELS]).toEqual([1, 1, 1, 20, 30, 40, 50, 60, 70, 80]);
    const at = (l: number) => stashTabsUnlocked(l);
    expect([1, 19, 20, 29, 30, 39, 40, 49, 50, 59, 60, 69, 70, 79, 80, 81, 200].map(at)).toEqual([3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 10]);
    expect(at(0)).toBe(3);
    expect(at(NaN)).toBe(3);
  });
  it("the highest hero on the device counts, and an opened tab never closes again", () => {
    const g = new Game(events, null, 3);
    g.stashUnlockLevel = 45;
    expect(g.stashUnlocked()).toBe(6);
    g.stashUnlockLevel = 5; // the high-level hero was deleted
    expect(g.stashUnlocked()).toBe(6);
    const back = new Game(events, migrateSave(clone(g.toSave()))!);
    back.stashUnlockLevel = 1;
    expect(back.stashUnlocked()).toBe(6); // remembered in the save
  });
  it("a tab that holds items is always open", () => {
    const g = new Game(events, null, 3);
    g.stashTabs[6].push({ item: makeItem("ring", 3), x: 0, y: 0 });
    g.stashUnlockLevel = 1;
    expect(g.stashUnlocked()).toBe(7);
    expect(g.setStashTab(6)).toBeNull();
  });
  it("a locked tab stays closed and says when it opens", () => {
    const g = new Game(events, null, 3);
    g.stashUnlockLevel = 25;
    expect(g.setStashTab(3)).toBeNull();
    expect(g.setStashTab(4)).toBe("Tab 5 opens when any hero reaches level 30");
    expect(g.setStashTab(9)).toBe("Tab 10 opens when any hero reaches level 80");
    expect(g.setStashTab(10)).toBe("No such tab");
    expect(g.stashTab).toBe(3);
  });
});

describe("migration from a v1.51 save", () => {
  it("the one stash grid becomes tab 1: same items, same cells, nothing else touched", () => {
    const old = clone(fixture.save);
    expect(old.v).toBe(7);
    expect(old.player.stash).toHaveLength(5);
    const d = migrateSave(clone(old))!;
    expect(d.v).toBe(8);
    expect(d.stashTabs).toHaveLength(STASH_TABS);
    expect(d.stashTabs![0]).toEqual(old.player.stash);
    expect(d.stashTabs!.slice(1).every((t) => t.length === 0)).toBe(true);
    expect(d.stashTab).toBe(0);
    expect(d.player.bag).toEqual(old.player.bag);
    expect(d.player.stashGold).toBe(777);
    expect(d.player.gold).toBe(55);
    expect(d.stashAt).toBe(old.stashAt);
  });
  it("loads into a Game with tab 1 open, saves as v8 without a second copy of the grid, and reloads identically", () => {
    const old = clone(fixture.save);
    const g = new Game(events, migrateSave(clone(old))!);
    expect(g.stashTab).toBe(0);
    expect(g.player.stash).toEqual(old.player.stash);
    const s = clone(g.toSave());
    expect(s.v).toBe(8);
    expect(s.player.stash).toBeUndefined();
    expect(s.stashTabs![0]).toEqual(old.player.stash);
    const g2 = new Game(events, migrateSave(clone(s))!);
    expect(g2.stashTabs).toEqual(g.stashTabs);
    expect(clone(g2.toSave())).toEqual(s);
  });
  it("saves from before v1.51 (v3 to v6) still reach tab 1 intact", () => {
    for (const v of [6, 5, 4]) {
      const old = clone(fixture.save) as unknown as Record<string, unknown> & { player: Record<string, unknown> };
      old.v = v;
      delete old.player.cls;
      delete old.player.name;
      const d = migrateSave(old)!;
      expect(d.v).toBe(8);
      expect(uids(d.stashTabs![0])).toEqual(uids(fixture.save.player.stash!));
    }
  });
  it("a hero save written through the real save path (localStorage) migrates on load and the old key is kept", () => {
    const raw = JSON.stringify(fixture.save);
    mem.setItem(save.KEY, raw);
    const r = save.loadGame();
    expect(r.source).toBe("main");
    expect(r.data!.v).toBe(8);
    expect(r.data!.stashTabs![0]).toHaveLength(5);
    expect(mem.getItem(save.KEY)).toBe(raw); // loading never rewrites the file
    save.saveGame(new Game(events, r.data!).toSave());
    const written = JSON.parse(mem.getItem(save.KEY)!);
    expect(written.v).toBe(8);
    expect(written.stashTabs[0]).toHaveLength(5);
  });
  it("a save from a newer version is still left alone", () => {
    mem.setItem(save.KEY, JSON.stringify({ ...fixture.save, v: 9 }));
    const r = save.loadGame();
    expect(r.newer).toBe(true);
    expect(save.canSave()).toBe(false);
  });
  it("damaged tab data is repaired, never crashes: a missing tabs list keeps the stash grid as tab 1", () => {
    const s = migrateSave(clone(fixture.save))!;
    const broken = clone(s) as SaveData;
    delete broken.stashTabs;
    broken.player.stash = clone(fixture.save.player.stash);
    const d = migrateSave(broken)!;
    expect(uids(d.stashTabs![0])).toEqual(uids(fixture.save.player.stash!));
    const junk = clone(s) as SaveData;
    junk.stashTabs = [fixture.save.player.stash as BagEntry[], null as never, "x" as never, [{ item: { uid: 1, baseId: "nope" }, x: 0, y: 0 }] as never];
    const d2 = migrateSave(junk)!;
    expect(d2.stashTabs).toHaveLength(STASH_TABS);
    expect(d2.stashTabs![0]).toHaveLength(5);
    expect(d2.stashTabs![3]).toHaveLength(0); // unknown item class dropped, as for every other grid
  });
});

describe("the shared chest on the device", () => {
  it("the v1.51 shared chest is read as tab 1 and its key is never rewritten", () => {
    mem.setItem("ember-crypt-stash-shared", JSON.stringify(fixture.shared));
    const before = mem.getItem("ember-crypt-stash-shared");
    save.seasonCopy(); // v1.63: Season 2 copies the Classic chest once (the v1.51 grid becomes tab 1)
    const sh = save.loadSharedStash()!;
    expect(sh.v).toBe(8);
    expect(sh.at).toBe(fixture.shared.at);
    expect(sh.tabs[0]).toEqual(fixture.shared.items);
    expect(sh.tabs).toHaveLength(1);
    // publishing the tabs writes the new key only
    save.saveSharedStash(sh.at + 1, [sh.tabs[0], [], [{ item: makeItem("ring", 1), x: 0, y: 0 }]], 4);
    expect(mem.getItem("ember-crypt-stash-shared")).toBe(before);
    const now = save.loadSharedStash()!;
    expect(now.tabs[0]).toEqual(fixture.shared.items);
    expect(now.tabs[2]).toHaveLength(1);
    expect(now.open).toBe(4);
  });
  it("an old copy of the app that keeps writing the v1.51 key cannot wipe the tabs", () => {
    save.saveSharedStash(100, [[], [{ item: makeItem("ring", 1), x: 0, y: 0 }]], 3);
    mem.setItem("ember-crypt-stash-shared", JSON.stringify({ v: 7, at: 999, items: [] }));
    expect(save.loadSharedStash()!.tabs[1]).toHaveLength(1);
  });
});

describe("tabs at play time", () => {
  const withItems = () => {
    const g = new Game(events, migrateSave(clone(fixture.save))!);
    g.player.x = g.level.stash!.x + 1;
    g.player.y = g.level.stash!.y;
    return g;
  };
  it("each tab is its own 10×10 grid; switching keeps every item where it was", () => {
    const g = withItems();
    const tab1 = clone(g.player.stash);
    expect(g.setStashTab(1)).toBeNull();
    expect(g.player.stash).toEqual([]);
    g.player.stash.push({ item: makeItem("ring", 4), x: 9, y: 9 });
    expect(g.setStashTab(0)).toBeNull();
    expect(g.player.stash).toEqual(tab1);
    expect(g.stashTabs[1]).toHaveLength(1);
    expect(g.stashTabs[1][0]).toMatchObject({ x: 9, y: 9 });
  });
  it("To stash fills the open tab; From stash takes from it; a full tab says so while another tab has room", () => {
    const g = withItems();
    g.setStashTab(2);
    const axe = g.player.bag.find((e) => e.item.baseId === "axe")!.item;
    expect(g.toStash(axe.uid)).toBeNull();
    expect(uids(g.stashTabs[2])).toEqual([axe.uid]);
    expect(uids(g.stashTabs[0])).not.toContain(axe.uid);
    expect(g.fromStash(axe.uid)).toBeNull();
    expect(g.stashTabs[2]).toHaveLength(0);
    expect(g.player.bag.some((e) => e.item.uid === axe.uid)).toBe(true);
    // fill tab 3 completely
    for (let y = 0; y < STASH_H; y++) for (let x = 0; x < STASH_W; x++) g.player.stash.push({ item: makeItem("ring", 1), x, y });
    expect(g.toStash(axe.uid)).toBe("This stash tab is full");
    expect(g.setStashTab(1)).toBeNull();
    expect(g.toStash(axe.uid)).toBeNull();
  });
  it("the stash only works in camp; Sort too", () => {
    const g = withItems();
    g.goDungeon(1);
    expect(g.sortStash()).toBe(false);
    expect(g.toStash(g.player.bag[0].item.uid)).toBe("The stash is in Ember Camp");
  });
  it("every tab and the open tab survive a save and reload, and the grid is not written twice", () => {
    const g = withItems();
    g.stashUnlockLevel = 45;
    g.setStashTab(4);
    g.player.stash.push({ item: makeItem("amulet", 9), x: 3, y: 3 });
    g.stashTabs[0].push({ item: makeItem("helm", 9), x: 6, y: 0 });
    const s = clone(g.toSave());
    expect(s.player.stash).toBeUndefined();
    expect(s.stashTab).toBe(4);
    const g2 = new Game(events, migrateSave(clone(s))!);
    expect(g2.stashTab).toBe(4);
    expect(g2.player.stash).toHaveLength(1);
    expect(g2.stashTabs[0]).toHaveLength(6);
    expect(g2.stashUnlocked()).toBe(6);
  });
  it("a tab replaced from the shared copy keeps the open tab in range", () => {
    const g = withItems();
    g.stashUnlockLevel = 30;
    g.setStashTab(4);
    g.applySharedTabs([[{ item: makeItem("ring", 1), x: 0, y: 0 }]], 3, g.stashAt + 5);
    expect(g.stashTabs[0]).toHaveLength(1);
    expect(g.stashTab).toBe(4); // tab 5 is still open at hero level 30
    g.stashUnlockLevel = 1;
    g.stashOpen = 3;
    g.stashTab = 7;
    g.applySharedTabs([], 3, g.stashAt + 6);
    expect(g.stashTab).toBeLessThan(g.stashUnlocked());
    expect(g.player.stash).toBe(g.stashTabs[g.stashTab]);
  });
  it("an Amazon's displaced off-hand goes to the open tab first, then any other open tab, never lost", () => {
    const g = withItems();
    g.setStashTab(1);
    const it = makeItem("sword", 3);
    g.player.unclaimed = [it];
    expect(g.placeUnclaimed()).toBe(true);
    expect(uids(g.stashTabs[1])).toEqual([it.uid]);
    g.player.unclaimed = [makeItem("sword", 3)];
    for (let y = 0; y < STASH_H; y++) for (let x = 0; x < STASH_W; x++) g.player.stash.push({ item: makeItem("ring", 1), x, y });
    g.stashTabs[1] = g.player.stash;
    g.stashTabs[1].splice(0, 1); // not exactly full of 1×1s? keep it full: re-add below
    g.player.stash.push({ item: makeItem("ring", 1), x: 0, y: 0 });
    expect(g.placeUnclaimed()).toBe(true);
    expect(g.stashTabs[0].some((e) => e.item.baseId === "sword" && e.item.uid !== 0)).toBe(true);
  });
  it("old duplicate-affix cleanup also reaches items on every tab", () => {
    const g = withItems();
    const dup = makeItem("ring", 5);
    dup.q = "magic";
    dup.mods = [{ s: "life", v: 5 }, { s: "life", v: 9 }];
    g.stashTabs[6].push({ item: dup, x: 0, y: 0 });
    expect(g.mergeDuplicates()).toBe(1);
    expect(dup.mods).toHaveLength(1);
  });
});

describe("Sort", () => {
  const entry = (baseId: string, x: number, y: number, extra: object = {}): BagEntry => ({ item: Object.assign(makeItem(baseId, 12), extra), x, y });
  const noOverlap = (l: BagEntry[], gw: number, gh: number) => {
    const taken = new Set<string>();
    for (const e of l) {
      const s = sizeOf(e.item);
      expect(e.x).toBeGreaterThanOrEqual(0);
      expect(e.y).toBeGreaterThanOrEqual(0);
      expect(e.x + s.w).toBeLessThanOrEqual(gw);
      expect(e.y + s.h).toBeLessThanOrEqual(gh);
      for (let i = 0; i < s.w; i++) for (let j = 0; j < s.h; j++) {
        const k = `${e.x + i},${e.y + j}`;
        expect(taken.has(k)).toBe(false);
        taken.add(k);
      }
    }
  };
  const ids = ["great_sword", "armor", "sword", "axe", "helm", "boots", "gloves", "shield", "belt", "ring", "amulet", "javelin", "wand", "short_bow", "throwing_knife", "hp_potion", "mp_potion", "quarterstaff"];
  /** a tiny seeded generator so the fuzz is repeatable */
  const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const randomGrid = (seed: number, gw: number, gh: number): BagEntry[] => {
    const r = rng(seed);
    const out: BagEntry[] = [];
    const n = 4 + Math.floor(r() * 26);
    for (let i = 0; i < n; i++) {
      const baseId = ids[Math.floor(r() * ids.length)];
      const it = makeItem(baseId, 1 + Math.floor(r() * 40));
      if (baseId.endsWith("potion")) it.qty = 1 + Math.floor(r() * 12);
      const s = sizeOf(it);
      for (let tries = 0; tries < 40; tries++) {
        const x = Math.floor(r() * (gw - s.w + 1)), y = Math.floor(r() * (gh - s.h + 1));
        if (inv.fits(out, s.w, s.h, x, y, -1, gw, gh)) { out.push({ item: it, x, y }); break; }
      }
    }
    return out;
  };
  const potTotals = (l: BagEntry[]) => ({ hp: l.filter((e) => e.item.baseId === "hp_potion").reduce((n, e) => n + inv.potQty(e.item), 0), mp: l.filter((e) => e.item.baseId === "mp_potion").reduce((n, e) => n + inv.potQty(e.item), 0) });

  it("never loses or duplicates an item, never overlaps, always inside the grid (300 random grids, stash and backpack)", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const [gw, gh] = seed % 2 ? [STASH_W, STASH_H] : [GRID_W, GRID_H];
      const l = randomGrid(seed, gw, gh);
      const before = clone(l);
      const pots = potTotals(l);
      const nonPot = before.filter((e) => !e.item.baseId.endsWith("potion")).map((e) => e.item.uid).sort((a, b) => a - b);
      sortGrid(l, gw, gh);
      noOverlap(l, gw, gh);
      expect(l.filter((e) => !e.item.baseId.endsWith("potion")).map((e) => e.item.uid).sort((a, b) => a - b), `seed ${seed}`).toEqual(nonPot);
      expect(potTotals(l), `seed ${seed}`).toEqual(pots);
      expect(new Set(l.map((e) => e.item.uid)).size).toBe(l.length);
      // item data is untouched (only x/y, and potion counts when stacks merge)
      for (const e of l) {
        const was = before.find((b) => b.item.uid === e.item.uid);
        if (was && !e.item.baseId.endsWith("potion")) expect(e.item).toEqual(was.item);
      }
    }
  });
  it("is deterministic (any starting order lands the same) and a second Sort changes nothing", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const l = randomGrid(seed, STASH_W, STASH_H);
      const shuffled = clone(l).reverse().map((e, i) => (i % 2 ? e : { ...e }));
      sortGrid(l, STASH_W, STASH_H);
      sortGrid(shuffled, STASH_W, STASH_H);
      const key = (g: BagEntry[]) => g.map((e) => `${e.item.uid}@${e.x},${e.y}`).sort().join("|");
      expect(key(shuffled)).toBe(key(l));
      const once = key(l);
      expect(sortGrid(l, STASH_W, STASH_H)).toBe(false);
      expect(key(l)).toBe(once);
    }
  });
  it("biggest first from the top-left, similar gear grouped, potions stacked into full stacks", () => {
    const l = [
      entry("ring", 9, 9), entry("great_sword", 8, 6), entry("armor", 0, 7), entry("sword", 5, 5), entry("helm", 4, 4), entry("sword", 7, 0),
      entry("hp_potion", 2, 0, { qty: 20 }), entry("hp_potion", 6, 9, { qty: 5 }), entry("hp_potion", 3, 3, { qty: 4 }),
    ];
    sortGrid(l, STASH_W, STASH_H);
    const at = (id: string) => l.filter((e) => e.item.baseId === id).sort((a, b) => a.x - b.x || a.y - b.y);
    expect(at("great_sword")[0]).toMatchObject({ x: 0, y: 0 });
    // sizes never go up as the packer moves along columns: the first item placed is the biggest
    const area = (e: BagEntry) => sizeOf(e.item).w * sizeOf(e.item).h;
    const order = [...l].sort((a, b) => a.x - b.x || a.y - b.y);
    expect(area(order[0])).toBe(8);
    // 29 potions become a stack of 20 and a stack of 9
    expect(at("hp_potion").map((e) => inv.potQty(e.item)).sort((a, b) => b - a)).toEqual([20, 9]);
    // everything is packed at the top-left: the last column holds nothing but free space
    expect(Math.max(...l.map((e) => e.x + sizeOf(e.item).w))).toBeLessThanOrEqual(5);
  });
  it("same-size items are grouped by kind: amulets, then rings, then potions", () => {
    const l = [entry("ring", 9, 9), entry("hp_potion", 0, 0, { qty: 3 }), entry("amulet", 5, 5), entry("ring", 1, 1), entry("amulet", 2, 8), entry("ring", 7, 7), entry("mp_potion", 8, 0, { qty: 2 }), entry("amulet", 0, 9)];
    sortGrid(l, STASH_W, STASH_H);
    const seq = [...l].sort((a, b) => a.x - b.x || a.y - b.y).map((e) => e.item.baseId);
    expect(seq).toEqual(["amulet", "amulet", "amulet", "ring", "ring", "ring", "hp_potion", "mp_potion"]);
  });
  it("a grid that can't be repacked (damaged, overlapping) is left exactly as it was", () => {
    const l = [entry("great_sword", 0, 0), entry("great_sword", 0, 0)]; // overlapping on purpose
    const before = clone(l);
    sortGrid(l, 2, 4); // only room for one
    expect(l).toEqual(before);
  });
  it("Game.sortStash / sortBag: item counts and gold are unchanged, and the shared stash is marked changed", () => {
    const g = new Game(events, migrateSave(clone(fixture.save))!);
    g.player.stash[0].x = 7; g.player.stash[0].y = 6;
    const nb = g.player.bag.length, ns = g.player.stash.length;
    const t0 = g.stashAt;
    expect(g.sortStash()).toBe(true);
    expect(g.stashAt).toBeGreaterThan(t0);
    expect(g.player.stash).toHaveLength(ns);
    g.player.bag[0].x = 9; g.player.bag[0].y = 7;
    expect(g.sortBag()).toBe(true);
    expect(g.player.bag).toHaveLength(nb);
    expect(g.player.stashGold).toBe(777);
    expect(g.stashTabs[0]).toBe(g.player.stash);
    expect(g.sortBag()).toBe(false);
  });
  it("sorting one tab never touches the other tabs", () => {
    const g = new Game(events, migrateSave(clone(fixture.save))!);
    g.stashUnlockLevel = 20;
    g.setStashTab(1);
    g.player.stash.push({ item: makeItem("ring", 1), x: 9, y: 9 }, { item: makeItem("great_sword", 1), x: 5, y: 5 });
    g.setStashTab(0);
    const other = clone(g.stashTabs[1]);
    g.sortStash();
    expect(g.stashTabs[1]).toEqual(other);
  });
});

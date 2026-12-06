import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { Game, type GameEvents, SAVE_VERSION, migrateSave, type SaveData } from "../src/game";
import {
  GRID_H,
  GRID_W,
  STASH_H,
  STASH_TABS,
  STASH_TABS_START,
  STASH_W,
  type BagEntry,
  sizeOf,
  sortGrid,
  stashTabsUnlocked,
} from "../src/inventory";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

const idsOf = (list: BagEntry[]) => list.map((e) => e.item.uid).sort((a, b) => a - b);
const footprint = (list: BagEntry[]) => list.reduce((n, e) => n + sizeOf(e.item).w * sizeOf(e.item).h, 0);

const v7 = (): SaveData =>
  ({
    v: 7,
    seed: 11,
    floor: 1,
    maxFloor: 8,
    stashAt: 50,
    player: {
      cls: "barbarian",
      name: "Garr",
      level: 12,
      xp: 0,
      base: { str: 40, dex: 25, vit: 30, ene: 10 },
      statPoints: 0,
      skillPoints: 0,
      skills: { bash: 1 },
      slots: [null, null, null],
      gold: 100,
      hpPots: 1,
      mpPots: 0,
      kills: 3,
      equip: {},
      bag: [{ item: { uid: 21, baseId: "ring", ilvl: 4 }, x: 9, y: 7 }],
      stash: [
        { item: { uid: 31, baseId: "great_sword", ilvl: 20 }, x: 2, y: 3 },
        { item: { uid: 32, baseId: "hp_potion", qty: 4 }, x: 8, y: 8 },
      ],
    },
  }) as SaveData;

describe("town stash tab unlocks", () => {
  it("starts with 3 tabs and opens more as the highest hero levels", () => {
    expect(STASH_TABS).toBe(10);
    expect(stashTabsUnlocked(1)).toBe(STASH_TABS_START);
    expect(stashTabsUnlocked(19)).toBe(3);
    expect(stashTabsUnlocked(20)).toBe(4);
    expect(stashTabsUnlocked(80)).toBe(10);
    expect(stashTabsUnlocked(99)).toBe(10);
  });
});

describe("stash tab migration", () => {
  it("puts every existing town-stash item on tab 1 and leaves the rest empty", () => {
    const d = migrateSave(JSON.parse(JSON.stringify(v7())))!;
    expect(d.v).toBe(SAVE_VERSION);
    expect(d.v).toBe(7);
    expect(d.stashTab).toBe(0);
    expect(d.stashTabs).toHaveLength(STASH_TABS);
    expect(d.stashTabs![0].map((e) => e.item.uid)).toEqual([31, 32]);
    expect(d.player.stash!.map((e) => e.item.uid)).toEqual([31, 32]);
    expect(d.stashTabs!.slice(1).every((t) => t.length === 0)).toBe(true);
    expect(d.player.bag!.map((e) => e.item.uid)).toEqual([21]);
  });

  it("a loaded hero keeps tab-1 items in the open stash", () => {
    const g = new Game(events, migrateSave(JSON.parse(JSON.stringify(v7()))));
    expect(g.stashTabs).toHaveLength(STASH_TABS);
    expect(g.stashTab).toBe(0);
    expect(g.player.stash.map((e) => e.item.uid)).toEqual([31, 32]);
    expect(g.setStashTab(1)).toBeNull();
    expect(g.stashTab).toBe(1);
    expect(g.player.stash).toEqual([]);
    expect(g.stashTabs[0].map((e) => e.item.uid)).toEqual([31, 32]);
    expect(g.setStashTab(0)).toBeNull();
    expect(g.player.stash.map((e) => e.item.uid)).toEqual([31, 32]);
  });

  it("locked tabs stay closed and say how they unlock", () => {
    const g = new Game(events, migrateSave(JSON.parse(JSON.stringify(v7()))));
    g.stashUnlockLevel = 12;
    expect(g.stashUnlocked()).toBe(3);
    const err = g.setStashTab(3);
    expect(err).toMatch(/Tab 4 unlocks when any hero reaches level 20/);
    expect(g.stashTab).toBe(0);
  });
});

describe("auto-sort packs for space", () => {
  it("never loses or duplicates items, is deterministic, and fills from the top-left", () => {
    const bag: BagEntry[] = [];
    const place = (baseId: string, x: number, y: number, extra?: Partial<ReturnType<typeof makeItem>>) => {
      const item = Object.assign(makeItem(baseId, 10), extra);
      bag.push({ item, x, y });
    };
    place("great_sword", 8, 6); // 2x4, bottom-right
    place("armor", 0, 5); // 2x3
    place("sword", 6, 0);
    place("helm", 4, 4);
    place("ring", 9, 0, { q: "rare", name: "Ruby Ring" });
    place("ring", 3, 7, { q: "magic" });
    place("amulet", 5, 7);
    place("hp_potion", 2, 0, { qty: 6 });
    place("hp_potion", 7, 7, { qty: 5 });
    place("axe", 0, 0);
    place("boots", 8, 0);
    place("belt", 3, 0);
    const beforeIds = idsOf(bag);
    const beforeHp = bag.filter((e) => e.item.baseId === "hp_potion").reduce((n, e) => n + (e.item.qty ?? 1), 0);
    const cells = footprint(bag);
    const again: BagEntry[] = bag.map((e) => ({ item: { ...e.item, mods: e.item.mods ? [...e.item.mods] : undefined }, x: e.x, y: e.y }));

    expect(sortGrid(bag, STASH_W, STASH_H)).toBe(true);
    expect(idsOf(bag).length).toBeLessThan(beforeIds.length); // two potion stacks merged
    expect(bag.filter((e) => e.item.baseId === "hp_potion").reduce((n, e) => n + (e.item.qty ?? 1), 0)).toBe(beforeHp);
    expect(footprint(bag)).toBe(cells - 1); // one 1x1 cell freed by the merge (11 potions in one stack)
    // biggest item is in the first column
    const gs = bag.find((e) => e.item.baseId === "great_sword")!;
    expect({ x: gs.x, y: gs.y }).toEqual({ x: 0, y: 0 });
    // same input always lands the same way
    expect(sortGrid(again, STASH_W, STASH_H)).toBe(true);
    expect(again.map((e) => [e.item.baseId, e.x, e.y, e.item.qty ?? 1])).toEqual(bag.map((e) => [e.item.baseId, e.x, e.y, e.item.qty ?? 1]));
    // already packed: a second pass is a no-op
    expect(sortGrid(bag, STASH_W, STASH_H)).toBe(false);
  });

  it("packs the backpack on 10×8 the same way", () => {
    const bag: BagEntry[] = [
      { item: makeItem("javelin", 4), x: 9, y: 4 },
      { item: makeItem("armor", 8), x: 0, y: 5 },
      { item: makeItem("ring", 3), x: 5, y: 2 },
    ];
    const uids = idsOf(bag);
    expect(sortGrid(bag, GRID_W, GRID_H)).toBe(true);
    expect(idsOf(bag)).toEqual(uids);
    expect(bag[0].item.baseId === "javelin" || bag.find((e) => e.item.baseId === "javelin")!.x === 0).toBe(true);
  });
});

describe("Game sort and tab switching keep every item", () => {
  it("sortStash and sortBag only rearrange, and fromStash still leaves the tab in sync", () => {
    const g = new Game(events, migrateSave(JSON.parse(JSON.stringify(v7()))));
    g.player.x = g.level.stash!.x + 1;
    g.player.y = g.level.stash!.y;
    // scatter the sword onto a later column
    g.player.stash[0].x = 8;
    g.player.stash[0].y = 6;
    expect(g.sortStash()).toBe(true);
    expect(g.player.stash.find((e) => e.item.uid === 31)).toMatchObject({ x: 0, y: 0 });
    expect(g.sortBag()).toBe(true);
    expect(g.player.bag[0]).toMatchObject({ x: 0, y: 0, item: { uid: 21 } });
    expect(g.fromStash(32)).toBeNull();
    expect(g.stashTabs[0].some((e) => e.item.uid === 32)).toBe(false);
    expect(g.player.stash.some((e) => e.item.uid === 32)).toBe(false);
    expect(g.player.bag.some((e) => e.item.uid === 32)).toBe(true);
  });
});

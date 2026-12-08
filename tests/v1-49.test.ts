// v1.49: merchant stock is never more than 5 levels above the character (item level and required level).
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { BASE_BY_ID, affixReqLevel, ilvlOf, itemReqs, type Item } from "../src/data/items";
import { treeOpenAt } from "../src/data/affixes";
import { HERO_CLASSES, SKILL_BY_ID, skillUnlockLevel } from "../src/data/skills";
import { Game, SAVE_VERSION, VENDOR_LEVEL_SLACK, vendorMaxIlvl, vendorMaxReq, xpForLevel, type GameEvents } from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

function hero(cls: (typeof HERO_CLASSES)[number] = "barbarian", level = 1) {
  const g = new Game(events, null, 11, { cls, name: "T" });
  g.player.level = level;
  g.maxFloor = 80; // the old shop used deepest floor × 1.4; this would have been far too high
  g.goTown(true);
  return g;
}

function checkStock(g: Game, charLevel: number, label: string) {
  const cap = vendorMaxIlvl(charLevel);
  expect(cap).toBe(charLevel + VENDOR_LEVEL_SLACK);
  expect(vendorMaxReq(charLevel)).toBe(cap);
  expect(g.vendorStock.length, label).toBeGreaterThan(5);
  for (const e of g.vendorStock) {
    const it = e.item;
    if (BASE_BY_ID[it.baseId]?.potion) {
      expect(itemReqs(it).lvl, `${label} potion`).toBe(0);
      continue;
    }
    expect(ilvlOf(it), `${label} ${it.baseId} ilvl`).toBeLessThanOrEqual(cap);
    expect(itemReqs(it).lvl, `${label} ${it.baseId} req`).toBeLessThanOrEqual(cap);
    expect(affixReqLevel(ilvlOf(it)), `${label} ${it.baseId} affix gate`).toBeLessThanOrEqual(cap);
    for (const m of it.mods ?? []) {
      if (m.s === "skill") expect(skillUnlockLevel(SKILL_BY_ID[m.sk!]), `${label} +skill ${m.sk}`).toBeLessThanOrEqual(affixReqLevel(ilvlOf(it)));
      if (m.s === "tabsk") expect(treeOpenAt(m.sk as never, affixReqLevel(ilvlOf(it))), `${label} tree ${m.sk}`).toBe(true);
    }
  }
}

describe("v1.49 release", () => {
  it("version, patch note, cache v86+, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.49").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.49");
    expect(note).toBeTruthy();
    expect(note!.title).toMatch(/hilde|wares|five|5/i);
    const txt = note!.notes.join(" ");
    expect(txt).toMatch(/five levels|5 levels/i);
    expect(txt).toMatch(/required level|item level/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(86|[8-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(VENDOR_LEVEL_SLACK).toBe(5);
  });
  it("the cap is shared (not class-specific) and lives in one helper", () => {
    expect(vendorMaxIlvl(1)).toBe(6);
    expect(vendorMaxIlvl(20)).toBe(25);
    expect(vendorMaxIlvl(0)).toBe(6);
    expect(gameSrc).toMatch(/export const vendorMaxIlvl/);
    expect(gameSrc).not.toMatch(/vendorMaxIlvl[^\n]{0,80}(barbarian|amazon|sorceress|wizard|berserker)/);
  });
});

describe("v1.49 merchant stock stays within character level + 5", () => {
  it("a level-1 character never sees vendor items above ilvl 6 or required level 6, even with a deep max floor, every class", () => {
    for (const cls of HERO_CLASSES) {
      const g = hero(cls, 1);
      for (let k = 0; k < 8; k++) {
        g.time += 3.7;
        g.restock();
        checkStock(g, 1, `${cls} lv1 #${k}`);
      }
    }
  });

  it("a mid-level character (20) is capped at 25, even with a deep max floor, every class", () => {
    for (const cls of HERO_CLASSES) {
      const g = hero(cls, 20);
      for (let k = 0; k < 8; k++) {
        g.time += 3.7;
        g.restock();
        checkStock(g, 20, `${cls} lv20 #${k}`);
      }
    }
  });

  it("stock refreshes when the character levels up in camp, and the new cap applies", () => {
    const g = hero("berserker", 1);
    g.restock();
    const before = g.vendorStock.map((e) => e.item.uid);
    expect(g.vendorStockLevel).toBe(1);
    const need = xpForLevel(2) - g.player.xp + 5;
    expect(g.inTown).toBe(true);
    g.gainXp(need);
    expect(g.player.level).toBeGreaterThanOrEqual(2);
    expect(g.vendorStockLevel).toBe(g.player.level);
    expect(g.vendorStock.map((e) => e.item.uid)).not.toEqual(before);
    checkStock(g, g.player.level, "after ding");
  });

  it("opening the shop after a level-up restocks if needed (ensureVendorStock)", () => {
    const g = hero("amazon", 1);
    g.restock();
    expect(g.vendorStockLevel).toBe(1);
    g.player.level = 10;
    g.ensureVendorStock();
    expect(g.vendorStockLevel).toBe(10);
    checkStock(g, 10, "ensure after set level");
  });

  it("buy-back is still the items you sold: a high-level sold item is not recapped", () => {
    const g = hero("barbarian", 1);
    g.goTown(true);
    const high: Item = { ...g.player.equip.main!, ilvl: 40, q: "magic", mods: [{ s: "str", v: 10 }] };
    g.buyback = [high];
    expect(ilvlOf(g.buyback[0])).toBe(40);
    g.restock();
    expect(ilvlOf(g.buyback[0])).toBe(40);
    expect(g.buyback[0]).toBe(high);
  });
});

// v1.73: All crafting unified at Brann the Runesmith + live Possible Rolls; standalone Horadric Cube prop removed.
import { describe, expect, it } from "vitest";
import { PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import cssSrc from "../src/styles.css?raw";
import * as A from "../src/data/affixes";
import * as C from "../src/data/cube";
import { makeItem, type Item } from "../src/data/items";
import { Game, SAVE_VERSION, type GameEvents } from "../src/game";
import { generateTown } from "../src/map";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("v1.73 release", () => {
  it("version 1.73+, plain patch note, cache v110+, save version unchanged (8)", () => {
    expect(PATCH_NOTES.some((n) => n.version === "1.73")).toBe(true);
    const n73 = PATCH_NOTES.find((n) => n.version === "1.73")!;
    expect(n73.date).toBe("2026-12-18");
    const t = n73.notes.join(" ");
    expect(t).toMatch(/Brann/);
    expect(t).toMatch(/Possible Rolls|possible rolls/);
    expect(t).toMatch(/saves/i);
    expect(Number(/ember-crypt-shell-v(\d+)/.exec(swSrc)![1])).toBeGreaterThanOrEqual(110);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("unified Brann & removed Horadric Cube prop", () => {
  it("no standalone Horadric Cube prop in camp; Brann is present", () => {
    const town = generateTown();
    expect((town as { cube?: unknown }).cube).toBeUndefined();
    expect(town.crafter).toBeTruthy();
  });

  it("no standalone Cube tab in UI; Brann Craft exposes Add Affix, Temper, Enchant, Masterwork and Possible Rolls", () => {
    expect(uiSrc).not.toMatch(/open("cube")/);
    expect(uiSrc).not.toMatch(/pbody-cube/);
    expect(cssSrc).not.toMatch(/pbody-cube/);
    for (const act of ["br-open", "br-pick", "br-sub", "br-rolls", "br-do-add", "br-do-temper", "br-do-enchant", "br-keep", "br-revert", "br-do-mw"]) {
      expect(uiSrc, act).toContain(act);
    }
  });
});

describe("possibleRolls live pool helper", () => {
  it("Temper possibleRolls matches cubeChoices() for every category across item types and detects already-on-item & same-stat exclusions", () => {
    const sword: Item = {
      ...makeItem("great_sword", 68),
      q: "rare",
      name: "Doom Cleaver",
      aff: ["edmg", "ias", "ll"],
      mods: [
        { s: "edmg", v: 72 },
        { s: "ias", v: 20 },
        { s: "ll", v: 6 },
      ],
    };

    for (const cat of C.CUBE_CATS) {
      const res = C.possibleRolls(sword, "temper", { cat, cls: "berserker", res: "Fury" });
      const expected = A.cubeChoices(sword, cat, { temper: true, cls: "berserker" }).map((a) => a.id);
      expect(res.can.map((o) => o.id)).toEqual(expected);
      for (const o of res.can) {
        expect(o.cat).toBe(cat);
        expect(o.range.length).toBeGreaterThan(0);
      }
    }

    // On Doom Cleaver (edmg + ias), OFF won't-roll must include edmg ("already on item"), ias ("already on item"), and edmg_ar ("same stat on item")
    const off = C.possibleRolls(sword, "temper", { cat: "off", cls: "berserker" });
    const wontById = new Map(off.wont.map((o) => [o.id, o.why]));
    expect(wontById.get("edmg")).toBe("already on item");
    expect(wontById.get("ias")).toBe("already on item");
    expect(wontById.get("edmg_ar")).toBe("same stat on item");
  });

  it("Enchant possibleRolls matches cubeAnyChoices() across all categories and respects replaceId", () => {
    const staff = A.enchant(makeItem("battle_staff", 60), "rare", rng(7), "wizard");
    const general = C.possibleRolls(staff, "enchant", { cls: "wizard", res: "Arcane" });
    const expectedGeneral = new Set(A.cubeAnyChoices(staff, { cls: "wizard" }).map((a) => a.id));
    expect(new Set(general.can.map((o) => o.id))).toEqual(expectedGeneral);
    // Staff must never show attack affixes like edmg or ias
    const allIds = [...general.can, ...general.wont].map((o) => o.id);
    expect(allIds).not.toContain("edmg");
    expect(allIds).not.toContain("ias");
    // +Mana displays with hero resource name
    const manaOpt = [...general.can, ...general.wont].find((o) => o.id === "mana");
    expect(manaOpt?.label).toBe("+ to Arcane");

    // With replaceId set to an existing plain line, that line is marked "current line" in wont
    const firstPlain = C.cubeLines(staff).find((l) => l.kind === "plain" && l.id);
    expect(firstPlain?.id).toBeTruthy();
    const targeted = C.possibleRolls(staff, "enchant", { cls: "wizard", replaceId: firstPlain!.id! });
    const expectedTargeted = new Set(A.cubeAnyChoices(staff, { cls: "wizard", ignore: firstPlain!.mods, noIds: new Set([firstPlain!.id!]) }).map((a) => a.id));
    expect(new Set(targeted.can.map((o) => o.id))).toEqual(expectedTargeted);
    expect(targeted.wont.find((o) => o.id === firstPlain!.id)?.why).toBe("current line");
  });

  it("Add Affix possibleRolls leaves out Temper-only lines and excludes stats already on the item", () => {
    const armor = A.enchant(makeItem("armor", 50), "magic", rng(11), "wildlance");
    // Add a temper-only Offensive line (t_ias) and verify Add Affix leaves out ALL temper-only lines
    C.doTemper(armor, "off", rng(12), "wildlance");
    const add = C.possibleRolls(armor, "add", { cls: "wildlance" });
    expect(add.can.length).toBeGreaterThan(0);
    for (const o of [...add.can, ...add.wont]) {
      expect(o.temperOnly).toBe(false);
      expect(C.isTemperOnly(o.id)).toBe(false);
    }
  });

  it("value ranges respect v1.54 tier fading at high item level", () => {
    const highRing = makeItem("ring", 112);
    const utl = C.possibleRolls(highRing, "temper", { cat: "utl", cls: "berserker" });
    const strOpt = utl.can.find((o) => o.id === "str");
    expect(strOpt).toBeTruthy();
    // At ilvl 112, low +1/+2 tiers of Strength have faded out; only top tier (+10 to +15) rolls
    expect(strOpt!.range).toBe("+10 to +15");
  });
});

describe("pending enchant guard & v1.72 save compatibility", () => {
  it("pending enchant blocks Brann Add Affix until resolved, and v1.72 saves load & resolve cleanly", () => {
    const g = new Game(events, null, 9, { cls: "berserker" });
    g.goTown(true);
    g.mats = { c: 120, s: 40, p: 5 };
    g.player.gold = 200000;
    const it = A.enchant(makeItem("axe", 40), "magic", rng(3), "berserker");
    g.player.equip.main = it;

    // Temper + Enchant (leaving pending result)
    expect(g.cubeTemper({ slot: "main" }, "def", rng(4)).err).toBeUndefined();
    const ln = C.cubeLines(it).find((l) => l.kind === "plain" && l.id)!;
    expect(g.cubeEnchant({ slot: "main" }, ln.id!, rng(5)).err).toBeUndefined();
    expect(it.cube?.pend).toBeTruthy();

    // Pending enchant blocks Add Affix, Temper, Enchant, and Masterwork
    expect(g.craftQuote(it).ok).toBe(false);
    expect(g.craftQuote(it).why).toMatch(/Keep or revert/);
    expect(g.temperQuote(it, "off").ok).toBe(false);
    expect(g.mwQuote(it).ok).toBe(false);

    // Round-trip save (simulating a v1.72 save with mats, temper, lock, pend)
    const snap = g.toSave();
    const g2 = new Game(events, snap, 9, { cls: "berserker" });
    g2.goTown(true);
    expect(g2.mats).toEqual(g.mats);
    const loaded = g2.player.equip.main!;
    expect(loaded.cube?.t?.length).toBe(1);
    expect(loaded.cube?.lock).toBe(ln.id);
    expect(loaded.cube?.pend).toBeTruthy();

    // Resolve keep, then Add Affix + Masterwork work cleanly
    expect(g2.cubeResolve({ slot: "main" }, true)).toBeNull();
    expect(loaded.cube?.pend).toBeUndefined();
    expect(g2.craftQuote(loaded).ok).toBe(true);
    expect(g2.craft({ slot: "main" }, rng(6))).toBeNull();
    expect(g2.cubeMasterwork({ slot: "main" }, rng(7)).up).toBe(true);
    expect(C.mwRank(loaded)).toBe(1);
  });
});

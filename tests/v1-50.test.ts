// v1.50: Strength and Dexterity requirements drop the hidden 1.35 markup; item levels past 60 count at half.
// Armor is retuned so a caster spending 20–25% of their points on Strength can wear on-level gear.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import {
  BASE_BY_ID, REQ_STAT_FULL_ILVL, baseDamage, baseDefense, ilvlOf, itemDamage, itemDefense, itemReqs, makeItem, reqStat, reqStatLevel,
} from "../src/data/items";
import { HERO_CLASSES } from "../src/data/skills";
import { CLASS_DEF, Game, SAVE_VERSION, type GameEvents } from "../src/game";
import swSrc from "../public/sw.js?raw";
import itemsSrc from "../src/data/items.ts?raw";
import guideSrc from "../src/guide.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

describe("v1.50 release", () => {
  it("version, patch note, cache v87+, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.50").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.50")!;
    expect(note).toBeTruthy();
    expect(note.title).toMatch(/strength|dexterity|gear/i);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/180/);
    expect(txt).toMatch(/95/);
    expect(txt).toMatch(/79/);
    expect(txt).toMatch(/saves don't need converting|saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(87|[8-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("the requirement helper is shared (not class-specific) and has no 1.35 markup", () => {
    expect(REQ_STAT_FULL_ILVL).toBe(60);
    expect(reqStatLevel(1)).toBe(1);
    expect(reqStatLevel(60)).toBe(60);
    expect(reqStatLevel(81)).toBe(70.5);
    expect(reqStatLevel(99)).toBe(79.5);
    expect(itemsSrc).toMatch(/export const reqStatLevel/);
    expect(itemsSrc).not.toMatch(/reqStatLevel[^\n]{0,80}(barbarian|amazon|sorceress|wizard|berserker)/);
    expect(itemsSrc).not.toMatch(/\*\s*1\.35|× 1\.35|\* 1\.35/);
  });
  it("the Item Guide prints the real formula: a + b × L, levels past 60 at half, no extra markup", () => {
    expect(guideSrc).toMatch(/60 \+ half of anything past 60|half of anything past \$\{REQ_STAT_FULL_ILVL\}/);
    expect(guideSrc).toMatch(/no extra markup/i);
    expect(guideSrc).not.toMatch(/×ilvl \* 1\.35|ilvl \* 1\.35|×ilvl×1\.35/);
    expect(guideSrc).toMatch(/\$\{name\} \$\{p\[0\]\} \+ \$\{p\[1\]\}×L/);
  });
});

describe("v1.50 no-markup scaling and the 60 / half plateau", () => {
  it("a Great Sword at item level 81 is 180 Strength and 95 Dexterity", () => {
    const r = itemReqs(makeItem("great_sword", 81));
    expect(r).toEqual({ str: 180, dex: 95, lvl: 0 });
  });
  it("a level-81 chest is 79 Strength, and the helm and shield stay in a caster's 20–25% Strength budget", () => {
    expect(itemReqs(makeItem("armor", 81)).str).toBe(79);
    expect(itemReqs(makeItem("helm", 81)).str).toBe(49);
    expect(itemReqs(makeItem("shield", 81)).str).toBe(79);
  });
  it("below 60, requirements are a + b × item level with no 1.35 markup (Great Sword and armor at a few key levels)", () => {
    const gs = (L: number) => itemReqs(makeItem("great_sword", L));
    expect(gs(20)).toEqual({ str: 64, dex: 34, lvl: 0 }); // 18+2.3×20, 10+1.2×20
    expect(gs(40)).toEqual({ str: 110, dex: 58, lvl: 0 });
    expect(gs(60)).toEqual({ str: 156, dex: 82, lvl: 0 });
    expect(itemReqs(makeItem("armor", 20)).str).toBe(28); // 8+1.0×20
    expect(itemReqs(makeItem("armor", 60)).str).toBe(68);
    // the old hidden markup would have been ~35% higher
    expect(gs(60).str).toBeLessThan(Math.round(18 + 2.3 * 60 * 1.35));
  });
  it("past 60, further item levels count at half (Great Sword at 70, 81, 99)", () => {
    const gs = (L: number) => itemReqs(makeItem("great_sword", L));
    expect(gs(70)).toEqual({ str: 168, dex: 88, lvl: 0 }); // L' = 65
    expect(gs(81)).toEqual({ str: 180, dex: 95, lvl: 0 }); // L' = 70.5
    expect(gs(99)).toEqual({ str: 201, dex: 105, lvl: 0 }); // L' = 79.5
  });
  it("the same item has the same requirements for every class, and an existing item picks up the new numbers immediately", () => {
    const it = makeItem("great_sword", 81);
    it.mods = [{ s: "edmg", v: 40 }];
    it.q = "rare";
    const r = itemReqs(it);
    expect(r.str).toBe(180);
    expect(r.dex).toBe(95);
    expect(r.lvl).toBe(Math.floor(81 * 0.75)); // required character level is unchanged
    for (const cls of HERO_CLASSES) {
      const g = new Game(events, null, 11, { cls, name: "T" });
      expect(itemReqs(it), cls).toEqual(r);
      expect(g.meetsReq).toBeTypeOf("function");
    }
    // damage and defense are unchanged (same item-level formulas as before; armor retune does not touch defMul)
    expect(baseDamage(BASE_BY_ID.great_sword, 81)).toEqual([91, 274]);
    expect(itemDamage(it)).toEqual([127, 383]); // +40% enhanced damage on that same base
    expect(baseDefense(BASE_BY_ID.armor, 81)).toBe(264);
    expect(itemDefense(makeItem("armor", 81))).toBe(264);
  });
  it("a sorceress or wizard spending 25% of their points on Strength can wear an on-level chest, helm and shield at 81", () => {
    for (const cls of ["sorceress", "wizard"] as const) {
      const g = new Game(events, null, 11, { cls, name: "T" });
      const start = CLASS_DEF[cls].stats.str;
      g.player.level = 81;
      g.player.base = { ...g.player.base, str: start + Math.round(0.25 * 5 * 80) }; // 10 + 100 = 110
      expect(g.player.base.str).toBe(110);
      expect(itemReqs(makeItem("armor", 81)).str).toBeLessThanOrEqual(110);
      expect(g.meetsReq(makeItem("armor", 81)), `${cls} chest`).toBe(true);
      expect(g.meetsReq(makeItem("helm", 81)), `${cls} helm`).toBe(true);
      expect(g.meetsReq(makeItem("shield", 81)), `${cls} shield`).toBe(true);
      // 20% (10 + 80 = 90) also covers the retuned chest
      g.player.base.str = start + Math.round(0.20 * 5 * 80);
      expect(g.player.base.str).toBe(90);
      expect(g.meetsReq(makeItem("armor", 81)), `${cls} chest at 20%`).toBe(true);
    }
  });
  it("reqStat is the only Strength/Dexterity requirement path (itemReqs uses it)", () => {
    expect(reqStat([18, 2.3], 81)).toBe(180);
    expect(reqStat([10, 1.2], 81)).toBe(95);
    expect(reqStat([8, 1.0], 81)).toBe(79); // 8 + 70.5, Math.round half-up
    expect(reqStat(undefined, 81)).toBe(0);
    expect(ilvlOf(makeItem("great_sword", 81))).toBe(81);
  });
});

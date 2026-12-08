import { describe, it, expect } from "vitest";
import swSrc from "../public/sw.js?raw";
import { PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { AFFIXES, craftAffix, enchant, traitAllows, statsOf } from "../src/data/affixes";
import { ITEM_BASES, BASE_BY_ID, makeItem, type Mod } from "../src/data/items";
import { CLASS_TABS, HERO_CLASSES, SKILL_BY_ID, type HeroClass } from "../src/data/skills";
import { useClassicAffixPool } from "./classicAffixes";
useClassicAffixPool(); // v1.63: these pin the Classic +skill rules (dormant in Season 2)

// small seeded rng so failures reproduce
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const AFFIX_BASES = ITEM_BASES.filter((b) => !b.potion && b.slot !== "quiver");
const casters = AFFIX_BASES.filter((b) => b.role === "caster").map((b) => b.id);
const attackers = AFFIX_BASES.filter((b) => b.role === "attack").map((b) => b.id);
const ATTACK_STATS = new Set(["edmg", "mindmg", "maxdmg", "ar", "ias", "str", "dex"]); // v1.54: Strength and Dexterity too
const CASTER_STATS = new Set(["fcr", "mana", "sdmg"]); // v1.54: +Arcane/Mana and % Spell Damage

describe("v1.37 release", () => {
  it("version, patch note on top, cache v74+, save version 7", () => {
    expect(PATCH_NOTES.find((n) => n.version === "1.37")).toBeTruthy();
    expect(PATCH_NOTES.find((n) => n.version === "1.37")!.notes.join(" ")).toMatch(/Faster Cast Rate/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:7[4-9]|[89]\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.37 affix families by base (data-driven)", () => {
  it("caster bases are staves, wands and orbs; every other weapon is an attack base", () => {
    expect(casters.sort()).toEqual(["battle_staff", "orb", "wand"]);
    expect(attackers).toContain("quarterstaff");
    expect(attackers).toContain("long_bow");
    expect(attackers).toContain("javelin");
    expect(attackers).toContain("throwing_knife");
    expect(attackers.some((id) => casters.includes(id))).toBe(false);
    expect(BASE_BY_ID.armor.role).toBeUndefined();
    expect(BASE_BY_ID.ring.role).toBeUndefined();
  });
  it("traits: attack affixes and caster affixes are tagged", () => {
    expect(AFFIXES.filter((a) => a.trait === "attack").map((a) => a.id).sort()).toEqual(["ar", "dex", "edmg", "edmg_ar", "ias", "maxdmg", "mindmg", "str"]);
    expect(AFFIXES.filter((a) => a.trait === "caster").map((a) => a.id).sort()).toEqual(["fcr", "mana", "sdmg"]);
    const ar = AFFIXES.find((a) => a.id === "ar")!;
    expect(traitAllows(ar, "wand")).toBe(false);
    expect(traitAllows(ar, "sword")).toBe(true);
    expect(traitAllows(ar, "gloves")).toBe(true);
  });
  for (const cls of [undefined, ...HERO_CLASSES]) {
    it(`rolled drops never break the split (finder ${cls ?? "none"})`, () => {
      const r = rng(7 + (cls?.length ?? 0));
      for (const b of AFFIX_BASES) {
        for (let n = 0; n < 150; n++) {
          const it = makeItem(b.id, 1 + Math.floor(r() * 40));
          enchant(it, n % 2 ? "rare" : "magic", r, cls);
          for (const m of it.mods ?? []) {
            if (b.role === "caster") expect(ATTACK_STATS.has(m.s), `${b.id} rolled ${m.s}`).toBe(false);
            if (b.role === "attack") expect(CASTER_STATS.has(m.s), `${b.id} rolled ${m.s}`).toBe(false);
          }
          // the affix ids too (edmg_ar is a combined affix)
          for (const k of it.aff ?? []) {
            const a = AFFIXES.find((x) => x.id === k)!;
            expect(traitAllows(a, b.id), `${b.id} rolled affix ${k}`).toBe(true);
          }
        }
      }
    });
  }
  it("neutral slots keep every affix", () => {
    for (const id of ["armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet"]) {
      for (const a of AFFIXES) expect(traitAllows(a, id)).toBe(true);
    }
  });
  it("caster bases still roll skills and fcr, plus +mana and spell damage; never str or dex (v1.54)", () => {
    const seen = new Set<string>();
    const r = rng(3);
    for (let n = 0; n < 400; n++) { const it = makeItem("battle_staff", 30); enchant(it, "rare", r, "wizard"); for (const m of it.mods ?? []) seen.add(m.s); }
    for (const s of ["fcr", "skill", "clsk", "tabsk", "mana", "sdmg"]) expect(seen.has(s), s).toBe(true);
    for (const s of ["str", "dex"]) expect(seen.has(s), s).toBe(false);
  });
});

const classOk = (m: Mod, cls: HeroClass) =>
  m.s === "clsk" ? m.sk === cls : m.s === "tabsk" ? CLASS_TABS[cls].includes(m.sk as never) : m.s === "skill" ? SKILL_BY_ID[m.sk!]?.cls === cls : true;

describe("v1.37 crafting only rolls the crafter's own class skills", () => {
  for (const cls of HERO_CLASSES) {
    it(`${cls}: every crafted +skill is ${cls}'s, on every base`, () => {
      const r = rng(11 + cls.length);
      let skillRolls = 0;
      for (const b of AFFIX_BASES) {
        for (let n = 0; n < 120; n++) {
          const it = makeItem(b.id, 5 + Math.floor(r() * 40));
          for (let k = 0; k < 4; k++) {
            const res = craftAffix(it, r, cls);
            if (!res.ok) break;
            for (const m of res.added) {
              if (b.role === "caster") expect(ATTACK_STATS.has(m.s)).toBe(false);
              if (b.role === "attack") expect(CASTER_STATS.has(m.s)).toBe(false);
              if (m.s === "skill" || m.s === "clsk" || m.s === "tabsk") { skillRolls++; expect(classOk(m, cls), `${cls} crafted ${m.s}:${m.sk} on ${b.id}`).toBe(true); }
            }
          }
        }
      }
      expect(skillRolls).toBeGreaterThan(50);
    });
  }
  it("a class with no tree on the item (barbarian + wand) crafts no +skill at all, and still gets other affixes", () => {
    const r = rng(5);
    let any = 0;
    for (let n = 0; n < 200; n++) {
      const it = makeItem("wand", 40);
      for (let k = 0; k < 4; k++) { const res = craftAffix(it, r, "barbarian"); if (!res.ok) break; any++; for (const m of res.added) expect(["skill", "clsk", "tabsk"]).not.toContain(m.s); }
    }
    expect(any).toBeGreaterThan(200);
  });
  it("drops keep the old own-class share (helms still mix other classes)", () => {
    const r = rng(9);
    let own = 0, other = 0;
    for (let n = 0; n < 3000; n++) {
      const it = makeItem("helm", 40);
      enchant(it, "rare", r, "barbarian");
      for (const m of it.mods ?? []) if (m.s === "clsk") (m.sk === "barbarian" ? own++ : other++);
    }
    expect(other).toBeGreaterThan(0);
    expect(own).toBeGreaterThan(other);
  });
  it("existing saved items are not touched (craft only adds)", () => {
    const it = makeItem("wand", 30);
    it.q = "magic"; it.mods = [{ s: "edmg", v: 40 }]; it.aff = ["edmg"]; it.name = "Old Wand";
    craftAffix(it, rng(1), "wizard");
    expect(it.mods![0]).toEqual({ s: "edmg", v: 40 });
    expect(statsOf(AFFIXES[0]).size).toBeGreaterThan(0);
  });
});

describe("v1.37 pool sizes (report)", () => {
  it("prints distinct affixes that can roll per base and item level", () => {
    const rows: string[] = [];
    for (const b of AFFIX_BASES) {
      const cols = [1, 5, 10, 20, 30].map((lv) => {
        const set = new Set<string>();
        const r = rng(2);
        for (let n = 0; n < 400; n++) { const it = makeItem(b.id, lv); enchant(it, "rare", r, "wizard"); for (const k of it.aff ?? []) set.add(k); }
        return set.size;
      });
      rows.push(`${b.id.padEnd(15)} ${cols.join(" ")}`);
    }
    console.log("POOLS (ilvl 1,5,10,20,30)\n" + rows.join("\n"));
    expect(rows.length).toBeGreaterThan(5);
  });
});

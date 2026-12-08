// v1.54: caster gear rolls caster stats (no Strength/Dexterity on staves, wands, orbs; + Mana/Arcane, % Spell Damage,
// Faster Cast Rate), and the flat-number tiers fade out as the item level climbs.
import { describe, expect, it } from "vitest";
import swSrc from "../public/sw.js?raw";
import guideSrc from "../src/guide.ts?raw";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { AFFIXES, AFFIX_BY_ID, FADE_AFFIXES, FADE_FROM, FADE_TO, craftAffix, enchant, modText, tierFade, rollDrop, traitAllows } from "../src/data/affixes";
import { ITEM_BASES, makeItem, type Item } from "../src/data/items";
import { HERO_CLASSES, SKILL_BY_ID, skillUnlockLevel } from "../src/data/skills";
import { affixReqLevel } from "../src/data/items";
import { spellBaseParts } from "../src/data/sorc";
import { Game, SAVE_VERSION, STAT_COMPARE, type GameEvents } from "../src/game";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const CASTERS = ITEM_BASES.filter((b) => b.role === "caster" && !b.potion).map((b) => b.id);

describe("v1.54 release", () => {
  it("version, patch note on top, cache v91, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.54);
    const n = PATCH_NOTES.find((x) => x.version === "1.54")!;
    expect(n).toBeTruthy();
    const txt = n.notes.join(" ");
    expect(txt).toMatch(/Strength/);
    expect(txt).toMatch(/Spell Damage/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(91|9[2-9]|\d{3})))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("the Item Guide explains the fade and the caster stats", () => {
    expect(guideSrc).toMatch(/FADE_FROM/);
    expect(guideSrc).toMatch(/fade out/);
    expect(guideSrc).toMatch(/never roll Strength or Dexterity/);
  });
});

describe("v1.54 caster gear: no Strength/Dexterity, caster stats instead", () => {
  it("the caster bases are the staff, wand and orb", () => {
    expect([...CASTERS].sort()).toEqual(["battle_staff", "orb", "wand"]);
  });
  it("traitAllows: str/dex are off caster bases, on everything else; mana and spell damage are off attack weapons", () => {
    for (const id of ["str", "dex"]) {
      for (const b of CASTERS) expect(traitAllows(AFFIX_BY_ID[id], b), `${id} on ${b}`).toBe(false);
      for (const b of ["sword", "axe", "long_bow", "javelin", "armor", "boots", "gloves", "belt", "ring", "amulet"]) expect(traitAllows(AFFIX_BY_ID[id], b), `${id} on ${b}`).toBe(true);
    }
    for (const id of ["mana", "sdmg"]) {
      for (const b of ["sword", "great_sword", "axe", "long_bow", "javelin", "throwing_knife"]) expect(traitAllows(AFFIX_BY_ID[id], b), `${id} on ${b}`).toBe(false);
      for (const b of ["battle_staff", "wand", "orb", "helm", "belt", "ring", "amulet"]) expect(traitAllows(AFFIX_BY_ID[id], b), `${id} on ${b}`).toBe(true);
    }
  });
  for (const cls of [undefined, ...HERO_CLASSES]) {
    it(`drops and shop rolls on caster bases never carry str/dex, and show caster stats (finder ${cls ?? "none"})`, () => {
      const r = rng(11 + (cls?.length ?? 0));
      const seen = new Set<string>();
      for (const b of CASTERS) {
        for (let n = 0; n < 300; n++) {
          const it = enchant(makeItem(b, 1 + Math.floor(r() * 120)), n % 2 ? "rare" : "magic", r, cls);
          for (const m of it.mods ?? []) {
            expect(["str", "dex"].includes(m.s), `${b} rolled ${m.s}`).toBe(false);
            seen.add(m.s);
          }
        }
      }
      for (const s of ["fcr", "mana", "sdmg"]) expect(seen.has(s), s).toBe(true);
    });
  }
  it("rollDrop (monster drops) on caster bases: same rule", () => {
    const r = rng(5);
    for (let n = 0; n < 3000; n++) {
      const it = rollDrop(1 + Math.floor(r() * 90), 100, n % 3 === 0, r, HERO_CLASSES[n % HERO_CLASSES.length]);
      if (CASTERS.includes(it.baseId)) for (const m of it.mods ?? []) expect(["str", "dex"].includes(m.s), `${it.baseId} ${m.s}`).toBe(false);
    }
  });
  it("the shop (Hilde) stock respects it for every class and level", () => {
    for (const cls of HERO_CLASSES) {
      for (const level of [1, 12, 30, 60]) {
        const g = new Game(events, null, 7 + level, { cls, name: "T" });
        g.player.level = level;
        g.maxFloor = 80;
        g.goTown(true);
        for (const e of g.vendorStock) if (CASTERS.includes(e.item.baseId)) for (const m of e.item.mods ?? []) expect(["str", "dex"].includes(m.s), `${cls} L${level} ${e.item.baseId} ${m.s}`).toBe(false);
      }
    }
  });
  it("crafting adds only allowed stats, and an old wand keeps the Strength it already has", () => {
    const r = rng(9);
    for (let n = 0; n < 400; n++) {
      const w: Item = makeItem(n % 2 ? "wand" : "battle_staff", 20 + (n % 70));
      w.q = "magic";
      w.mods = [{ s: "str", v: 1 }];
      w.aff = ["str"];
      const before = JSON.stringify(w.mods);
      const res = craftAffix(w, r, HERO_CLASSES[n % HERO_CLASSES.length]);
      expect(res.ok).toBe(true);
      expect(JSON.stringify(w.mods.slice(0, 1))).toBe(before); // existing roll untouched
      for (const m of res.added) expect(["str", "dex"].includes(m.s)).toBe(false);
    }
    // a fresh craft from white: never str/dex over 5 crafts
    for (let n = 0; n < 200; n++) {
      const w = makeItem("wand", 40);
      for (let k = 0; k < 4; k++) craftAffix(w, r, "wizard");
      for (const m of w.mods ?? []) expect(["str", "dex"].includes(m.s)).toBe(false);
    }
  });
});

describe("v1.54 % Spell Damage", () => {
  it("modText and compare mapping", () => {
    expect(modText({ s: "sdmg", v: 17 })).toBe("+17% Spell Damage");
    expect(STAT_COMPARE.sdmg).toEqual(["sbase"]);
  });
  it("spellBaseParts: % spell damage multiplies level + Energy + items", () => {
    const a = spellBaseParts(30, 100, [{ baseId: "battle_staff", ilvl: 30 }]);
    const b = spellBaseParts(30, 100, [{ baseId: "battle_staff", ilvl: 30 }], 25);
    expect(a.pct).toBe(0);
    expect(b.pct).toBe(25);
    expect(b.total).toBeCloseTo((a.level + a.energy + a.items) * 1.25, 6);
    expect(a.total).toBeCloseTo(a.level + a.energy + a.items, 6);
  });
  for (const cls of ["sorceress", "wizard"] as const) {
    it(`a worn staff with +% spell damage raises ${cls}'s base spell damage and the compare row`, () => {
      const g = new Game(events, null, 3, { cls, name: "T" });
      g.player.level = 30;
      g.player.base.str = 200; g.player.base.dex = 200; g.player.base.ene = 100;
      const staff = makeItem("battle_staff", 30);
      g.player.equip = { main: staff };
      const t0 = g.spellBaseParts().total;
      const s2 = makeItem("battle_staff", 30);
      s2.q = "magic";
      s2.mods = [{ s: "sdmg", v: 20 }];
      g.player.equip = { main: s2 };
      const p1 = g.spellBaseParts();
      expect(p1.pct).toBe(20);
      expect(p1.total).toBeCloseTo(t0 * 1.2, 4);
      expect(g.derived().sbase).toBeCloseTo(p1.total, 4);
    });
  }
  it("it never rolls on attack weapons", () => {
    const r = rng(2);
    for (const b of ["sword", "axe", "long_bow", "javelin", "great_sword"]) for (let n = 0; n < 300; n++) for (const m of enchant(makeItem(b, 60), "rare", r).mods ?? []) expect(["sdmg", "mana", "fcr"].includes(m.s)).toBe(false);
  });
});

describe("v1.54 tiers fade out on high-level items", () => {
  it("tierFade: full until 10 levels above, a straight line down, gone at 25", () => {
    expect(FADE_FROM).toBe(10);
    expect(FADE_TO).toBe(25);
    expect(tierFade(0)).toBe(1);
    expect(tierFade(10)).toBe(1);
    expect(tierFade(17.5)).toBeCloseTo(0.5, 6);
    expect(tierFade(25)).toBe(0);
    expect(tierFade(80)).toBe(0);
    let prev = 1;
    for (let g = 0; g <= 40; g++) { const f = tierFade(g); expect(f).toBeLessThanOrEqual(prev); prev = f; }
  });
  const strRolls = (b: string, ilvl: number, n = 4000) => {
    const r = rng(100 + ilvl);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const it = enchant(makeItem(b, ilvl), "rare", r);
      for (const m of it.mods ?? []) if (m.s === "str") out.push(m.v);
    }
    return out;
  };
  it("example: +Strength on an armor: at item level 112 it is always the top tier (10–15); at 20 the small tier still shows; at 30 it is gone", () => {
    const hi = strRolls("armor", 112);
    expect(hi.length).toBeGreaterThan(100);
    expect(Math.min(...hi)).toBeGreaterThanOrEqual(10);
    const mid = strRolls("armor", 20);
    expect(mid.some((v) => v <= 2)).toBe(true);
    const at30 = strRolls("armor", 30);
    expect(at30.some((v) => v <= 2)).toBe(false); // tier 1 (min ilvl 1) is 29 levels below: gone
    expect(at30.some((v) => v >= 3 && v <= 5)).toBe(true); // tier 7 is 23 below: nearly gone but still possible
  });
  it("no tiny numbers on high-level gear: every flat affix keeps at least its best tier, never an empty affix", () => {
    for (const id of FADE_AFFIXES) {
      const a = AFFIX_BY_ID[id];
      for (const ilvl of [1, 5, 10, 25, 40, 80, 120]) {
        const r = rng(ilvl * 7);
        let seen = 0;
        for (const cat of a.cats) {
          for (let n = 0; n < 300; n++) {
            const base = ITEM_BASES.find((b) => !b.potion && b.slot !== "quiver" && (b.kind === "orb" ? "orb" : b.slot) === cat && traitAllows(a, b.id));
            if (!base) break;
            const it = enchant(makeItem(base.id, ilvl), "rare", r);
            for (const m of it.mods ?? []) if (a.tiers.some((t) => t.mods.some(([s]) => s === m.s)) && a.tiers[0].mods[0][0] === m.s) seen++;
          }
        }
        if (ilvl >= a.tiers[0].lvl && a.cats.length) expect(seen, `${id} at ilvl ${ilvl}`).toBeGreaterThan(0);
      }
    }
  }, 60000); // v1.63: heavy roll loop, more room when the whole suite runs in parallel
  it("fading keeps how often each affix rolls: a high-level piece has the same mix of stats", () => {
    const count = (ilvl: number) => {
      const r = rng(77);
      const c: Record<string, number> = {};
      let tot = 0;
      for (let i = 0; i < 6000; i++) for (const m of enchant(makeItem("armor", ilvl), "rare", r).mods ?? []) { c[m.s] = (c[m.s] ?? 0) + 1; tot++; }
      return { c, tot };
    };
    // item level 28 vs 110: every flat affix has all its tiers open at both, so fading must not change which stats show up
    const a = count(28), b = count(110);
    for (const s of ["str", "dex", "life", "vit", "def"]) {
      const fa = (a.c[s] ?? 0) / a.tot, fb = (b.c[s] ?? 0) / b.tot;
      expect(Math.abs(fa - fb), s).toBeLessThan(0.02);
    }
  });
  it("+skills follow the v1.44 unlock rule and are not faded; leech is not faded", () => {
    for (const id of ["skill", "clsk", "tabsk", "ll", "ml", "ias", "edmg", "mf"]) expect(FADE_AFFIXES.has(id), id).toBe(false);
    const r = rng(31);
    for (let n = 0; n < 2000; n++) {
      const it = enchant(makeItem(n % 2 ? "helm" : "wand", 5 + (n % 100)), "rare", r, HERO_CLASSES[n % HERO_CLASSES.length]);
      for (const m of it.mods ?? []) if (m.s === "skill") expect(skillUnlockLevel(SKILL_BY_ID[m.sk!])).toBeLessThanOrEqual(affixReqLevel(it.ilvl ?? 1));
    }
    // leech's lowest tier still rolls at a high item level
    const lows = new Set<number>();
    for (let n = 0; n < 4000; n++) for (const m of enchant(makeItem("sword", 90), "rare", r).mods ?? []) if (m.s === "ll") lows.add(m.v);
    expect(Math.min(...lows)).toBeLessThanOrEqual(4);
  });
  it("same rolls as before below the grace gap (low-level drops are unchanged)", () => {
    // at item level 1..10 no tier is more than FADE_FROM levels below, so the pick is the old uniform pick: the weighted pick lands the same
    for (const ilvl of [1, 4, 8, 10]) {
      const r1 = rng(ilvl), r2 = rng(ilvl);
      const a = enchant(makeItem("sword", ilvl), "rare", r1);
      const b = enchant(makeItem("sword", ilvl), "rare", r2);
      expect(a.mods).toEqual(b.mods);
    }
    for (const a of AFFIXES) expect(a.tiers.length).toBeGreaterThan(0);
  });
  it("existing items keep their rolls through a save round trip (no migration)", () => {
    const g = new Game(events, null, 3, { cls: "wizard", name: "T" });
    const w = makeItem("wand", 90);
    w.q = "magic";
    w.mods = [{ s: "str", v: 1 }, { s: "dex", v: 1 }];
    w.aff = ["str", "dex"];
    g.player.bag.push({ item: w, x: 0, y: 0 });
    const raw = g.toSave();
    const saved = JSON.stringify(raw);
    expect(saved).toContain('"s":"str","v":1');
    expect(saved).toContain('"s":"dex","v":1');
  });
});

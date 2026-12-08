// v1.21: helms roll +skills like amulets: mostly the finder's class (AMULET_OWN_CLASS), else any class; other slots untouched.
import { describe, expect, it } from "vitest";
import { ITEM_BASES, BASE_BY_ID, CLASS_USE, makeItem, type Item } from "../src/data/items";
import { AMULET_OWN_CLASS, classesFor, enchant, itemClassFor, modFitsBase, rollDrop, skillPoolFor } from "../src/data/affixes";
import { CLASS_TABS, rollClasses, SKILL_BY_ID, TREE_FIT, type HeroClass } from "../src/data/skills";
// v1.39: the classes whose +skills roll on anyone's loot (the Berserker's only roll on loot a Berserker finds)
const HERO_CLASSES = rollClasses();
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import swSrc from "../public/sw.js?raw";
import { useClassicAffixPool } from "./classicAffixes";
useClassicAffixPool(); // v1.63: these pin the Classic +skill rules (dormant in Season 2)

let seed = 2121;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const N = 6000;
const HELMS = ITEM_BASES.filter((b) => b.slot === "helm").map((b) => b.id);

describe("v1.21 release", () => {
  it("version, patch note on top, cache v59+, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[1-9]|[3-9]\d)/);
    expect(PATCH_NOTES.find((n) => n.version === "1.21")!.title).toMatch(/helms/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(59|[6-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("the helm description no longer implies Barbarian", () => {
    expect(CLASS_USE.helm).not.toMatch(/barbarian/i);
    expect(CLASS_USE.helm).toMatch(/your own class/i);
  });
});

describe("helms fit every tree, like amulets", () => {
  it("TREE_FIT: every class tree lists helm; classesFor(helm) is all three classes", () => {
    for (const c of HERO_CLASSES) for (const t of CLASS_TABS[c]) if (t !== "basic") expect(TREE_FIT[t].slots, t).toContain("helm");
    for (const h of HELMS) expect([...classesFor(h)].sort(), h).toEqual([...HERO_CLASSES].sort());
  });
  it("other items are unchanged: weapons keep their one class, other slots have no skill rolls", () => {
    for (const id of ["sword", "axe", "mace", "great_sword", "quarterstaff", "throwing_knife", "throwing_axe"]) expect(classesFor(id), id).toEqual(["barbarian"]);
    for (const id of ["short_bow", "long_bow", "javelin", "spear"]) expect(classesFor(id), id).toEqual(["amazon"]);
    for (const id of ["battle_staff", "wand", "orb"]) expect(classesFor(id), id).toEqual(["sorceress", "wizard"]);
    expect(classesFor("amulet").length).toBe(HERO_CLASSES.length);
    for (const b of ITEM_BASES.filter((x) => x.kind !== "orb" && ["armor", "gloves", "boots", "belt", "shield", "quiver"].includes(x.slot))) expect(classesFor(b.id), b.id).toEqual([]);
  });
});

describe("the finder's class decides, like amulets", () => {
  const dist = (_cls: HeroClass, fn: () => HeroClass[]) => {
    const n: Record<string, number> = Object.fromEntries(HERO_CLASSES.map((c) => [c, 0]));
    let t = 0;
    for (let i = 0; i < N; i++) for (const c of fn()) { n[c]++; t++; }
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / t])) as Record<HeroClass, number>;
  };
  for (const cls of HERO_CLASSES) {
    it(`${cls}: single +skill, +Class and +Tree on helms are mostly ${cls}, all classes possible`, () => {
      // expected own share: 0.7 + 0.3 / 3 = 0.8; each other class 0.1
      const own = AMULET_OWN_CLASS + (1 - AMULET_OWN_CLASS) / HERO_CLASSES.length;
      const single = dist(cls, () => [SKILL_BY_ID[skillPoolFor("helm", rnd, cls)[0]].cls as HeroClass]);
      // pick a random skill from the pool, as rollAffixes does (class shares follow tree size, so they are not even)
      const picked = dist(cls, () => { const p = skillPoolFor("helm", rnd, cls); return [SKILL_BY_ID[p[Math.floor(rnd() * p.length)]].cls as HeroClass]; });
      const cl = dist(cls, () => [itemClassFor("helm", rnd, cls)]);
      expect(cl[cls], JSON.stringify(cl)).toBeGreaterThan(own - 0.04);
      expect(cl[cls]).toBeLessThan(own + 0.04);
      for (const o of HERO_CLASSES) if (o !== cls) expect(cl[o], JSON.stringify(cl)).toBeGreaterThan(0.04);
      expect(picked[cls], JSON.stringify(picked)).toBeGreaterThan(0.5);
      expect(single[cls]).toBeGreaterThan(0.5); // the first pool entry is always the same class's skill for that pool
    });
  }
  it("no finder class known: any class, evenly-ish", () => {
    const d = dist("barbarian", () => [itemClassFor("helm", rnd)]);
    for (const c of HERO_CLASSES) expect(d[c]).toBeGreaterThan(0.15);
  });
  it("real drops: helms from Amazon and Sorceress finders carry their own class's skills most of the time, and all three classes show up", () => {
    for (const cls of ["amazon", "sorceress"] as HeroClass[]) {
      const n: Record<string, number> = Object.fromEntries(HERO_CLASSES.map((c) => [c, 0]));
      let helms = 0;
      for (let i = 0; i < 60000 && helms < 1500; i++) {
        const it = rollDrop(60, 300, i % 2 === 0, rnd, cls);
        if (BASE_BY_ID[it.baseId].slot !== "helm") continue;
        for (const m of it.mods ?? []) {
          let c: string | undefined;
          if (m.s === "skill") c = m.sk ? SKILL_BY_ID[m.sk]?.cls : undefined;
          else if (m.s === "clsk") c = m.sk;
          else if (m.s === "tabsk") c = HERO_CLASSES.find((h) => CLASS_TABS[h].includes(m.sk as never));
          if (c && c in n) { n[c]++; helms++; }
        }
      }
      const t = n.barbarian + n.amazon + n.sorceress;
      expect(t, cls).toBeGreaterThan(300);
      expect(n[cls] / t, `${cls} ${JSON.stringify(n)}`).toBeGreaterThan(0.7);
      for (const c of HERO_CLASSES) expect(n[c], `${cls} ${c}`).toBeGreaterThan(0);
    }
  });
});

describe("save-safe", () => {
  it("an existing helm with Barbarian skills still fits its base (nothing is stripped or rerolled)", () => {
    const it: Item = { ...makeItem("helm", 40), mods: [{ s: "skill", sk: "bash", v: 2 } as never, { s: "clsk", sk: "barbarian", v: 1 } as never, { s: "tabsk", sk: "combat", v: 2 } as never] };
    for (const m of it.mods!) expect(modFitsBase(m, "helm")).toBe(true);
  });
  it("helm skill mods of all three classes now fit helms; other bases still reject foreign skills", () => {
    expect(modFitsBase({ s: "tabsk", sk: "bow", v: 1 } as never, "helm")).toBe(true);
    expect(modFitsBase({ s: "tabsk", sk: "fire", v: 1 } as never, "helm")).toBe(true);
    expect(modFitsBase({ s: "tabsk", sk: "bow", v: 1 } as never, "sword")).toBe(false);
    expect(modFitsBase({ s: "tabsk", sk: "fire", v: 1 } as never, "javelin")).toBe(false);
  });
  it("enchanting a helm still works and respects the finder's class", () => {
    let own = 0, tot = 0;
    for (let i = 0; i < 3000; i++) {
      const it = enchant(makeItem("helm", 70), "rare", rnd, "amazon");
      for (const m of it.mods ?? []) if (m.s === "clsk") { tot++; if (m.sk === "amazon") own++; }
    }
    expect(tot).toBeGreaterThan(30);
    expect(own / tot).toBeGreaterThan(0.6);
  });
});

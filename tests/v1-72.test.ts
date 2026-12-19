// v1.72 Cube Enchant unlocked: any line can roll any affix that fits the item (any category); the chosen row still locks.
import { beforeEach, describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";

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
const A = await import("../src/data/affixes");
const C = await import("../src/data/cube");
type Item = import("../src/data/items").Item;
type CubeCat = import("../src/data/affixes").CubeCat;

const events = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const rare = (baseId: string, ilvl: number, seed = 1): Item => {
  const r = rng(seed);
  for (let i = 0; i < 200; i++) { const it = A.enchant(makeItem(baseId, ilvl), "rare", r); if ((it.aff ?? []).length >= 3) return it; }
  throw new Error("no rare");
};
beforeEach(() => { mem.clear(); save.setSlot(1); });

/** categories an Enchant of line id on a fresh copy of it rolls over many seeds */
function rolledCats(it: Item, id: string, n = 400) {
  const cats = new Set<CubeCat>();
  const ids = new Set<string>();
  for (let k = 1; k <= n; k++) {
    const cp = clone(it);
    const res = C.doEnchant(cp, id, rng(k * 7919));
    if (!res) continue;
    expect(res.id).not.toBe(id);
    ids.add(res.id);
    cats.add(A.AFFIX_BY_ID[res.id].cube!);
    C.resolveEnchant(cp, true);
    const stats = (cp.mods ?? []).map((m) => m.s);
    expect(new Set(stats).size).toBe(stats.length); // never a duplicate stat
  }
  return { cats, ids };
}

describe("v1.72 release", () => {
  it("v1.72 patch note stays in history and save version unchanged (8)", () => {
    const p72 = PATCH_NOTES.find((p) => p.version === "1.72");
    expect(p72).toBeTruthy();
    expect(p72!.date).toBe("2026-12-18");
    const t = p72!.notes.join(" ");
    expect(t).toMatch(/any affix that fits the item/);
    expect(t).toMatch(/locks/);
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.72);
    expect(swSrc).toMatch(/ember-crypt-shell-v1\d\d/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("Enchant is not category-locked", () => {
  for (const base of ["amulet", "ring", "armor", "axe", "boots"]) {
    it(base + ": Enchant rolls Offensive, Defensive and Utility lines", () => {
      const it = rare(base, 70, 5);
      const lines = C.cubeLines(it).filter((l) => l.kind === "plain" && !C.enchantLineBlock(it, l));
      expect(lines.length).toBeGreaterThan(0);
      for (const ln of lines) {
        const { cats } = rolledCats(it, ln.id!);
        expect([...cats].sort(), base + " line " + ln.id + " (" + ln.cat + ")").toEqual(["def", "off", "utl"]);
      }
    });
  }
  it("leech on a weapon (the only plain Defensive weapon line) can now be enchanted into other categories", () => {
    const it = makeItem("axe", 40);
    it.q = "magic"; it.mods = [{ s: "ll", v: 5 }]; it.aff = ["ll"];
    const ln = C.cubeLines(it)[0];
    expect(C.enchantLineBlock(it, ln)).toBeNull();
    const { cats } = rolledCats(it, "ll");
    expect(cats.has("off")).toBe(true);
    expect(cats.has("utl")).toBe(true);
  });
  it("still respects item compatibility: caster bases never roll damage / ED / attack speed / attack rating; attack bases never roll faster cast", () => {
    const bad = { caster: new Set(["edmg", "edmg_ar", "mindmg", "maxdmg", "ias", "ar"]), attack: new Set(["fcr"]) };
    for (const [base, kind] of [["battle_staff", "caster"], ["wand", "caster"], ["axe", "attack"], ["great_sword", "attack"]] as const) {
      const it = rare(base, 70, 3);
      const ln = C.cubeLines(it).find((l) => l.kind === "plain" && !C.enchantLineBlock(it, l));
      if (!ln) continue;
      const { ids } = rolledCats(it, ln.id!);
      expect(ids.size).toBeGreaterThan(2);
      for (const id of ids) expect(bad[kind].has(id), base + " rolled " + id).toBe(false);
    }
  });
  it("tempered lines still can't be enchanted", () => {
    const it = rare("ring", 50, 2);
    C.doTemper(it, "utl", rng(1));
    const t = C.cubeLines(it).find((l) => l.kind === "tempered")!;
    expect(C.enchantLineBlock(it, t)).toMatch(/Tempered/);
    expect(C.doEnchant(it, t.id!, rng(2))).toBeNull();
  });
});

describe("the row lock stays", () => {
  it("the first enchant locks that line; other lines can't be enchanted later; keep or revert both spend the enchant", () => {
    const it = rare("amulet", 70, 5);
    const lines = C.cubeLines(it).filter((l) => l.kind === "plain" && !C.enchantLineBlock(it, l));
    const ln = lines[0];
    const before = clone(it.mods);
    expect(C.doEnchant(it, ln.id!, rng(8))).toBeTruthy();
    expect(it.cube!.lock).toBe(ln.id);
    expect(C.enchantBlock(it)).toMatch(/Keep or revert/);
    C.resolveEnchant(it, false);
    expect(it.mods).toEqual(before);
    expect(C.enchantsUsed(it)).toBe(1);
    for (const o of C.cubeLines(it).filter((l) => l.kind === "plain" && l.id !== ln.id)) {
      expect(C.enchantLineBlock(it, o)).toMatch(/Only the enchanted line/);
      expect(C.doEnchant(it, o.id!, rng(4))).toBeNull();
    }
    const r2 = C.doEnchant(it, ln.id!, rng(9))!;
    expect(r2).toBeTruthy();
    C.resolveEnchant(it, true);
    const lock = it.cube!.lock!;
    expect(lock).toBe(r2.id);
    for (const o of C.cubeLines(it).filter((l) => l.kind === "plain" && l.id !== lock)) expect(C.enchantLineBlock(it, o)).toMatch(/Only the enchanted line/);
    const r3 = C.doEnchant(it, lock, rng(11))!;
    C.resolveEnchant(it, true);
    expect(C.enchantsUsed(it)).toBe(3);
    expect(C.enchantBlock(it)).toMatch(/all 3/);
    expect(C.doEnchant(it, it.cube!.lock!, rng(12))).toBeNull();
    void r3;
  });
  it("costs unchanged: 6 / 9 / 12 Cinder", () => {
    const it = rare("ring", 40, 2);
    expect([0, 1, 2].map((n) => C.enchantCost(it, n).c)).toEqual([6, 9, 12]);
  });
});

describe("v1.71 save compatibility", () => {
  it("an item enchanted under v1.71 (locked row, pending result) loads, keeps its lock, and keeps or reverts the pending roll", () => {
    const g = new Game(events, null, 3, { cls: "berserker" });
    const am = rare("amulet", 60, 4);
    g.player.equip.amulet = am;
    g.mats = { c: 200, s: 50, p: 9 };
    g.player.gold = 1e6;
    (g as unknown as { inTown: boolean }).inTown = true;
    const ln = C.cubeLines(am).find((l) => l.kind === "plain" && !C.enchantLineBlock(am, l, "berserker"))!;
    expect(g.cubeEnchant({ slot: "amulet" }, ln.id!, rng(3)).err).toBeUndefined();
    expect(g.cubeResolve({ slot: "amulet" }, true)).toBeNull();
    // start a second enchant and "save" with the result still pending
    const lock = am.cube!.lock!;
    expect(g.cubeEnchant({ slot: "amulet" }, lock, rng(5)).err).toBeUndefined();
    const saved = clone(g.toSave());
    const g2 = new Game(events, migrateSave(saved)!);
    const it2 = g2.player.equip.amulet!;
    expect(it2.cube).toEqual(am.cube);
    expect(it2.cube!.pend).toBeTruthy();
    expect(C.enchantsUsed(it2)).toBe(2);
    for (const o of C.cubeLines(it2).filter((l) => l.kind === "plain" && l.id !== it2.cube!.lock)) expect(C.enchantLineBlock(it2, o)).toMatch(/Keep or revert|Only the enchanted line/);
    expect(g2.cubeResolve({ slot: "amulet" }, false)).toBeNull();
    expect(it2.cube!.pend).toBeUndefined();
    expect(it2.cube!.lock).toBe(lock);
    // a third enchant works on the locked row and may cross categories
    expect(g2.cubeEnchant({ slot: "amulet" }, lock, rng(6)).err).toBeUndefined();
    expect(g2.cubeResolve({ slot: "amulet" }, true)).toBeNull();
    expect(C.enchantsUsed(it2)).toBe(3);
    const g3 = new Game(events, migrateSave(clone(g2.toSave()))!);
    expect(g3.player.equip.amulet!.cube).toEqual(it2.cube);
    expect(g3.player.equip.amulet!.mods).toEqual(it2.mods);
  });
});

// v1.71 the Horadric Cube: Temper / Enchant / Masterwork, affix categories, materials and motes, account-wide store.
import { beforeEach, describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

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
const { makeItem, ITEM_BASES } = await import("../src/data/items");
const A = await import("../src/data/affixes");
const C = await import("../src/data/cube");
const { generateTown, CUBE_AT, isFloor } = await import("../src/map");
type Item = import("../src/data/items").Item;
type Monster = import("../src/game").Monster;
type CubeCat = import("../src/data/affixes").CubeCat;

const events = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const kill = (g: InstanceType<typeof Game>, m: Monster) => (g as unknown as { kill(m: Monster): void }).kill(m);
const rare = (baseId: string, ilvl: number, seed = 1): Item => {
  const r = rng(seed);
  for (let i = 0; i < 200; i++) { const it = A.enchant(makeItem(baseId, ilvl), "rare", r); if ((it.aff ?? []).length >= 3) return it; }
  throw new Error("no rare");
};
beforeEach(() => { mem.clear(); save.setSlot(1); });

describe("v1.71 release", () => {
  it("version 1.71, dated plain patch note, cache v108, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.71);
    expect(PATCH_NOTES.some((x) => x.version === "1.71")).toBe(true); // v1.72 is on top now
    const n = PATCH_NOTES.find((x) => x.version === "1.71")!;
    expect(n.date).toBe("2026-12-14");
    const t = n.notes.join(" ");
    for (const w of [/Horadric Cube/, /Temper/, /Enchant/, /Masterwork/, /Cinder Shards/, /Soulglass/, /Pyre Cores/, /saves are safe/i]) expect(t).toMatch(w);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(108);
    expect(SAVE_VERSION).toBe(8);
  });
  it("standing rule: no hard % of life cap on enemy hits was added", () => {
    expect(gameSrc).not.toMatch(/maxHitPct|hitCapPct|lifeCapPct/);
  });
});

describe("affix categories", () => {
  it("every affix that still rolls has exactly one category; retired ones have none", () => {
    for (const a of A.AFFIXES) {
      if (a.retired) expect(a.cube).toBeUndefined();
      else expect(["off", "def", "utl"]).toContain(a.cube);
    }
    expect(A.AFFIX_BY_ID.edmg.cube).toBe("off");
    expect(A.AFFIX_BY_ID.ll.cube).toBe("def");
    expect(A.AFFIX_BY_ID.mf.cube).toBe("utl");
    expect(A.AFFIX_BY_ID.tiersk.cube).toBe("off");
  });
  it("every slot can temper every category at item level 30 (tempering-only lines fill the gaps)", () => {
    const bases = ["axe", "great_sword", "battle_staff", "wand", "orb", "armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet"].filter((b) => ITEM_BASES.some((x) => x.id === b));
    expect(bases.length).toBeGreaterThanOrEqual(12);
    for (const b of bases) {
      const it = makeItem(b, 30);
      const ch = C.temperChoices(it);
      for (const c of ["off", "def", "utl"] as CubeCat[]) expect(ch[c].length, b + " " + c).toBeGreaterThan(0);
    }
    // the gaps the concept found: armor had no Offensive line, weapons only leech as Defensive
    expect(C.temperChoices(makeItem("armor", 30)).off.every((id) => C.isTemperOnly(id))).toBe(true);
    expect(C.temperChoices(makeItem("axe", 30)).def.length).toBeGreaterThan(1);
  });
  it("tempering-only lines never roll on drops, at Hilde's or from Brann", () => {
    const r = rng(9);
    for (let i = 0; i < 4000; i++) {
      const it = A.rollDrop(1 + (i % 110), 200, i % 7 === 0, r, i % 2 ? "wizard" : "berserker");
      for (const id of it.aff ?? []) expect(C.isTemperOnly(id)).toBe(false);
    }
    for (let i = 0; i < 300; i++) {
      const it = makeItem(["armor", "boots", "belt", "shield", "axe"][i % 5], 60);
      for (let k = 0; k < 4; k++) A.craftAffix(it, r, "berserker");
      for (const id of it.aff ?? []) expect(C.isTemperOnly(id)).toBe(false);
    }
  });
  it("a staff never tempers attack lines; a sword never tempers caster lines (same attack/caster split as drops)", () => {
    const st = C.temperChoices(makeItem("battle_staff", 60));
    expect(st.off).not.toContain("edmg");
    expect(st.utl).not.toContain("str");
    const sw = C.temperChoices(makeItem("great_sword", 60));
    expect(sw.off).not.toContain("fcr");
    expect(sw.off).not.toContain("sdmg");
  });
});

describe("Temper", () => {
  it("adds one line in the picked category, never a stat already on the item, outside the 4-affix cap", () => {
    const r = rng(3);
    for (let i = 0; i < 300; i++) {
      const it = rare(["amulet", "armor", "axe", "boots", "orb"][i % 5], 50 + (i % 40), i + 1);
      const cat = (["off", "def", "utl"] as CubeCat[])[i % 3];
      const before = A.affixCount(it);
      const stats = new Set((it.mods ?? []).map((m) => m.s));
      if (C.temperBlock(it, cat)) continue;
      const res = C.doTemper(it, cat, r)!;
      expect(res).toBeTruthy();
      expect(A.AFFIX_BY_ID[res.id].cube).toBe(cat);
      for (const m of res.mods) expect(stats.has(m.s)).toBe(false);
      expect(A.affixCount(it)).toBe(before);
      expect(C.tempersUsed(it)).toBe(1);
      expect(C.cubeLines(it).filter((l) => l.kind === "tempered").length).toBe(1);
    }
  });
  it("2 per item; the 2nd costs 10 Soulglass + 1 Pyre Core + double gold; Brann still adds up to 4 plain affixes", () => {
    const it = makeItem("amulet", 72);
    A.craftAffix(it, rng(1), "wizard");
    const c1 = C.temperCost(it, 0);
    const c2 = C.temperCost(it, 1);
    expect(c1).toEqual({ c: 0, s: 5, p: 0, gold: (50 + 20 * 72) });
    expect(c2).toEqual({ c: 0, s: 10, p: 1, gold: 2 * (50 + 20 * 72) });
    expect(C.doTemper(it, "def", rng(2))).toBeTruthy();
    expect(C.doTemper(it, "utl", rng(3))).toBeTruthy();
    expect(C.temperBlock(it, "off")).toMatch(/both of its tempers/);
    expect(C.doTemper(it, "off", rng(4))).toBeNull();
    for (let k = 0; k < 5; k++) A.craftAffix(it, rng(10 + k), "wizard");
    expect(A.affixCount(it)).toBe(4);
    expect(C.cubeLines(it).length).toBe(6);
  });
  it("fair randomness: each affix that can roll in the category gets an equal share", () => {
    const counts = new Map<string, number>();
    const r = rng(77);
    const N = 6000;
    for (let i = 0; i < N; i++) {
      const it = makeItem("amulet", 80);
      const res = C.doTemper(it, "utl", r)!;
      counts.set(res.id, (counts.get(res.id) ?? 0) + 1);
    }
    const ids = [...counts.keys()];
    expect(ids.length).toBe(C.temperChoices(makeItem("amulet", 80)).utl.length);
    for (const n of counts.values()) expect(Math.abs(n / N - 1 / ids.length)).toBeLessThan(0.025);
  });
});

describe("Enchant", () => {
  it("rerolls a plain line (v1.72: any affix that fits), keep or revert, and the first enchant locks that slot", () => {
    const it = rare("amulet", 70, 5);
    const lines = C.cubeLines(it).filter((l) => l.kind === "plain" && !C.enchantLineBlock(it, l));
    const ln = lines[0];
    const before = clone(it.mods);
    const res = C.doEnchant(it, ln.id!, rng(8))!;
    expect(res).toBeTruthy();
    expect(A.AFFIX_BY_ID[res.id].cube).toBeTruthy(); // v1.72: any category
    expect(res.id).not.toBe(ln.id);
    expect(it.mods).toEqual(before); // nothing changes until Keep
    expect(it.cube!.lock).toBe(ln.id);
    expect(C.enchantBlock(it)).toMatch(/Keep or revert/);
    C.resolveEnchant(it, false);
    expect(it.mods).toEqual(before);
    expect(C.enchantsUsed(it)).toBe(1);
    // another line is locked out now
    const other = C.cubeLines(it).find((l) => l.kind === "plain" && l.id !== ln.id)!;
    expect(C.enchantLineBlock(it, other)).toMatch(/Only the enchanted line/);
    const res2 = C.doEnchant(it, ln.id!, rng(9))!;
    C.resolveEnchant(it, true);
    expect(it.aff).toContain(res2.id);
    expect(it.aff).not.toContain(ln.id);
    expect(it.cube!.lock).toBe(res2.id);
    const stats = (it.mods ?? []).map((m) => m.s);
    expect(new Set(stats).size).toBe(stats.length);
    expect(A.affixCount(it)).toBe((it.aff ?? []).length);
  });
  it("3 per item at 6 / 9 / 12 Cinder and x0.5 / x0.75 / x1 of Brann's gold", () => {
    const it = rare("ring", 40, 2);
    const g = 50 + 20 * 40;
    expect([0, 1, 2].map((n) => C.enchantCost(it, n))).toEqual([
      { c: 6, s: 0, p: 0, gold: Math.round((g * 0.5) / 10) * 10 },
      { c: 9, s: 0, p: 0, gold: Math.round((g * 0.75) / 10) * 10 },
      { c: 12, s: 0, p: 0, gold: Math.round(g / 10) * 10 },
    ]);
    const id0 = C.cubeLines(it).find((l) => l.kind === "plain" && !C.enchantLineBlock(it, l))!.id!;
    let id = id0;
    for (let k = 0; k < 3; k++) { const r = C.doEnchant(it, id, rng(20 + k))!; C.resolveEnchant(it, true); id = r.id; }
    expect(C.enchantBlock(it)).toMatch(/all 3/);
  });
  it("tempered lines and lines with nothing else to roll can't be enchanted", () => {
    const it = makeItem("axe", 40);
    it.q = "magic"; it.mods = [{ s: "ll", v: 5 }]; it.aff = ["ll"];
    const ln = C.cubeLines(it)[0];
    // v1.72: Enchant crosses categories, so leech (the only plain Defensive weapon line) can now roll something else
    expect(C.enchantLineBlock(it, ln)).toBeNull();
    C.doTemper(it, "utl", rng(1));
    const t = C.cubeLines(it).find((l) => l.kind === "tempered")!;
    expect(C.enchantLineBlock(it, t)).toMatch(/Tempered/);
  });
});

describe("Masterwork", () => {
  it("+4% of each line's base per rank, at least +1; +skills untouched; 5 ranks; ranks 3-5 can miss and never lose a rank", () => {
    expect(C.MW_CHANCE).toEqual([1, 1, 0.9, 0.75, 0.6]);
    expect(C.MW_CORES).toEqual([1, 2, 3, 4, 6]);
    const it = makeItem("amulet", 80);
    it.q = "rare"; it.name = "Test"; it.aff = ["tiersk", "life", "ll", "gf"];
    it.mods = [{ s: "tiersk", v: 3, sk: "combat" }, { s: "life", v: 40 }, { s: "ll", v: 8 }, { s: "gf", v: 75 }];
    expect(C.doMasterwork(it, () => 0.99)).toBe(true); // ranks 1 and 2 never miss
    expect(C.doMasterwork(it, () => 0.99)).toBe(true);
    expect(C.mwRank(it)).toBe(2);
    expect(C.doMasterwork(it, () => 0.95)).toBe(false); // 90% at rank 3
    expect(C.mwRank(it)).toBe(2);
    for (let k = 0; k < 3; k++) expect(C.doMasterwork(it, () => 0)).toBe(true);
    expect(C.mwRank(it)).toBe(5);
    expect(C.mwBlock(it)).toMatch(/top rank/);
    const v = Object.fromEntries((it.mods ?? []).map((m) => [m.s, m.v]));
    expect(v.tiersk).toBe(3);
    expect(v.life).toBe(40 + 5 * 2);
    expect(v.ll).toBe(8 + 5 * 1);
    expect(v.gf).toBe(75 + 5 * 3);
    expect(C.mwCost(it, 0)).toMatchObject({ p: 1, c: 20 });
    expect(C.mwCost(it, 4)).toMatchObject({ p: 6, c: 100 });
  });
  it("lines added after Masterwork (Temper, Enchant, Brann) get its ranks too", () => {
    const it = makeItem("boots", 60);
    it.q = "magic"; it.mods = [{ s: "frw", v: 20 }]; it.aff = ["frw"];
    C.doMasterwork(it, () => 0);
    C.doMasterwork(it, () => 0);
    const res = C.doTemper(it, "def", rng(5))!;
    for (const m of res.mods) expect(m.v).toBe(C.mwValue(m.b!, 2));
  });
});

describe("materials", () => {
  it("drop rules as designed (no Magic Find)", () => {
    expect(C.cinderChance(10)).toBeCloseTo(0.06);
    expect(C.cinderAmount(86)).toBe(3);
    expect(C.soulChance(40)).toBeCloseTo(0.25);
    expect(C.soulBoss(66)).toBe(4);
    expect(C.pyreTowerChance(1)).toBeCloseTo(0.16);
    expect(C.pyreTowerChance(20)).toBeCloseTo(0.35);
    expect(C.pyreTowerChance(45)).toBeCloseTo(0.6);
    expect(C.pyreTowerChance(90)).toBeCloseTo(0.6);
    const boss = (o: Partial<import("../src/data/cube").KillInfo>) => C.matsForKill({ mlvl: 90, kind: "boss", tower: 0, act: 4, ...o }, () => 0.999);
    expect(boss({}).p).toBe(0); // Acts I-IV bosses never drop Pyre Cores
    expect(boss({ newBest: true, tower: 30 }).p).toBe(1); // a new best tower floor always does
    expect(C.matsForKill({ mlvl: 66, kind: "boss", tower: 0, act: 5 }, () => 0.05).p).toBe(1);
    expect(C.matsForKill({ mlvl: 66, kind: "boss", tower: 0, act: 5 }, () => 0.09).p).toBe(0);
    expect(C.matsForKill({ mlvl: 50, kind: "normal", tower: 0, act: 3 }, () => 0.5)).toEqual({ c: 0, s: 0, p: 0 });
    expect(C.matsForKill({ mlvl: 50, kind: "champion", tower: 0, act: 3 }, () => 0)).toEqual({ c: 4, s: 2, p: 0 });
  });
  it("a kill drops motes; walking near picks them up into the Cube (no backpack), counted for the shared stash", () => {
    const g = new Game(events, null, 11, { cls: "berserker" });
    g.goDungeon(3);
    const bag = g.player.bag.length;
    const m = g.monsters.find((x) => x.state !== "dead" && !x.minion)!;
    m.x = g.player.x + 1.2; m.y = g.player.y;
    m.elite = 1;
    g.matRng = () => 0;
    for (const o of g.monsters) if (o !== m) { o.state = "idle"; o.x = 1; o.y = 1; }
    const at = g.stashAt;
    kill(g, m);
    expect(g.motes.length).toBe(2);
    const before = { ...g.mats };
    for (let i = 0; i < 90 && g.motes.length; i++) g.update(1 / 30, { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] });
    expect(g.motes.length).toBe(0);
    expect(g.mats.c).toBeGreaterThan(before.c);
    expect(g.mats.s).toBeGreaterThan(before.s);
    expect(g.matsRun.c).toBe(g.mats.c - before.c);
    expect(g.player.bag.length).toBe(bag);
    expect(g.stashAt).toBeGreaterThanOrEqual(at);
  });
  it("materials ride the shared stash (account-wide) and survive death", () => {
    const g = new Game(events, null, 5, { cls: "wizard" });
    g.mats = { c: 40, s: 7, p: 2 };
    g.stashAt = Date.now();
    save.saveSharedStash(g.stashAt, g.stashTabs, 3, g.mats);
    const sh = save.loadSharedStash()!;
    expect(sh.mats).toEqual({ c: 40, s: 7, p: 2 });
    const other = new Game(events, null, 6, { cls: "berserker" });
    other.applySharedTabs(clone(sh.tabs) as never, sh.open, sh.at, sh.mats);
    expect(other.mats).toEqual({ c: 40, s: 7, p: 2 });
    // an old (v1.70) shared record has no counters: the hero keeps its own
    other.applySharedTabs(clone(sh.tabs) as never, sh.open, sh.at + 1, undefined);
    expect(other.mats).toEqual({ c: 40, s: 7, p: 2 });
    expect(gameSrc).not.toMatch(/mats\s*=\s*CUBE\.noMats\(\);\s*\/\/[^\n]*death/);
  });
});

describe("save upgrade (v1.70 save, SAVE_VERSION 8, no bump)", () => {
  it("a v1.70 save (no mats, no cube fields) loads with 0 materials and full budgets; Cube state round-trips", () => {
    const g = new Game(events, null, 3, { cls: "berserker" });
    const am = rare("amulet", 60, 4);
    g.player.equip.amulet = am;
    const old = clone(g.toSave()) as unknown as Record<string, unknown> & { player: Record<string, unknown> };
    delete old.mats;
    delete old.player.pyreBest;
    old.player.towerBest = 12;
    const up = migrateSave(old)!;
    expect(up).toBeTruthy();
    const g2 = new Game(events, up);
    expect(g2.mats).toEqual({ c: 0, s: 0, p: 0 });
    expect(g2.player.pyreBest).toBe(12); // an old hero's guaranteed cores start past their tower best
    const it = g2.player.equip.amulet!;
    expect(it.cube).toBeUndefined();
    expect(C.tempersUsed(it)).toBe(0);
    expect(C.enchantsUsed(it)).toBe(0);
    expect(C.mwRank(it)).toBe(0);
    // work it, save, load
    g2.mats = { c: 200, s: 50, p: 9 };
    g2.player.gold = 1e6;
    (g2 as unknown as { inTown: boolean }).inTown = true;
    expect(g2.cubeTemper({ slot: "amulet" }, "def", rng(2)).err).toBeUndefined();
    const ln = C.cubeLines(it).find((l) => l.kind === "plain" && !C.enchantLineBlock(it, l, "berserker"))!;
    expect(g2.cubeEnchant({ slot: "amulet" }, ln.id!, rng(3)).err).toBeUndefined();
    expect(g2.cubeMasterwork({ slot: "amulet" }, () => 0).err).toMatch(/Keep or revert/);
    expect(g2.cubeResolve({ slot: "amulet" }, true)).toBeNull();
    expect(g2.cubeMasterwork({ slot: "amulet" }, () => 0).up).toBe(true);
    const spent = { ...g2.mats };
    expect(spent).toEqual({ c: 200 - 6 - 20, s: 50 - 5, p: 9 - 1 });
    const g3 = new Game(events, migrateSave(clone(g2.toSave()))!);
    const it3 = g3.player.equip.amulet!;
    expect(it3.cube).toEqual(it.cube);
    expect(it3.mods).toEqual(it.mods);
    expect(g3.mats).toEqual(spent);
  });
  it("garbage counters are cleaned", () => {
    expect(C.cleanMats({ c: -5, s: "x", p: 3.7 })).toEqual({ c: 0, s: 0, p: 3 });
    expect(C.cleanMats(undefined)).toEqual({ c: 0, s: 0, p: 0 });
  });
});

describe("camp", () => {
  it("the Cube stands east of the stash chest, on its own solid tile, reachable", () => {
    const t = generateTown();
    expect(t.cube).toEqual({ x: CUBE_AT.x + 0.5, y: CUBE_AT.y + 0.5 });
    expect(isFloor(t, CUBE_AT.x, CUBE_AT.y)).toBe(false);
    expect(t.cube!.x).toBeGreaterThan(t.stash!.x);
    expect(Math.hypot(t.cube!.x - t.stash!.x, t.cube!.y - t.stash!.y)).toBeLessThan(4);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(isFloor(t, CUBE_AT.x + dx, CUBE_AT.y + dy)).toBe(true);
    expect(isFloor(t, Math.floor(t.spawn.x), Math.floor(t.spawn.y))).toBe(true);
  });
  it("standing by it shows the Cube button; the closer of stash and Cube wins; Brann is unchanged", () => {
    const g = new Game(events, null, 3, { cls: "wildlance" });
    g.goTown(true);
    const c = g.level.cube!;
    g.player.x = c.x + 1.1; g.player.y = c.y;
    expect(g.contextAction()).toBe("cube");
    const s = g.level.stash!;
    g.player.x = s.x + 0.6; g.player.y = s.y;
    expect(g.contextAction()).toBe("stash");
    expect(A.MAX_AFFIXES).toBe(4);
  });
  it("the Cube works only in camp", () => {
    const g = new Game(events, null, 3, { cls: "wizard" });
    g.goDungeon(2);
    g.mats = { c: 99, s: 99, p: 9 };
    g.player.gold = 1e6;
    g.player.equip.amulet = rare("amulet", 30, 3);
    expect(g.cubeTemper({ slot: "amulet" }, "def").err).toMatch(/Ember Camp/);
  });
});

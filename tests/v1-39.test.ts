// v1.39: the Berserker, a new melee class (the Barbarian, Amazon, Sorceress and Wizard are unchanged).
import { describe, expect, it } from "vitest";
import { makeItem, CLASS_DROP_WEIGHTS } from "../src/data/items";
import { classesFor, itemClassFor, skillPoolFor } from "../src/data/affixes";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { CLASS_SKILL_GATES, CLASS_TABS, HERO_CLASSES, SKILL_BY_ID, modUnlockLevel, skillUnlockLevel, treeFitsBase } from "../src/data/skills";
import { ARCANE, FURY, resourceHitGain } from "../src/data/resources";
import * as BZ from "../src/data/berserker";
import { BASIC_CAP, BASIC_EXTRA, BASIC_GAIN, COMBAT_COST, RES_MAX, WIZ_ULT_CD, WIZ_UTIL_DUR_MUL, basicHitGain } from "../src/data/wizard";
import { CLASS_DEF, DUMMY_POS, Game, SAVE_VERSION, type GameEvents, type Monster, migrateSave } from "../src/game";
import { heroModel } from "../src/sprites/puppet";
import { generateTown } from "../src/map";
const generateTownForTest = generateTown;
import swSrc from "../public/sw.js?raw";
import { snapshot } from "./classSnap";
// v1.40: the baseline moved once, on purpose: Whirlwind and Leap Attack now use attack speed (the Barbarian's Frenzy
// stacks speed up the following Whirlwind / Leap Attack in this play-through). The v1.39 fixture is kept for history.
import base from "./fixtures/v150-class-snapshot.json"; // v1.50: the Amazon can now wear a chest she could not (defense 23 → 105); v144 kept for history
import base144 from "./fixtures/v144-class-snapshot.json";
import base140 from "./fixtures/v140-class-snapshot.json";
import base139 from "./fixtures/v139-class-snapshot.json";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };

function bzk(skills: Record<string, number> = {}, level = 40) {
  const g = new Game(events, null, 39, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 120, dex: 80, vit: 60, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_cleave: 10, bzk_hammer: 10, bzk_whirlwind: 10, bzk_leap: 10, bzk_war_shout: 10, bzk_iron_skin: 10, bzk_stomp: 10, bzk_quake: 10, bzk_wrath: 10, bzk_chains: 10, ...skills };
  p.equip = { main: makeItem("axe", 24), chest: makeItem("armor", 10) };
  p.resource = 0;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function learnMod(g: Game, skill: string, mod: string, ranks = 1) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 5 + ranks);
  for (let i = 0; i < ranks; i++) expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
}
function standBy(g: Game, m: Monster, dx = -1.0, dy = 0) {
  g.player.x = m.x + dx;
  g.player.y = m.y + dy;
  const l = Math.hypot(dx, dy) || 1;
  g.player.fx = -dx / l;
  g.player.fy = -dy / l;
  g.player.action = null;
}
const single = (g: Game) => g.monsters.find((m) => m.dummy && Math.hypot(m.x - DUMMY_POS.x, m.y - DUMMY_POS.y) < 0.2)!;

/** a dungeon floor with only the monsters we put there; the hero stands in the middle of a wide open space */
function arena(g: Game) {
  g.goDungeon(1);
  g.monsters.length = 0;
  // dungeon rooms are small: the test monsters stand in a copy of the camp's open ground
  g.level = (g as unknown as { inTown: boolean }).inTown ? g.level : generateTownForTest();
  const p = g.player;
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) {
    if (free(x + 0.5, y + 0.5)) {
      p.x = x + 0.5;
      p.y = y + 0.5;
      return g;
    }
  }
  throw new Error("no open floor");
}
function place(g: Game, id: string, x: number, y: number, rank?: "boss" | "final", elite: 0 | 1 | 2 = 0) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn(id, 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "chase";
  if (rank) m.def = { ...m.def, rank };
  m.elite = elite;
  return m;
}
function withRandom<T>(v: number, f: () => T): T {
  const r = Math.random;
  Math.random = () => v;
  try { return f(); } finally { Math.random = r; }
}

describe("v1.39 release", () => {
  it("version, patch note, cache v76+, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.39").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.39")!;
    expect(note.notes.join(" ")).toMatch(/Berserker/);
    expect(note.notes.join(" ")).toMatch(/Fury/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(7[6-9]|[89][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.39 the Berserker is a new class", () => {
  it("is selectable, starts like the Barbarian, uses the Barbarian's look and fights with Fury (no mana)", () => {
    expect(HERO_CLASSES).toContain("berserker");
    expect(HERO_CLASSES.slice(0, 4)).toEqual(["barbarian", "amazon", "sorceress", "wizard"]);
    expect(CLASS_DEF.berserker.stats).toEqual(CLASS_DEF.barbarian.stats);
    expect(CLASS_DEF.berserker.life).toBe(55);
    expect(CLASS_DEF.berserker.lifePerVit).toBe(4);
    expect(CLASS_DEF.berserker.resource).toBe(FURY);
    expect(heroModel("berserker")).toBe(heroModel("barbarian"));
    const g = new Game(events, null, 5, { cls: "berserker", name: "" });
    expect(g.player.name).toBe("Berserker");
    expect(g.usesMana()).toBe(false);
    expect(g.hasResourceBar()).toBe(true);
    expect(g.resourceName()).toBe("Fury");
    expect(g.resourceMax()).toBe(150);
    expect(g.player.mpPots).toBe(0);
    expect(g.player.equip.main?.baseId).toBe("axe");
    expect(g.canDualWield()).toBe(true);
  });
  it("trees open at 1/6/12/18 and each skill's modifiers at +6/+12/+18, like the Wizard", () => {
    expect(CLASS_TABS.berserker).toEqual(["bbasic", "bcombat", "butility", "bultimate"]);
    expect(CLASS_SKILL_GATES.berserker!.trees).toEqual({ bbasic: 1, bcombat: 6, butility: 12, bultimate: 18 });
    const want: Record<string, number> = { bbasic: 1, bcombat: 6, butility: 12, bultimate: 18 };
    for (const s of BZ.BZK_SKILLS) {
      expect(skillUnlockLevel(s), s.id).toBe(want[s.tab]);
      expect(s.mods!.map((m) => modUnlockLevel(s, m.id)), s.id).toEqual([want[s.tab] + 6, want[s.tab] + 12, want[s.tab] + 18]);
    }
    expect(BZ.BZK_SKILLS.length).toBe(12);
  });
  it("Fury: max 150, Basics build it, Combat costs 40, Utility is free, Ultimates have a 5 s cooldown", () => {
    expect([FURY.max, FURY.firstHit, FURY.extraHit, FURY.castCap, FURY.combatCost, FURY.ultCooldown, FURY.utilDurMul]).toEqual([150, 20, 5, 30, 40, 5, 3]);
    for (const id of ["bzk_bash", "bzk_frenzy", "bzk_cleave"]) expect(SKILL_BY_ID[id].resGain?.(1)).toBe(20);
    for (const id of ["bzk_hammer", "bzk_whirlwind", "bzk_leap"]) expect(SKILL_BY_ID[id].resCost?.(1)).toBe(40);
    for (const id of ["bzk_war_shout", "bzk_iron_skin", "bzk_stomp", "bzk_quake", "bzk_wrath", "bzk_chains"]) expect(SKILL_BY_ID[id].resCost?.(1) ?? 0).toBe(0);
    for (const id of ["bzk_quake", "bzk_wrath", "bzk_chains"]) expect(SKILL_BY_ID[id].cool).toBe(5);
    expect(SKILL_BY_ID.bzk_stomp.cool).toBe(6);
    expect(SKILL_BY_ID.bzk_war_shout.cool).toBeUndefined();
    // the Wizard's Arcane now reads the same shared config, with its own unchanged numbers
    expect([ARCANE.max, ARCANE.firstHit, ARCANE.extraHit, ARCANE.castCap, ARCANE.combatCost]).toEqual([100, 20, 5, 30, 50]);
    expect([RES_MAX, BASIC_GAIN, BASIC_EXTRA, BASIC_CAP, COMBAT_COST, WIZ_ULT_CD, WIZ_UTIL_DUR_MUL]).toEqual([100, 20, 5, 30, 50, 6.5, 3]); // v1.44: the Wizard Ultimates share one 6.5 s cooldown (was 5 s each)
    expect([1, 2, 3, 4].map(basicHitGain)).toEqual([20, 5, 5, 0]);
    expect([1, 2, 3, 4].map((n) => resourceHitGain(FURY, n))).toEqual([20, 5, 5, 0]);
  });
  it("melee weapons and shields lean to the Berserker; +skills roll on melee and throwing weapons, helms and amulets", () => {
    const w = CLASS_DROP_WEIGHTS.berserker;
    expect(w.axe).toBeCloseTo(CLASS_DROP_WEIGHTS.barbarian.axe);
    expect(w.shield).toBeGreaterThan(w.orb);
    for (const t of CLASS_TABS.berserker) {
      for (const b of ["sword", "axe", "mace", "great_sword", "throwing_axe"]) expect(treeFitsBase(t, b)).toBe(true);
      expect(treeFitsBase(t, "x", "helm")).toBe(true);
      expect(treeFitsBase(t, "x", "amulet")).toBe(true);
      expect(treeFitsBase(t, "battle_staff")).toBe(false);
    }
  });
  it("Berserker +skills roll only on loot a Berserker finds; everyone else's loot is unchanged", () => {
    for (const finder of ["barbarian", "amazon", "sorceress", "wizard", undefined]) {
      for (const b of ["sword", "great_sword", "throwing_axe", "helm", "amulet"]) {
        expect(classesFor(b, finder)).not.toContain("berserker");
        for (let i = 0; i < 40; i++) {
          expect(skillPoolFor(b, () => i / 40, finder).some((id) => id.startsWith("bzk_"))).toBe(false);
          expect(itemClassFor(b, () => i / 40, finder)).not.toBe("berserker");
        }
      }
    }
    expect(classesFor("sword", "berserker")).toEqual(["barbarian", "berserker"]);
    expect(skillPoolFor("sword", () => 0, "berserker").every((id) => id.startsWith("bzk_"))).toBe(true);
    expect(itemClassFor("axe", () => 0, "berserker")).toBe("berserker");
    expect(classesFor("battle_staff", "berserker")).not.toContain("berserker");
  });
});

describe("v1.39 Fury rules on real swings", () => {
  it("Bash on the dummy: +40 on the hit (v1.70: heavy hits build Fury twice as fast), nothing on the swing itself", () => {
    const g = bzk();
    standBy(g, single(g));
    expect(g.castSkill("bzk_bash", g.derived())).toBe(true);
    expect(g.player.resource).toBe(0);
    tick(g, 1);
    expect(g.player.resource).toBe(20 * BZ.BASH_FURY_MUL);
  });
  it("a miss gives nothing", () => {
    const g = arena(bzk());
    const m = place(g, "zombie", g.player.x + 1, g.player.y);
    m.defense = 1e9;
    standBy(g, m);
    withRandom(0.999, () => { g.castSkill("bzk_bash", g.derived()); tick(g, 1); });
    expect(g.player.resource).toBe(0);
  });
  it("Frenzy's two swings on one enemy give 20, not 40; Cleave into a pack gives 20 + 5 + 5 = 30 (cap)", () => {
    const g = bzk();
    standBy(g, single(g));
    withRandom(0.02, () => { g.castSkill("bzk_frenzy", g.derived()); tick(g, 1.2); });
    expect(g.player.resource).toBe(20);
    expect(g.player.frenzy.stacks).toBe(2);
    const g2 = arena(bzk());
    const x = g2.player.x + 1.0;
    const y = g2.player.y;
    const ms = [place(g2, "zombie", x, y), place(g2, "zombie", x, y + 0.5), place(g2, "zombie", x, y - 0.5), place(g2, "zombie", x + 0.3, y + 0.25)];
    standBy(g2, ms[0]);
    withRandom(0.01, () => { g2.castSkill("bzk_cleave", g2.derived()); tick(g2, 1); });
    expect(g2.player.resource).toBe(30);
  });
  it("Combat costs 40 and can't be used with less; Fury never passes its max; no regen without gear", () => {
    const g = bzk();
    standBy(g, single(g));
    g.player.resource = 39;
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(false);
    expect(g.player.resource).toBe(39);
    g.player.resource = 45;
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
    expect(g.player.resource).toBe(5);
    tick(g, 3);
    expect(g.player.resource).toBe(5);
    g.player.resource = 145;
    standBy(g, single(g));
    g.castSkill("bzk_bash", g.derived());
    tick(g, 1);
    expect(g.player.resource).toBe(150);
  });
  it("Combat and Ultimate hits and bleeds build no Fury", () => {
    const g = bzk();
    learnMod(g, "bzk_cleave", "bzk_cleave_bleed");
    const d = single(g);
    standBy(g, d);
    g.player.resource = 100;
    g.castSkill("bzk_hammer", g.derived());
    tick(g, 1.5);
    expect(g.player.resource).toBe(60);
    g.player.resource = 0;
    g.castSkill("bzk_quake", g.derived());
    tick(g, 3.2);
    expect(g.player.resource).toBe(0);
    standBy(g, d);
    g.castSkill("bzk_cleave", g.derived());
    tick(g, 0.6);
    expect(d.bleed).toBeTruthy();
    const after = g.player.resource;
    tick(g, 3);
    expect(g.player.resource).toBe(after);
  });
});

describe("v1.39 Fury Surge", () => {
  it("×1.5 while War Shout is up: 30 for one enemy, 30 + 7.5 + 7.5 = 45 into a pack", () => {
    expect([1, 2, 3, 4].map((n) => BZ.furyHitGain(n, 1.5))).toEqual([30, 7.5, 7.5, 0]);
    const g = bzk();
    learnMod(g, "bzk_war_shout", "bzk_shout_surge");
    expect(g.castSkill("bzk_war_shout", g.derived())).toBe(true);
    expect(g.player.resource, "no instant Fury").toBe(0);
    tick(g, 0.5);
    standBy(g, single(g));
    g.castSkill("bzk_bash", g.derived());
    tick(g, 1);
    expect(g.player.resource).toBe(30 * BZ.BASH_FURY_MUL); // Bash builds twice the shared numbers (v1.70), the shout's ×1.5 on top
    const g2 = arena(bzk());
    learnMod(g2, "bzk_war_shout", "bzk_shout_surge");
    g2.castSkill("bzk_war_shout", g2.derived());
    tick(g2, 0.5);
    const x = g2.player.x + 1.0;
    const y = g2.player.y;
    const ms = [place(g2, "zombie", x, y), place(g2, "zombie", x, y + 0.5), place(g2, "zombie", x, y - 0.5), place(g2, "zombie", x + 0.3, y + 0.3)];
    standBy(g2, ms[0]);
    withRandom(0.01, () => { g2.castSkill("bzk_cleave", g2.derived()); tick(g2, 1); });
    expect(g2.player.resource).toBe(45);
  });
  it("recasting only refreshes the shout (no stacking, no cooldown); without the shout it's back to 20", () => {
    const g = bzk();
    learnMod(g, "bzk_war_shout", "bzk_shout_surge");
    g.castSkill("bzk_war_shout", g.derived());
    const full = g.player.bz!.shout;
    tick(g, 2);
    g.player.action = null;
    expect(g.castSkill("bzk_war_shout", g.derived())).toBe(true);
    expect(g.player.bz!.shout).toBeCloseTo(full);
    expect(g.resourceGainMul()).toBe(1.5);
    g.player.bz!.shout = 0;
    expect(g.resourceGainMul()).toBe(1);
    // a different shout modifier gives no surge
    const g2 = bzk();
    learnMod(g2, "bzk_war_shout", "bzk_shout_rally");
    g2.castSkill("bzk_war_shout", g2.derived());
    expect(g2.resourceGainMul()).toBe(1);
  });
});

describe("v1.39 shared effects: Leap pull, Stomp stun and knockback, boss resist", () => {
  it("Leap Attack's Pull drags normal monsters to the landing spot; elites less; act bosses not at all", () => {
    const g = arena(bzk());
    learnMod(g, "bzk_leap", "bzk_leap_pull");
    const p = g.player;
    const target = place(g, "zombie", p.x + 3, p.y);
    const normal = place(g, "zombie", p.x + 3, p.y + 3);
    const elite = place(g, "zombie", p.x + 3, p.y - 3, undefined, 2);
    const fin = place(g, "zombie", p.x + 6, p.y, "final");
    g.player.resource = 40;
    expect(g.castSkill("bzk_leap", g.derived())).toBe(true);
    tick(g, 0.55);
    const land = { x: p.x, y: p.y };
    const dist = (m: Monster) => Math.hypot(m.x - land.x, m.y - land.y);
    const before = { n: dist(normal), e: dist(elite), f: dist(fin) };
    tick(g, 1);
    expect(dist(normal)).toBeLessThan(1.2);
    expect(before.n - dist(normal)).toBeGreaterThan(before.e - dist(elite));
    expect(dist(elite)).toBeLessThan(before.e);
    expect(dist(fin)).toBeCloseTo(before.f, 1);
    expect(target.stunT, "Leap Attack doesn't stun").toBeLessThanOrEqual(0);
  });
  it("Ground Stomp stuns normals for the full time, elites and level bosses shorter (then a resist window), act bosses never", () => {
    const g = arena(bzk());
    const p = g.player;
    const n = place(g, "zombie", p.x + 1, p.y);
    const e = place(g, "zombie", p.x - 1, p.y, undefined, 1);
    const b = place(g, "zombie", p.x, p.y + 1, "boss");
    const f = place(g, "zombie", p.x, p.y - 1, "final");
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(true);
    const full = BZ.stompStun(10);
    expect(n.stunT).toBeCloseTo(full);
    expect(e.stunT).toBeGreaterThan(0);
    expect(e.stunT).toBeLessThan(full);
    expect(b.stunT).toBeLessThan(e.stunT);
    expect(f.stunT).toBe(0);
    // 6 s cooldown, then elites resist a second stun for a moment
    p.action = null;
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(false);
    tick(g, 6.05);
    expect(e.stunImmuneUntil).toBeGreaterThan(g.time - 10);
    p.action = null;
    e.stunT = 0;
    e.stunImmuneUntil = g.time + 5;
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(true);
    expect(e.stunT).toBe(0);
    expect(n.stunT).toBeGreaterThan(1);
  });
  it("Stomp Shockwave knocks enemies outward; Pull (v1.42) is covered in tests/v1-42.test.ts", () => {
    const g = arena(bzk());
    learnMod(g, "bzk_stomp", "bzk_stomp_shock");
    const p = g.player;
    const n = place(g, "zombie", p.x + 1, p.y);
    const d0 = Math.hypot(n.x - p.x, n.y - p.y);
    g.castSkill("bzk_stomp", g.derived());
    tick(g, 0.6);
    expect(Math.hypot(n.x - p.x, n.y - p.y)).toBeGreaterThan(d0 + 0.5);
  });
  it("Concussion and Staggering Slam use the same resist: a boss is stunned less than a normal monster", () => {
    for (const [skill, mod] of [["bzk_bash", "bzk_bash_concuss"], ["bzk_hammer", "bzk_hammer_stagger"]] as const) {
      const g = arena(bzk());
      learnMod(g, skill, mod);
      const n = place(g, "zombie", g.player.x + 1, g.player.y);
      g.player.resource = 100;
      standBy(g, n);
      let gotN = 0;
      withRandom(0.01, () => { g.castSkill(skill, g.derived()); for (let i = 0; i < 60; i++) { g.update(1 / 60, idle); gotN = Math.max(gotN, n.stunT); } });
      const g2 = arena(bzk());
      learnMod(g2, skill, mod);
      const b = place(g2, "zombie", g2.player.x + 1, g2.player.y, "boss");
      g2.player.resource = 100;
      standBy(g2, b);
      let gotB = 0;
      withRandom(0.01, () => { g2.castSkill(skill, g2.derived()); for (let i = 0; i < 60; i++) { g2.update(1 / 60, idle); gotB = Math.max(gotB, b.stunT); } });
      expect(gotN, skill).toBeGreaterThan(0.5);
      expect(gotB, skill).toBeGreaterThan(0);
      expect(gotB, skill).toBeLessThan(gotN);
    }
  });
  it("Bash's Concussion is always under a second", () => {
    for (let m = 1; m <= 20; m++) expect(BZ.concussionStun(m)).toBeLessThan(1);
  });
});

describe("v1.39 every Berserker skill works in town and in a dungeon", () => {
  const all = BZ.BZK_SKILLS.map((s) => s.id);
  it("each skill casts on the dummy and deals damage or applies its buff", () => {
    const r = Math.random;
    Math.random = () => 0.02; // no 5% misses on the dummy
    try { for (const id of all) {
      const g = bzk();
      const d = single(g);
      standBy(g, d);
      g.player.resource = 150;
      let total = 0;
      const gg = g as unknown as { dummyHit: (m: Monster, n: number) => void };
      const orig = gg.dummyHit.bind(g);
      gg.dummyHit = (m, n) => { total += n; orig(m, n); };
      expect(g.castSkill(id, g.derived()), id).toBe(true);
      tick(g, 2.5);
      const buff = id === "bzk_war_shout" ? g.player.bz!.shout : id === "bzk_iron_skin" ? g.player.bz!.iron : id === "bzk_wrath" ? g.player.bz!.wrath : -1;
      if (buff >= 0) expect(buff, id).toBeGreaterThan(0);
      else expect(total, id).toBeGreaterThan(0);
    } } finally { Math.random = r; }
  });
  it("every modifier of every skill can be learned and the skill still casts", () => {
    for (const s of BZ.BZK_SKILLS) for (const mod of s.mods!) {
      const g = arena(bzk());
      learnMod(g, s.id, mod.id, 3);
      place(g, "zombie", g.player.x + 1, g.player.y);
      place(g, "zombie", g.player.x + 1.5, g.player.y + 0.6);
      g.player.resource = 150;
      expect(g.castSkill(s.id, g.derived()), mod.id).toBe(true);
      tick(g, 3);
      expect(g.player.dead, mod.id).toBe(false);
    }
  });
  it("Throwing Frenzy throws whatever weapon is held (here a two-handed sword) and needs no ammo", () => {
    const g = arena(bzk());
    g.player.equip.main = makeItem("great_sword", 24);
    learnMod(g, "bzk_frenzy", "bzk_frenzy_throw");
    const m = place(g, "zombie", g.player.x + 5, g.player.y);
    const hp = m.hp;
    withRandom(0.01, () => { g.castSkill("bzk_frenzy", g.derived()); tick(g, 1.5); });
    expect(m.hp).toBeLessThan(hp);
    expect(g.player.equip.main?.baseId).toBe("great_sword");
    expect(g.player.resource).toBe(20);
  });
  it("Frenzy works with a two-hander (two swings, stacks) and its stacks add attack speed", () => {
    const g = bzk();
    g.player.equip.main = makeItem("great_sword", 24);
    const ias0 = g.derived().ias;
    standBy(g, single(g));
    withRandom(0.02, () => { g.castSkill("bzk_frenzy", g.derived()); tick(g, 1.2); });
    expect(g.player.frenzy.stacks).toBe(2);
    expect(g.derived().ias).toBeCloseTo(ias0 + (2 * BZ.bzFrenzyIas(10)) / 100);
  });
  it("Unbridled Wrath adds damage and attack speed for less time than its cooldown", () => {
    const g = bzk();
    const ias0 = g.derived().ias;
    g.castSkill("bzk_wrath", g.derived());
    expect(g.player.bz!.wrath).toBeLessThan(5);
    expect(g.derived().ias).toBeCloseTo(ias0 + BZ.WRATH_IAS / 100);
    expect(g.bzOutMul()).toBeCloseTo(1 + BZ.wrathDmg(10) / 100);
    expect(g.timedBuffs().some((b) => b.id === "bzk_wrath")).toBe(true);
  });
  it("Iron Skin raises defense and resistances", () => {
    const g = bzk();
    const d0 = g.derived();
    g.castSkill("bzk_iron_skin", g.derived());
    const d1 = g.derived();
    expect(d1.def).toBeGreaterThan(d0.def);
    expect(d1.res.fire).toBe(Math.min(75, d0.res.fire + BZ.ironRes(10)));
  });
});

describe("v1.39 the other classes are unchanged", () => {
  it("a fixed-random play-through of Barbarian, Amazon, Sorceress and Wizard matches the v1.50 snapshot", () => {
    const now = snapshot();
    // v1.55 adds one derived stat (armorPct, the share of physical damage defense absorbs); nothing else about the five heroes moves
    for (const x of now as { derived?: { armorPct?: number } }[]) if (x.derived) delete x.derived.armorPct;
    // v1.63 Season 2: bows and arrows (Amazon-only weapons) stop dropping for the Wizard; nothing else moves
    (now as { weights?: Record<string, Record<string, number>> }[]).forEach((x, i) => {
      const w = x.weights?.wizard;
      if (!w) return;
      const was = (base as unknown as { weights?: Record<string, Record<string, number>> }[])[i].weights!.wizard;
      for (const id of ["short_bow", "long_bow", "arrows"]) {
        expect(w[id], id).toBe(0);
        if (was[id] === undefined) delete w[id];
        else w[id] = was[id];
      }
    });
    expect(now).toEqual(base);
    // v1.50 lower requirements: only the Amazon's defense changes vs v1.44 (23 → 105; she can now wear the chest).
    const vs144 = JSON.parse(JSON.stringify(now));
    const ama = (vs144 as { cls: string; derived: { def: number } }[]).find((x) => x.cls === "amazon")!;
    ama.derived.def = 23;
    expect(vs144).toEqual(base144);
    // vs v1.39 only the first Barbarian's Whirlwind / Leap Attack damage (and the totals after them) differ
    const b0 = base139 as unknown as { log: { total: number }[] }[];
    const n0 = vs144 as unknown as { log: { total: number }[] }[];
    // v1.44 vs v1.40: only the Wizard's Energy Ward duration and Rain of Fire damage moved; Barbarian, Amazon and Sorceress are identical
    for (let i = 0; i < 4; i++) expect(n0[i]).toEqual((base140 as unknown as unknown[])[i]);
    for (let i = 1; i < 4; i++) expect(n0[i]).toEqual(b0[i]);
    for (let j = 0; j < 5; j++) expect(n0[0].log[j]).toEqual(b0[0].log[j]);
  });
  it("old saves load with no data loss and the class kept", () => {
    for (const cls of ["barbarian", "amazon", "sorceress", "wizard"] as const) {
      const g = new Game(events, null, 3, { cls, name: "Old" });
      const s = JSON.parse(JSON.stringify(g.toSave()));
      const m = migrateSave(s)!;
      expect(m.player.cls).toBe(cls);
      const g2 = new Game(events, m);
      expect(g2.player.cls).toBe(cls);
      expect(g2.player.bz).toBeUndefined();
    }
    const g = bzk();
    g.player.skillMods = { bzk_bash: "bzk_bash_crush" };
    g.player.modPts = { bzk_bash_crush: 2 };
    g.player.resource = 77;
    const s = JSON.parse(JSON.stringify(g.toSave()));
    const g2 = new Game(events, migrateSave(s)!);
    expect(g2.player.cls).toBe("berserker");
    expect(g2.player.skills.bzk_bash).toBe(10);
    expect(g2.player.modPts?.bzk_bash_crush).toBe(2);
    expect(g2.player.resource).toBe(77);
  });
});

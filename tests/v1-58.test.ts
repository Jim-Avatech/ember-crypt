// v1.58: the Wildlance, a new spear class (the Amazon and every other class are unchanged).
import { describe, expect, it } from "vitest";
import { makeItem, CLASS_DROP_WEIGHTS, rollBase, ITEM_BASES } from "../src/data/items";
import { skillPoolFor } from "../src/data/affixes";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { CLASS_SKILL_GATES, CLASS_STANCES, CLASS_TABS, CLASS_USES_MANA, HERO_CLASSES, SKILLS, SKILL_BY_ID, cooldownGroup, openStances, skillUnlockLevel } from "../src/data/skills";
import { SURGE, spendAllInfo } from "../src/data/resources";
import * as WL from "../src/data/wildlance";
import { CLASS_DEF, DUMMY_POS, Game, SAVE_VERSION, type GameEvents, type Monster, migrateSave } from "../src/game";
import { heroModel } from "../src/sprites/puppet";
import { generateTown } from "../src/map";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ALL = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10, wl_fall: 10, wl_nova: 10, wl_lance: 10, wl_evis: 10, wl_ward: 10, wl_tempo: 10, wl_mark: 10, wl_tempest: 10, wl_sky: 10, wl_conv: 10 };

function wl(skills: Record<string, number> = ALL, level = 40) {
  const g = new Game(events, null, 58, { cls: "wildlance", name: "Kaya" });
  const p = g.player;
  p.level = level;
  p.base = { str: 90, dex: 90, vit: 60, ene: 10 };
  p.skills = { ...skills };
  p.equip = { main: makeItem("spear", 24), chest: makeItem("armor", 10) };
  p.resource = 0;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function learnMod(g: Game, skill: string, mod: string) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 6);
  expect(g.learnMod(skill, mod)).toBe(true);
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
function arena(g: Game) {
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const p = g.player;
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) {
    if (free(x + 0.5, y + 0.5)) { p.x = x + 0.5; p.y = y + 0.5; return g; }
  }
  throw new Error("no open floor");
}
function place(g: Game, x: number, y: number, rank?: "boss" | "final", elite: 0 | 1 | 2 = 0) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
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
const lost = (m: Monster) => m.maxHp - m.hp;

describe("v1.58 release", () => {
  it("version, patch note, cache v95+, save version unchanged (8)", () => {
    // v1.59 moved the top note and the cache on; the v1.58 note stays right under it
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.58);
    const note = PATCH_NOTES.find((n) => n.version === "1.58")!;
    expect(note.notes.join(" ")).toMatch(/Wildlance/);
    expect(note.notes.join(" ")).toMatch(/Surge/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:9[5-9]))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.58 the Wildlance is a new class", () => {
  it("is selectable, uses her own model, a spear, Surge and no mana", () => {
    expect(HERO_CLASSES).toContain("wildlance");
    expect(heroModel("wildlance")).toBe("wildlance");
    expect(heroModel("amazon")).toBe("amazon");
    expect(CLASS_DEF.wildlance.resource).toBe(SURGE);
    expect(CLASS_USES_MANA.wildlance).toBe(false);
    const g = new Game(events, null, 1, { cls: "wildlance" });
    expect(g.player.equip.main?.baseId).toBe("spear");
    expect(g.player.mpPots).toBe(0);
    expect(g.usesMana()).toBe(false);
    expect(g.hasResourceBar()).toBe(true);
    expect(g.resourceName()).toBe("Surge");
    expect(g.resourceMax()).toBe(150);
    expect(g.resourceColor()).toBe("#3fd9c4");
  });
  it("3 Basic, 4 Combat (v1.77 Eviscerate), 3 Utility, 3 Ultimate, each with 3 modifiers; trees at 1/6/12/18", () => {
    const mine = SKILLS.filter((s) => s.cls === "wildlance");
    expect(mine.length).toBe(13);
    for (const t of CLASS_TABS.wildlance) {
      expect(mine.filter((s) => s.tab === t).length).toBe(t === "lcombat" ? 4 : 3);
    }
    for (const s of mine) expect(s.mods?.length).toBe(3);
    expect(CLASS_SKILL_GATES.wildlance?.trees).toEqual({ lbasic: 1, lcombat: 6, lutility: 12, lultimate: 18 });
    expect(skillUnlockLevel(SKILL_BY_ID.wl_fall)).toBe(6);
    expect(skillUnlockLevel(SKILL_BY_ID.wl_conv)).toBe(18);
    for (const s of mine.filter((x) => x.tab === "lcombat")) expect(s.resCost?.(1)).toBe(40);
    // one spend-all modifier per Combat skill, and Primal Convergence's Overflow
    expect(mine.flatMap((s) => s.mods ?? []).filter((m) => m.spendAll).map((m) => m.id).sort()).toEqual(["wl_conv_over", "wl_evis_blood", "wl_fall_sky", "wl_lance_over", "wl_nova_mega"]);
    // the Ultimates share one 6.5 s cooldown
    for (const id of ["wl_tempest", "wl_sky", "wl_conv"]) {
      expect(SKILL_BY_ID[id].cool).toBe(6.5);
      expect(cooldownGroup(id).sort()).toEqual(["wl_conv", "wl_sky", "wl_tempest"]);
    }
  });
  it("spend-all scales with the bar: 40 ×1, 80 ×2, 150 ×3.75; Surge past the base bar counts half", () => {
    expect(spendAllInfo(40, SURGE).ratio).toBe(1);
    expect(spendAllInfo(80, SURGE).ratio).toBe(2);
    expect(spendAllInfo(150, SURGE).ratio).toBe(3.75);
    expect(spendAllInfo(190, SURGE).ratio).toBe(4.25);
    expect(spendAllInfo(40, SURGE).radius).toBe(0);
    expect(spendAllInfo(150, SURGE).radius).toBeCloseTo(1.1);
  });
  it("stances: Fire at 1, Lightning 6, Frost 12, Poison 18; the gem cycles only the open ones", () => {
    expect(CLASS_STANCES.wildlance?.map((s) => [s.elem, s.lvl])).toEqual([["fire", 1], ["light", 6], ["cold", 12], ["poison", 18]]);
    expect(openStances("wildlance", 5).length).toBe(1);
    const g5 = wl(ALL, 5);
    expect(g5.cycleStance()).toBe("fire");
    const g = wl(ALL, 18);
    expect(g.stance()).toBe("fire");
    expect([g.cycleStance(), g.cycleStance(), g.cycleStance(), g.cycleStance()]).toEqual(["light", "cold", "poison", "fire"]);
    const g12 = wl(ALL, 12);
    expect([g12.cycleStance(), g12.cycleStance(), g12.cycleStance()]).toEqual(["light", "cold", "fire"]);
    // other classes have no stance
    expect(new Game(events, null, 1, { cls: "amazon" }).stance()).toBeNull();
  });
  it("the stance is saved (additively) and comes back", () => {
    const g = wl(ALL, 20);
    g.cycleStance();
    g.cycleStance();
    const s = g.toSave();
    expect(s.player.stance).toBe("cold");
    const g2 = new Game(events, migrateSave(JSON.parse(JSON.stringify(s))));
    expect(g2.player.cls).toBe("wildlance");
    expect(g2.stance()).toBe("cold");
  });
});

describe("v1.58 Surge on hit (the shared resource rules)", () => {
  it("Spear Jab on the dummy: +20 on the hit, nothing on a miss", () => {
    const g = wl();
    const m = single(g);
    standBy(g, m, -1.2);
    withRandom(0.01, () => { expect(g.castSkill("wl_jab", g.derived())).toBe(true); tick(g, 1); });
    expect(g.player.resource).toBe(20);
    g.player.resource = 0;
    standBy(g, m, -1.2);
    m.defense = 1e9;
    withRandom(0.999, () => { g.castSkill("wl_jab", g.derived()); tick(g, 1); });
    expect(g.player.resource).toBe(0);
  });
  it("Sweeping Arc into a pack: 20 + 5 + 5 = 30 (cap)", () => {
    const g = arena(wl());
    const p = g.player;
    for (let i = 0; i < 4; i++) place(g, p.x + 1.1, p.y - 0.6 + i * 0.4);
    p.fx = 1; p.fy = 0;
    withRandom(0.01, () => { g.castSkill("wl_sweep", g.derived()); tick(g, 1.2); });
    expect(p.resource).toBe(30);
  });
  it("Skewer Throw fires in place (never walks in) and builds Surge", () => {
    const g = arena(wl());
    const p = g.player;
    const m = place(g, p.x + 5, p.y);
    const x0 = p.x;
    withRandom(0.01, () => { expect(g.castSkill("wl_skewer", g.derived())).toBe(true); tick(g, 1); });
    expect(p.x).toBe(x0);
    expect(lost(m)).toBeGreaterThan(0);
    expect(p.resource).toBe(20);
  });
});

describe("v1.58 Combat and spend-all", () => {
  it("Combat costs 40 and can't be cast with less", () => {
    const g = arena(wl());
    const p = g.player;
    place(g, p.x + 3, p.y);
    p.resource = 39;
    expect(g.castSkill("wl_fall", g.derived())).toBe(false);
    p.resource = 100;
    expect(g.castSkill("wl_fall", g.derived())).toBe(true);
    expect(p.resource).toBe(60);
  });
  it("Skybreak spends the whole bar, at least 40, and hits harder the more it spends", () => {
    const hit = (bar: number) => {
      const g = arena(wl());
      learnMod(g, "wl_fall", "wl_fall_sky");
      const p = g.player;
      const m = place(g, p.x + 3, p.y);
      p.resource = bar;
      withRandom(0.5, () => { expect(g.castSkill("wl_fall", g.derived())).toBe(true); });
      expect(p.resource).toBe(0);
      withRandom(0.5, () => tick(g, 1));
      return lost(m);
    };
    const a = hit(40);
    const b = hit(150);
    expect(b / a).toBeGreaterThan(3);
    const g = arena(wl());
    learnMod(g, "wl_fall", "wl_fall_sky");
    g.player.resource = 30;
    expect(g.castSkill("wl_fall", g.derived())).toBe(false);
  });
  it("Mega Slam: a bigger slam with a bigger bar (radius grows slowly)", () => {
    const g = arena(wl());
    learnMod(g, "wl_nova", "wl_nova_mega");
    const p = g.player;
    const far = place(g, p.x + WL.NOVA_R + 0.9, p.y);
    p.resource = 150;
    withRandom(0.5, () => { g.castSkill("wl_nova", g.derived()); tick(g, 0.6); });
    expect(lost(far)).toBeGreaterThan(0);
  });
  it("Spearfall hits champions, uniques and bosses harder than normal monsters", () => {
    const dmg = (elite: 0 | 1, rank?: "boss") => {
      const g = arena(wl());
      const p = g.player;
      const m = place(g, p.x + 3, p.y, rank, elite);
      p.resource = 40;
      withRandom(0.5, () => { g.castSkill("wl_fall", g.derived()); tick(g, 1); });
      return lost(m);
    };
    const n = dmg(0);
    expect(dmg(1) / n).toBeGreaterThan(WL.fallVsElite() * 0.9);
    expect(dmg(0, "boss") / n).toBeGreaterThan(WL.fallVsElite() * 0.9);
  });
});

describe("v1.58 stance statuses", () => {
  const hitWith = (stanceTaps: number) => {
    const g = arena(wl(ALL, 20));
    for (let i = 0; i < stanceTaps; i++) g.cycleStance();
    const p = g.player;
    const m = place(g, p.x + 1.1, p.y);
    const m2 = place(g, p.x + 2.4, p.y + 0.4);
    p.fx = 1; p.fy = 0;
    withRandom(0.01, () => { g.castSkill("wl_jab", g.derived()); tick(g, 0.5); });
    return { g, m, m2 };
  };
  it("Fire burns", () => { const { m } = hitWith(0); expect(m.burn?.dps ?? 0).toBeGreaterThan(0); });
  it("Lightning shocks (more damage taken) and arcs", () => {
    const { m, m2 } = hitWith(1);
    expect(m.taken?.all ?? 0).toBeCloseTo(WL.SHOCK_PCT);
    expect(lost(m2)).toBeGreaterThan(0);
  });
  it("Frost chills", () => { const { m } = hitWith(2); expect(m.chillT ?? 0).toBeGreaterThan(0); });
  it("Poison stacks", () => { const { m } = hitWith(3); expect(m.poisons?.length ?? 0).toBe(1); });
});

describe("v1.58 every Wildlance skill and modifier works", () => {
  it("each skill casts in a fight and deals damage or applies its buff", () => {
    for (const id of Object.keys(ALL)) {
      const g = arena(wl());
      const p = g.player;
      const ms = [place(g, p.x + 1.1, p.y), place(g, p.x + 2.5, p.y + 0.5), place(g, p.x + 4, p.y - 0.5)];
      p.fx = 1; p.fy = 0;
      p.resource = 150;
      withRandom(0.3, () => { expect(g.castSkill(id, g.derived()), id).toBe(true); tick(g, 4.5); });
      const dealt = ms.reduce((a, m) => a + lost(m), 0);
      const w = p.wl!;
      const buffed = id === "wl_ward" ? w.ward > 0 : id === "wl_tempo" ? w.tempo > 0 : id === "wl_mark" ? w.mark > 0 : id === "wl_conv" ? true : false;
      expect(dealt > 0 || buffed, id).toBe(true);
    }
  });
  it("every modifier of every skill can be learned and the skill still casts", () => {
    for (const s of SKILLS.filter((x) => x.cls === "wildlance")) for (const mod of s.mods ?? []) {
      const g = arena(wl());
      learnMod(g, s.id, mod.id);
      const p = g.player;
      place(g, p.x + 1.1, p.y);
      place(g, p.x + 3, p.y + 0.5);
      p.fx = 1; p.fy = 0;
      p.resource = 150;
      withRandom(0.3, () => { expect(g.castSkill(s.id, g.derived()), mod.id).toBe(true); tick(g, 3); });
    }
  });
  it("the Ultimates share one cooldown", () => {
    const g = arena(wl());
    const p = g.player;
    place(g, p.x + 2, p.y);
    expect(g.castSkill("wl_tempest", g.derived())).toBe(true);
    tick(g, 0.5);
    expect(g.castSkill("wl_sky", g.derived())).toBe(false);
    expect(g.castSkill("wl_conv", g.derived())).toBe(false);
    tick(g, 6.2);
    expect(g.castSkill("wl_sky", g.derived())).toBe(true);
  });
  it("Utility buffs: Ward raises defense and resists, Tempo attack and move speed, Mark more damage taken", () => {
    const g = arena(wl());
    const p = g.player;
    const m = place(g, p.x + 2, p.y);
    const d0 = g.derived();
    g.castSkill("wl_ward", g.derived());
    tick(g, 0.4);
    g.castSkill("wl_tempo", g.derived());
    tick(g, 0.4);
    const d1 = g.derived();
    expect(d1.def).toBeGreaterThan(d0.def);
    expect(d1.res.fire).toBeGreaterThan(d0.res.fire);
    expect(d1.ias).toBeGreaterThan(d0.ias);
    expect(d1.speed).toBeGreaterThan(d0.speed);
    expect(g.castSkill("wl_mark", g.derived())).toBe(true);
    expect(p.wl!.markId).toBe(m.id);
  });
  it("Lunge dashes to a target a few tiles away and jabs it", () => {
    const g = arena(wl());
    learnMod(g, "wl_jab", "wl_jab_lunge");
    const p = g.player;
    const m = place(g, p.x + 3.6, p.y);
    const x0 = p.x;
    withRandom(0.01, () => { g.castSkill("wl_jab", g.derived()); tick(g, 1.2); });
    expect(p.x).toBeGreaterThan(x0 + 1);
    expect(lost(m)).toBeGreaterThan(0);
  });
});

describe("v1.58 loot", () => {
  it("glaives and halberds drop only for the Wildlance; everyone else's weights have no polearm entry", () => {
    for (const c of ["barbarian", "amazon", "sorceress", "wizard", "berserker"] as const) {
      expect(CLASS_DROP_WEIGHTS[c].glaive).toBeUndefined();
      expect(CLASS_DROP_WEIGHTS[c].halberd).toBeUndefined();
    }
    expect(CLASS_DROP_WEIGHTS.wildlance.glaive).toBeGreaterThan(0);
    expect(ITEM_BASES.find((b) => b.id === "glaive")!.weight).toBe(0);
    let seen = 0;
    let r = 1;
    const rng = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 20000; i++) {
      if (rollBase(rng, "barbarian").id === "glaive") throw new Error("a Barbarian found a glaive");
      if (rollBase(rng, "wildlance").id === "glaive") seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });
  it("+skill rolls on a spear she finds are mostly hers and never past her level", () => {
    const pool = skillPoolFor("spear", () => 0, "wildlance", 5);
    expect(pool.length).toBeGreaterThan(0);
    for (const id of pool) expect(skillUnlockLevel(SKILL_BY_ID[id])).toBeLessThanOrEqual(5);
    expect(pool.every((id) => SKILL_BY_ID[id].cls === "wildlance")).toBe(true);
    // a Barbarian's spear never rolls Wildlance skills
    for (let i = 0; i < 50; i++) expect(skillPoolFor("spear", Math.random, "barbarian").some((id) => SKILL_BY_ID[id].cls === "wildlance")).toBe(false);
  });
});

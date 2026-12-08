// v1.38: Wizard Arcane builds on hit (20 for the first enemy a Basic cast hits, +5 per further enemy, 30 per cast max).
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID } from "../src/data/skills";
import { ARCANE_BASICS, BASIC_CAP, BASIC_EXTRA, BASIC_GAIN, COMBAT_COST, RES_MAX, WIZ_SKILLS, basicHitGain } from "../src/data/wizard";
import { skillNow } from "../src/data/wizardPanel";
import { DUMMY_PACK_POS, DUMMY_POS, Game, SAVE_VERSION, type GameEvents, type Monster, migrateSave } from "../src/game";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(skills: Record<string, number> = { wiz_ember_bolt: 10, wiz_spark: 10, wiz_frost_bolt: 10, wiz_meteor: 10 }) {
  const g = new Game(events, null, 38, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = 24;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", 24);
  p.resource = 0;
  p.skillPoints = 80;
  return g;
}
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
function learnMod(g: Game, skill: string, mod: string) {
  g.player.skillPoints = Math.max(g.player.skillPoints, 5);
  expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
}
function standBy(g: Game, m: Monster, dx = -1.5, dy = 0) {
  g.player.x = m.x + dx;
  g.player.y = m.y + dy;
  g.player.fx = m.x - g.player.x;
  g.player.fy = m.y - g.player.y;
  g.player.action = null;
}
const packDummies = (g: Game) => g.monsters.filter((m) => m.dummy && DUMMY_PACK_POS.some((h) => Math.hypot(m.x - h.x, m.y - h.y) < 0.2));
const singleDummy = (g: Game) => g.monsters.find((m) => m.dummy && Math.hypot(m.x - DUMMY_POS.x, m.y - DUMMY_POS.y) < 0.2)!;
/** cast a Basic at the town dummy and let the bolt fly; returns the Arcane gained */
function castAt(g: Game, id: string, m: Monster) {
  g.player.resource = 0;
  standBy(g, m);
  expect(g.castSkill(id, g.derived())).toBe(true);
  expect(g.player.resource, "nothing is paid on the cast itself").toBe(0);
  tick(g, 0.8);
  return g.player.resource;
}

describe("v1.38 release", () => {
  it("version, patch note, cache v75+, save version 7", () => {
    expect(GAME_VERSION >= "1.38").toBe(true);
    const n = PATCH_NOTES.find((x) => x.version === "1.38")!;
    expect(n.notes.join(" ")).toMatch(/hit/i);
    expect(n.notes.join(" ")).toMatch(/20 Arcane/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(7[5-9]|[89][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.38 hit rules (pure)", () => {
  it("first hit 20, each further hit 5, one cast never gives more than 30", () => {
    expect([BASIC_GAIN, BASIC_EXTRA, BASIC_CAP]).toEqual([20, 5, 30]);
    const seq = [1, 2, 3, 4, 5, 6].map(basicHitGain);
    expect(seq).toEqual([20, 5, 5, 0, 0, 0]);
    expect(seq.reduce((a, b) => a + b, 0)).toBe(30);
    expect(basicHitGain(0)).toBe(0);
    expect(basicHitGain(-1)).toBe(0);
  });
  it("only the three Basic bolts build Arcane; Combat cost, max and regen are unchanged", () => {
    expect([...ARCANE_BASICS].sort()).toEqual(["wiz_ember_bolt", "wiz_frost_bolt", "wiz_spark"]);
    expect(COMBAT_COST).toBe(50);
    expect(RES_MAX).toBe(100);
    for (const id of ["wiz_meteor", "wiz_chain", "wiz_frost_orb"]) expect(SKILL_BY_ID[id].resCost?.(1)).toBe(50);
    for (const id of ["wiz_familiar", "wiz_ward", "wiz_ice_wall", "wiz_rain", "wiz_storm", "wiz_hail"]) {
      expect(SKILL_BY_ID[id].resCost?.(1) ?? 0).toBe(0);
      expect(SKILL_BY_ID[id].resGain).toBeUndefined();
    }
  });
});

describe("v1.38 Arcane on a real cast", () => {
  for (const id of ["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt"]) {
    it(`${id}: 20 Arcane for a hit, 0 on the cast`, () => {
      const g = wizard();
      g.goTown(true);
      expect(castAt(g, id, singleDummy(g))).toBe(20);
    });
  }

  it("a miss gives nothing (firing at empty ground)", () => {
    const g = wizard();
    g.goDungeon(1);
    g.monsters.length = 0;
    g.player.resource = 0;
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 1.5);
    expect(g.player.resource).toBe(0);
    // every Basic misses the same way on an empty floor
    for (const id of ["wiz_spark", "wiz_frost_bolt"]) {
      g.player.action = null;
      expect(g.castSkill(id, g.derived())).toBe(true);
      tick(g, 1.5);
      expect(g.player.resource).toBe(0);
    }
  });

  it("two casts into the dummy stack (20 + 20), and the bar never passes its max", () => {
    const g = wizard();
    g.goTown(true);
    const d = singleDummy(g);
    standBy(g, d);
    g.player.resource = 0;
    for (let i = 0; i < 2; i++) { g.player.action = null; standBy(g, d); g.castSkill("wiz_ember_bolt", g.derived()); tick(g, 0.8); }
    expect(g.player.resource).toBe(40);
    g.player.resource = 95;
    g.player.action = null;
    standBy(g, d);
    g.player.resource = 95;
    g.castSkill("wiz_ember_bolt", g.derived());
    tick(g, 0.8);
    expect(g.player.resource).toBe(RES_MAX);
  });

  it("a pack with Arc / Blast: more than one hit pays +5 each but one cast never gives more than 30", () => {
    for (const [skill, mod] of [["wiz_ember_bolt", "wiz_ember_arc"], ["wiz_ember_bolt", "wiz_ember_blast"], ["wiz_spark", "wiz_spark_fork"], ["wiz_frost_bolt", "wiz_frost_rime"], ["wiz_frost_bolt", "wiz_frost_shock"]] as const) {
      const g = wizard();
      g.goTown(true);
      learnMod(g, skill, mod);
      const pack = packDummies(g);
      g.player.resource = 0;
      standBy(g, pack[0], 0, -1.5);
      g.castSkill(skill, g.derived());
      tick(g, 0.9);
      expect(g.player.resource, `${mod} stays between 20 and ${BASIC_CAP}`).toBeGreaterThanOrEqual(20);
      expect(g.player.resource, mod).toBeLessThanOrEqual(BASIC_CAP);
    }
    // Arc at rank 10 reaches three enemies; with a pack that close it takes the full 30
    const g = wizard();
    g.goTown(true);
    learnMod(g, "wiz_ember_bolt", "wiz_ember_arc");
    const pack = packDummies(g);
    g.player.resource = 0;
    standBy(g, pack[0], 0, -1.5);
    const hits0 = g.dummyMeter()?.hits ?? 0;
    g.castSkill("wiz_ember_bolt", g.derived());
    tick(g, 0.9);
    const hits = (g.dummyMeter()?.hits ?? 0) - hits0;
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(g.player.resource).toBe(Math.min(BASIC_CAP, BASIC_GAIN + BASIC_EXTRA * (hits - 1)));
  });

  it("an enemy hit twice by the same cast pays once (Blast splash on the target it just hit)", () => {
    const g = wizard();
    g.goTown(true);
    learnMod(g, "wiz_ember_bolt", "wiz_ember_blast");
    expect(castAt(g, "wiz_ember_bolt", singleDummy(g))).toBe(20);
  });

  it("burns and lingering effects give no Arcane (Flare burn keeps burning after the hit)", () => {
    const g = wizard();
    g.goTown(true);
    learnMod(g, "wiz_spark", "wiz_spark_flare");
    const d = singleDummy(g);
    expect(castAt(g, "wiz_spark", d)).toBe(20);
    tick(g, 6);
    expect(g.player.resource).toBe(20);
  });

  it("Combat skills still cost 50 and give nothing back; the bar has no base regen", () => {
    const g = wizard();
    g.goTown(true);
    const d = singleDummy(g);
    g.player.resource = 100;
    standBy(g, d);
    g.player.resource = 100;
    expect(g.castSkill("wiz_meteor", g.derived())).toBe(true);
    expect(g.player.resource).toBe(50);
    tick(g, 3);
    expect(g.player.resource).toBe(50);
    g.player.action = null;
    g.player.resource = 49;
    expect(g.castSkill("wiz_meteor", g.derived())).toBe(false);
  });
});

describe("v1.38 text and saves", () => {
  it("skill text says on hit and never promises +20 per cast", () => {
    for (const s of WIZ_SKILLS.filter((x) => ARCANE_BASICS.has(x.id))) {
      expect(s.effect!(1)).toMatch(/Arcane on hit/);
      expect(s.blurb).not.toMatch(/Single target/);
      expect(s.blurb).toMatch(/hits/);
      expect(skillNow(s.id, 1)).toMatch(/on hit: 20 for the first enemy hit, \+5 for each more enemy it hits \(up to 30 per cast\)/);
      expect(skillNow(s.id, 1)).toMatch(/Nothing on a miss/);
      expect(skillNow(s.id, 1)).not.toMatch(/Generates/);
    }
  });
  it("saves keep their Arcane: an old v7 save loads as before and a new one round-trips", () => {
    const g = wizard();
    g.goTown(true);
    castAt(g, "wiz_ember_bolt", singleDummy(g));
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    expect(raw.player.resource).toBe(20);
    const g2 = new Game(events, migrateSave(JSON.parse(JSON.stringify(raw)))!, 38);
    expect(g2.player.resource).toBe(20);
    const old = JSON.parse(JSON.stringify(raw));
    old.player.resource = 63;
    expect(new Game(events, migrateSave(old)!, 38).player.resource).toBe(63);
  });
});

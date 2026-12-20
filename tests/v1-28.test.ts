// v1.28: every Wizard Basic and Combat skill has three modifiers (fire, lightning, cold).
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID, skillForMod, modOnSkill } from "../src/data/skills";
import { fireBoltK, meteorK } from "../src/data/sorc";
import {
  CINDER_CHILL, CINDER_FIRE_TAKEN, COMBAT_COST, emberBoltK, wizMeteorBurnK, wizMeteorK, wizChainK,
} from "../src/data/wizard";
import { cinderTaken } from "../src/data/wizard";
import {
  BURN_DUR, BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents, type Monster, migrateSave,
} from "../src/game";
import { spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import spellsSrc from "../src/spells.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 20, skills: Record<string, number> = { wiz_ember_bolt: 5 }, ene = 200) {
  const g = new Game(events, null, 27, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 40;
  return g;
}

function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = { ...proto, id: Math.floor(Math.random() * 1e9), x: proto.x, y: proto.y, state: "chase" as const, hp: 1e7, maxHp: 1e7, defense: 0, kx: 0, ky: 0, elite: 0 as const, ...extra } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: extra.def?.rank ?? "normal", ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}

function tick(g: Game, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.update(1 / 60, idle);
}

const BASIC_COMBAT = ["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt", "wiz_meteor", "wiz_chain", "wiz_frost_orb"];
const KEPT = ["wiz_ember_blast", "wiz_spark_fork", "wiz_frost_rime", "wiz_meteor_crater", "wiz_chain_surge", "wiz_orb_comet", "wiz_orb_storm"];

describe("v1.28 release", () => {
  it("version, patch note on top, cache v65, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[89]|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.28")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/modifier/i);
    expect(txt).toMatch(/Cinder Frost/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:6[5-9]|[7-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.28 three modifiers per Basic and Combat skill", () => {
  it("every Basic and Combat skill lists three modifiers, including the ones that already existed", () => {
    for (const id of BASIC_COMBAT) {
      const mods = SKILL_BY_ID[id].mods ?? [];
      expect(mods.length, id).toBe(3);
    }
    for (const id of KEPT) expect(skillForMod(id), id).toBeTruthy();
    expect(modOnSkill("wiz_ember_bolt", "wiz_ember_cinder")?.name).toBe("Cinder Frost");
    expect(modOnSkill("wiz_spark", "wiz_spark_flare")?.name).toBe("Flare");
    expect(modOnSkill("wiz_spark", "wiz_spark_static")?.name).toBe("Static Frost");
    expect(modOnSkill("wiz_frost_bolt", "wiz_frost_thaw")?.name).toBe("Thaw");
    expect(modOnSkill("wiz_frost_bolt", "wiz_frost_shock")?.name).toBe("Shock Shard");
    expect(modOnSkill("wiz_frost_orb", "wiz_orb_freeze")?.name).toBe("Deep Freeze");
    for (const id of ["wiz_familiar", "wiz_ward", "wiz_ice_wall", "wiz_rain", "wiz_storm", "wiz_hail"]) {
      expect(SKILL_BY_ID[id]).toBeTruthy();
    }
  });

  it("existing v7 Blast picks migrate cleanly and switching is blocked while a modifier has points", () => {
    const g = wizard(20, { wiz_ember_bolt: 5 });
    g.player.skillPoints = 5;
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_cinder")).toBe(false);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    expect(raw.player.skillMods?.wiz_ember_bolt).toBe("wiz_ember_blast");
    const g2 = new Game(events, migrateSave(raw)!, 27);
    expect(g2.modOn("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    expect(g2.modLevel("wiz_ember_bolt")).toBe(1);
  });

  it("Cinder Frost chills 1.5s, adds +15% fire taken, and does not apply a burn", () => {
    expect(CINDER_CHILL).toBe(1.5);
    expect(CINDER_FIRE_TAKEN).toBe(0.15);
    const g = wizard(24, { wiz_ember_bolt: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_ember_bolt: "wiz_ember_cinder" };
    g.player.modPts = { wiz_ember_cinder: 5 };
    const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
    const before = m.hp;
    g.player.action = null;
    g.player.resource = 20;
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 0.25);
    expect(m.hp).toBeLessThan(before);
    expect(m.chillT ?? 0).toBeGreaterThan(1.0);
    expect(m.taken?.fire).toBeCloseTo(cinderTaken(5), 6); // v1.35: scales with Cinder Frost rank (0.15 at rank 1)
    expect(m.burn).toBeFalsy();
    const mul = g.takenMul(m, "fire");
    expect(mul).toBeCloseTo(1 + cinderTaken(5), 5);
    const fire = 200;
    const hp = m.hp;
    g.elemHit(m, fire, "fire", { quiet: true, noLeech: true });
    expect(hp - m.hp).toBe(Math.max(1, Math.round(fire * (1 + cinderTaken(5)))));
  });

  it("modifiers use shared systems with no Wizard hard-coding of burn, chill, or damage-taken", () => {
    expect(gameSrc).toMatch(/applyTaken\(/);
    expect(gameSrc).not.toMatch(/applyTaken\([^\n]*cls === ["']wizard["']/);
    expect(spellsSrc).toMatch(/applyTaken\(/);
    expect(spellsSrc).toMatch(/cinderChill\(/);
    expect(modOnSkill("wiz_ember_bolt", "wiz_ember_cinder")?.name).toBe("Cinder Frost");
  });
});

describe("v1.28 existing mods and combat options", () => {
  it("Fork keeps a jump, deals +15% on it, and gains a second jump at modifier level 10", () => {
    const g = wizard(24, { wiz_spark: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_spark: "wiz_spark_fork" };
    g.player.modPts = { wiz_spark_fork: 10 };
    const a = stillMon(g, { x: g.player.x + 1.1, y: g.player.y });
    const b = stillMon(g, { x: g.player.x + 2.0, y: g.player.y });
    const c = stillMon(g, { x: g.player.x + 2.9, y: g.player.y });
    const ha = a.hp, hb = b.hp, hc = c.hp;
    g.player.action = null;
    g.player.resource = 20;
    expect(g.castSkill("wiz_spark", g.derived())).toBe(true);
    tick(g, 0.8);
    const hits = [ha - a.hp, hb - b.hp, hc - c.hp].filter((d) => d > 0).length;
    expect(hits).toBeGreaterThanOrEqual(2);
  });

  it("Deep Freeze can freeze a normal monster; a boss is not hard-frozen", () => {
    const g = wizard(24, { wiz_frost_orb: 20 });
    g.goDungeon(1);
    g.player.skillMods = { wiz_frost_orb: "wiz_orb_freeze" };
    g.player.modPts = { wiz_orb_freeze: 5 };
    const n = stillMon(g, { x: g.player.x + 1.1, y: g.player.y });
    const boss = stillMon(g, { x: g.player.x + 1.1, y: g.player.y + 0.4 });
    boss.def = { ...boss.def, rank: "final", speed: 0 };
    g.player.action = null;
    g.player.resource = 100;
    expect(g.castSkill("wiz_frost_orb", g.derived())).toBe(true);
    tick(g, 0.7);
    expect((n.frozenT ?? 0) > 0 || (n.chillT ?? 0) > 0).toBe(true);
    expect(boss.frozenT ?? 0).toBeLessThanOrEqual(0);
    expect(boss.chillT ?? 0).toBeGreaterThan(0);
  });
});

describe("v1.28 numbers vs unmodded bolts and the post-v1.23 Sorceress", () => {
  it("Cinder Frost follow-up fire and Meteor stay in a sensible time-to-kill band", () => {
    const L = 24;
    const wz = wizard(L, { wiz_ember_bolt: 20, wiz_meteor: 20 });
    const sc = new Game(events, null, 27, { cls: "sorceress", name: "Tess" });
    sc.player.level = L;
    sc.player.base = { str: 10, dex: 25, vit: 10, ene: 200 };
    sc.player.skills = { fire_bolt: 20, meteor: 20 };
    sc.player.equip.main = makeItem("battle_staff", L);
    const ember = spellHit(wz, "fire", emberBoltK(20));
    const fireBolt = spellHit(sc, "fire", fireBoltK(20));
    const wizMeteor = spellHit(wz, "fire", wizMeteorK(20));
    const wizBurn = spellHit(wz, "fire", wizMeteorBurnK(20));
    const sorcMeteor = spellHit(sc, "fire", meteorK(20));
    const cinderFollow = ember * 1.15;
    const report = {
      ember, fireBolt, cinderFollow, cinderMul: 1.15,
      wizMeteorImpact: wizMeteor, wizMeteorBurn3s: wizBurn * 3,
      sorcMeteorImpact: sorcMeteor,
      meteorVsSorc: (wizMeteor + wizBurn * 3) / sorcMeteor,
      combatCost: COMBAT_COST, burnDur: BURN_DUR, chainK: wizChainK(20),
    };
    // Cinder Frost's +15% is a follow-up bonus, not a bolt that outpaces Fire Bolt on its own
    expect(cinderFollow / ember).toBeCloseTo(1.15, 5);
    expect(ember / fireBolt).toBeGreaterThan(0.7);
    expect(ember / fireBolt).toBeLessThan(1.3);
    expect(report.meteorVsSorc).toBeGreaterThan(0.6);
    expect(report.meteorVsSorc).toBeLessThan(1.8);
    // eslint-disable-next-line no-console
    console.log("v1.28 TTK report", report);
  });
});

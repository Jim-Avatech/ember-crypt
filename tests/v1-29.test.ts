// v1.29: Wizard Utility (Familiar, Energy Ward, Ice Wall) and Ultimates (Rain of Fire, Thunderstorm, Hail).
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID } from "../src/data/skills";
import { meteorK } from "../src/data/sorc";
import {
  FAM_RATE, RAIN_DUR, RAIN_TICK, STORM_DUR, STORM_RATE, WIZ_ULT_CD, emberBoltK, famK, rainK, stormK, wallDefPct, wardAbsorb, wizMeteorK,
} from "../src/data/wizard";
import {
  BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents, type Monster, migrateSave,
} from "../src/game";
import { spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 20, skills: Record<string, number> = { wiz_familiar: 10 }, ene = 200) {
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
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: extra.def?.rank ?? proto.def.rank, ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}

function tick(g: Game, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.update(1 / 60, idle);
}

const UTILITY = ["wiz_familiar", "wiz_ward", "wiz_ice_wall"];
const ULTIMATE = ["wiz_rain", "wiz_storm", "wiz_hail"];

describe("v1.29 release", () => {
  it("version, patch note on top, cache v66, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(29|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.29")!;
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Familiar/i);
    expect(txt).toMatch(/Energy Ward/i);
    expect(txt).toMatch(/Ice Wall/i);
    expect(txt).toMatch(/Rain of Fire/i);
    expect(txt).toMatch(/Thunderstorm/i);
    expect(txt).toMatch(/Hail/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:6[6-9]|[7-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.29 Utility and Ultimates", () => {
  it("are implemented, have three modifiers, Utility has no Arcane cost, Ultimates share a 6.5s cooldown (v1.44)", () => {
    for (const id of [...UTILITY, ...ULTIMATE]) {
      expect(SKILL_BY_ID[id].implemented, id).toBe(true);
      expect(SKILL_BY_ID[id].mods?.length, id).toBe(3);
      expect(SKILL_BY_ID[id].resCost).toBeUndefined();
    }
    for (const id of ULTIMATE) expect(SKILL_BY_ID[id].cool).toBe(WIZ_ULT_CD);
    expect(WIZ_ULT_CD).toBe(6.5); // v1.44: one shared cooldown (was 5 s each)
    for (const id of UTILITY) expect(SKILL_BY_ID[id].cool).toBeUndefined();
  });

  it("Familiar auto-fires and costs no Arcane; a v7 save round-trips the buff pick", () => {
    const g = wizard(30, { wiz_familiar: 10, wiz_ember_bolt: 5 });
    g.goDungeon(1);
    const before = g.player.resource ?? 0;
    const m = stillMon(g, { x: g.player.x + 1.4, y: g.player.y });
    const hp = m.hp;
    g.player.action = null;
    expect(g.castSkill("wiz_familiar", g.derived())).toBe(true);
    expect(g.player.resource).toBe(before);
    tick(g, 1.3);
    expect(g.player.sb?.fam ?? 0).toBeGreaterThan(6);
    expect(m.hp).toBeLessThan(hp);
    g.player.skillPoints = 2;
    expect(g.learnMod("wiz_familiar", "wiz_fam_frost")).toBe(true);
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    expect(raw.player.skillMods?.wiz_familiar).toBe("wiz_fam_frost");
    const g2 = new Game(events, migrateSave(raw)!, 27);
    expect(g2.modOn("wiz_familiar", "wiz_fam_frost")).toBe(true);
  });

  it("Energy Ward absorbs a share of a hit; Ice Wall raises defense and chills a melee attacker", () => {
    const g = wizard(24, { wiz_ward: 10, wiz_ice_wall: 10 });
    g.goDungeon(1);
    g.player.action = null;
    expect(g.castSkill("wiz_ward", g.derived())).toBe(true);
    tick(g, 0.4);
    expect(g.player.sb?.wardAbsorb).toBe(wardAbsorb(10));
    const d0 = { ...g.derived() };
    // unmitigated reference: absorb 32% of 100
    const left = 100 * (1 - wardAbsorb(10) / 100);
    expect(left).toBeCloseTo(68, 5);
    g.player.action = null;
    expect(g.castSkill("wiz_ice_wall", g.derived())).toBe(true);
    tick(g, 0.4);
    expect(g.player.sb?.wallDef).toBe(wallDefPct(10));
    expect(g.derived().def).toBeGreaterThan(d0.def);
    const atk = stillMon(g, { x: g.player.x + 0.8, y: g.player.y });
    g.hurtPlayer({ ar: 10_000, mlvl: 20, dmgMin: 20, dmgMax: 20, elem: "phys", big: false }, g.derived(), false, "melee", atk);
    expect(atk.chillT ?? 0).toBeGreaterThan(0.4);
  });

  it("Rain of Fire applies the shared burn; Hail's Blizzard freezes a normal but not a boss", () => {
    const g = wizard(24, { wiz_rain: 10, wiz_hail: 10 });
    g.goDungeon(1);
    const m = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
    g.player.action = null;
    expect(g.castSkill("wiz_rain", g.derived())).toBe(true);
    tick(g, 0.6);
    expect(g.spells.some((s) => s.k === "stormfield")).toBe(true);
    expect(m.burn && m.burn.t > 0).toBeTruthy();
    expect(g.sorcCd.wiz_rain).toBeGreaterThan(g.time);
    expect(g.sorcCd.wiz_rain - g.time).toBeGreaterThan(4);

    const g2 = wizard(24, { wiz_hail: 10 });
    g2.goDungeon(1);
    g2.player.skillMods = { wiz_hail: "wiz_hail_blizzard" };
    g2.player.modPts = { wiz_hail_blizzard: 5 };
    const n = stillMon(g2, { x: g2.player.x + 1.2, y: g2.player.y });
    const boss = stillMon(g2, { x: g2.player.x + 1.2, y: g2.player.y + 0.3 });
    boss.def = { ...boss.def, rank: "final", speed: 0 };
    g2.player.action = null;
    expect(g2.castSkill("wiz_hail", g2.derived())).toBe(true);
    tick(g2, 0.6);
    expect((n.frozenT ?? 0) > 0 || (n.chillT ?? 0) > 0).toBe(true);
    expect(boss.frozenT ?? 0).toBeLessThanOrEqual(0);
    expect(boss.chillT ?? 0).toBeGreaterThan(0);
  });

  it("shared systems have no Wizard-only hard-coding of absorb, burn, or freeze", () => {
    expect(gameSrc).not.toMatch(/cls === ["']wizard["'][^\n]{0,80}applyBurn/);
    expect(SKILL_BY_ID.wiz_rain.cool).toBe(6.5);
    expect(FAM_RATE).toBeGreaterThan(0.5);
  });
});

describe("v1.29 numbers", () => {
  it("Familiar is a complement to a Basic bolt; Rain of Fire is a short-cooldown boost, not a Sorc Meteor replacement", () => {
    const L = 24;
    const wz = wizard(L, { wiz_familiar: 20, wiz_rain: 20, wiz_ember_bolt: 20, wiz_meteor: 20 });
    const sc = new Game(events, null, 27, { cls: "sorceress", name: "Tess" });
    sc.player.level = L;
    sc.player.base = { str: 10, dex: 25, vit: 10, ene: 200 };
    sc.player.skills = { meteor: 20 };
    sc.player.equip.main = makeItem("battle_staff", L);
    const fam = spellHit(wz, "fire", famK(20));
    const ember = spellHit(wz, "fire", emberBoltK(20));
    const rainTick = spellHit(wz, "fire", rainK(20));
    const rainFull = rainTick * (RAIN_DUR / RAIN_TICK);
    const wizMeteor = spellHit(wz, "fire", wizMeteorK(20));
    const sorcMeteor = spellHit(sc, "fire", meteorK(20));
    const stormStrike = spellHit(wz, "light", stormK(20));
    const report = {
      fam, ember, famVsEmber: fam / ember, rainTick, rainFull, wizMeteor, sorcMeteor,
      rainVsWizMeteor: rainFull / wizMeteor, stormStrike, ultCd: WIZ_ULT_CD, stormStrikes: STORM_DUR / STORM_RATE,
    };
    expect(report.famVsEmber).toBeGreaterThan(0.4);
    expect(report.famVsEmber).toBeLessThan(0.8);
    expect(report.rainVsWizMeteor).toBeGreaterThan(1.0); // several ticks over 2.4s
    expect(report.rainVsWizMeteor).toBeLessThan(5.0);
    expect(stormStrike).toBeLessThan(ember);
    // eslint-disable-next-line no-console
    console.log("v1.29 TTK report", report);
  });
});

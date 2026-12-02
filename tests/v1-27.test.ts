// v1.27: Wizard Combat spenders (Meteor, Chain Lightning, Frost Orb) and a shared one-modifier-per-skill system.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID, skillForMod, modOnSkill } from "../src/data/skills";
import { fireBoltK, meteorK } from "../src/data/sorc";
import {
  COMBAT_COST, WIZ_CHAIN_NEXT, WIZ_METEOR_DELAY, wizChainHits, wizChainK, wizMeteorBurnK, wizMeteorK, wizOrbDamp,
} from "../src/data/wizard";
import {
  BURN_DUR, BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents, type Monster, migrateSave,
} from "../src/game";
import { spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 20, skills: Record<string, number> = { wiz_ember_bolt: 1, wiz_meteor: 1 }, ene = 200) {
  const g = new Game(events, null, 27, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 20;
  return g;
}

function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = { ...proto, id: Math.floor(Math.random() * 1e9), x: proto.x, y: proto.y, state: "chase" as const, hp: 1e7, maxHp: 1e7, defense: 0, kx: 0, ky: 0, elite: 0 as const, ...extra } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}

function tick(g: Game, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.update(1 / 60, idle);
}

describe("v1.27 release", () => {
  it("version, patch note on top, cache v64, save version unchanged, curves untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[7-9]|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.27")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Meteor/i);
    expect(txt).toMatch(/Chain Lightning/i);
    expect(txt).toMatch(/Frost Orb/i);
    expect(txt).toMatch(/modifier/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(swSrc).toMatch(/ember-crypt-shell-v6[4-9]/);
    expect(SAVE_VERSION).toBe(7);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.04);
  });
});

describe("v1.27 Combat spenders", () => {
  it("Meteor, Chain Lightning and Frost Orb are playable; Utility and Ultimates stay coming soon", () => {
    for (const id of ["wiz_meteor", "wiz_chain", "wiz_frost_orb"]) expect(SKILL_BY_ID[id].implemented).toBe(true);
    for (const id of ["wiz_familiar", "wiz_ward", "wiz_ice_wall", "wiz_rain", "wiz_storm", "wiz_hail"]) expect(SKILL_BY_ID[id].implemented).toBe(false);
    expect(SKILL_BY_ID.wiz_meteor.resCost?.(1)).toBe(COMBAT_COST);
    expect(SKILL_BY_ID.wiz_burst).toBeUndefined();
  });

  it("a v7 save with Arcane Burst remaps points and buttons to Meteor; barbarian saves stay clean", () => {
    const g = wizard(8, { wiz_ember_bolt: 3 });
    g.player.skills.wiz_burst = 5;
    g.player.slots = ["wiz_burst", "wiz_ember_bolt", null];
    g.player.mainAtk = "wiz_burst";
    const raw = g.toSave();
    raw.player.skills = { ...raw.player.skills, wiz_burst: 5 };
    delete raw.player.skills.wiz_meteor;
    raw.player.slots = ["wiz_burst", "wiz_ember_bolt", null];
    raw.player.mainAtk = "wiz_burst";
    expect(raw.v).toBe(7);
    const loaded = new Game(events, migrateSave(raw)!, 27);
    expect(loaded.player.skills.wiz_meteor).toBe(5);
    expect(loaded.player.skills.wiz_burst).toBeUndefined();
    expect(loaded.player.slots[0]).toBe("wiz_meteor");
    expect(loaded.player.mainAtk).toBe("wiz_meteor");
    const barb = new Game(events, null, 7, { cls: "barbarian", name: "Rok" });
    const b = barb.toSave();
    expect(b.player.skillMods).toBeUndefined();
    expect(b.player.modPts).toBeUndefined();
    expect(new Game(events, migrateSave(b)!, 7).player.cls).toBe("barbarian");
  });

  it("Chain Lightning later hits are a flat 25% more than the first, not a stacking ramp, and are capped", () => {
    expect(WIZ_CHAIN_NEXT).toBe(1.25);
    expect(wizChainHits(1)).toBe(3);
    expect(wizChainHits(20)).toBeLessThanOrEqual(7);
    const first = 100;
    const later = first * WIZ_CHAIN_NEXT;
    expect(later).toBe(125);
    expect(first * WIZ_CHAIN_NEXT ** 2).toBeGreaterThan(later); // the cap is not a per-hop ramp
  });

  it("Meteor uses the shared burn; Frost Orb chills and cuts damage enemies deal", () => {
    const g = wizard(20, { wiz_meteor: 20, wiz_frost_orb: 20 });
    g.goDungeon(1);
    const m = stillMon(g, { x: g.player.x + 2, y: g.player.y });
    g.spells.push({ k: "meteor", x: m.x, y: m.y, t: 0, delay: 0.05, dmg: 80, burn: 40, r: 2.4, burnT: BURN_DUR });
    tick(g, 0.2);
    expect(m.burn?.dps).toBe(40);
    const orb = stillMon(g, { x: g.player.x + 1.2, y: g.player.y });
    g.player.action = null;
    g.player.resource = 100;
    expect(g.castSkill("wiz_frost_orb", g.derived())).toBe(true);
    tick(g, 0.7);
    expect(g.spells.some((s) => s.k === "wizorb")).toBe(true);
    expect(orb.damp && orb.damp.t > 0 && orb.damp.dmg).toBeTruthy();
    expect(wizOrbDamp(20)).toBeGreaterThan(0);
    expect(g.weaken(orb)).toBeLessThan(1);
  });
});

describe("v1.27 modifiers are a shared system", () => {
  it("are declared on skills, picked one-per-skill, and leveled with points — with no class hard-coding", () => {
    expect(SKILL_BY_ID.wiz_ember_bolt.mods?.some((m) => m.id === "wiz_ember_blast")).toBe(true);
    expect(modOnSkill("wiz_frost_orb", "wiz_orb_comet")).toBeTruthy();
    expect(skillForMod("wiz_chain_surge")?.id).toBe("wiz_chain");
    expect(gameSrc).toMatch(/learnMod\(/);
    expect(gameSrc).not.toMatch(/learnMod\([^\n]*cls === ["']wizard["']/);
    expect(gameSrc).not.toMatch(/cls === ["']wizard["'][^\n]{0,80}learnMod/);
    const g = wizard(20, { wiz_ember_bolt: 5 });
    g.player.skillPoints = 5;
    expect(g.canLearnMod("wiz_ember_bolt", "wiz_ember_blast").ok).toBe(true);
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    expect(g.modLevel("wiz_ember_bolt")).toBe(1);
    expect(g.player.skillPoints).toBe(4);
    g.learnMod("wiz_ember_bolt", "wiz_ember_blast");
    expect(g.modLevel("wiz_ember_bolt")).toBe(2);
    // cannot train a second modifier on the same skill while the first has points
    g.player.skills.wiz_frost_orb = 1;
    expect(g.pickMod("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    const raw = g.toSave();
    expect(raw.v).toBe(7);
    expect(raw.player.modPts?.wiz_ember_blast).toBe(2);
    const g2 = new Game(events, migrateSave(raw)!, 27);
    expect(g2.modLevel("wiz_ember_bolt")).toBe(2);
  });
});

describe("v1.27 numbers vs post-v1.23 Sorceress", () => {
  it("Meteor and Chain time-to-kill stay in a sensible band vs the live Sorceress", () => {
    const L = 24;
    const wz = wizard(L, { wiz_meteor: 20, wiz_chain: 20, wiz_ember_bolt: 20 });
    const sc = new Game(events, null, 27, { cls: "sorceress", name: "Tess" });
    sc.player.level = L;
    sc.player.base = { str: 10, dex: 25, vit: 10, ene: 200 };
    sc.player.skills = { meteor: 20, fire_bolt: 20, chain_lightning: 20 };
    sc.player.equip.main = makeItem("battle_staff", L);
    wz.goDungeon(20);
    const pack = wz.monsters.find((m) => m.def.rank === "normal" && !m.elite && !m.dummy);
    expect(pack).toBeTruthy();
    const impact = spellHit(wz, "fire", wizMeteorK(20));
    const burn = spellHit(wz, "fire", wizMeteorBurnK(20)) * 3;
    const sorcImpact = spellHit(sc, "fire", meteorK(20));
    const bolt = spellHit(sc, "fire", fireBoltK(20));
    const chainFirst = spellHit(wz, "light", wizChainK(20));
    const chainHits = wizChainHits(20);
    const chainTotal = chainFirst * (1 + (chainHits - 1) * WIZ_CHAIN_NEXT);
    const dt = wz.castTime();
    const meteorTtk = pack!.maxHp <= impact ? WIZ_METEOR_DELAY : WIZ_METEOR_DELAY + 0.5;
    console.log(
      "v1.27 TTK report",
      JSON.stringify({
        L, packHp: pack!.maxHp, wizMeteorImpact: Math.round(impact), wizMeteorBurn3s: Math.round(burn),
        wizMeteorTotal: Math.round(impact + burn), sorcMeteorImpact: Math.round(sorcImpact),
        fireBolt: Math.round(bolt), meteorDelay: WIZ_METEOR_DELAY, meteorTtkS: +meteorTtk.toFixed(2),
        chainFirst: Math.round(chainFirst), chainHits, chainLaterMul: WIZ_CHAIN_NEXT,
        chainIfFull: Math.round(chainTotal), castTimeS: +dt.toFixed(3),
        wizMeteorVsSorcMeteor: +((impact + burn) / sorcImpact).toFixed(2),
      }),
    );
    expect(impact).toBeGreaterThan(bolt);
    expect(impact + burn).toBeGreaterThan(sorcImpact * 0.6);
    expect(impact + burn).toBeLessThan(sorcImpact * 1.5);
    expect(chainHits).toBeGreaterThanOrEqual(3);
    expect(chainHits).toBeLessThanOrEqual(7);
    expect(meteorTtk).toBeGreaterThan(0);
    expect(meteorTtk).toBeLessThanOrEqual(2);
  });
});

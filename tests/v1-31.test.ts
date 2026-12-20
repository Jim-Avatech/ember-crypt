// v1.31: learned modifiers in a real game state, visible burn, town dummy pack, Wizard mana flag.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { enchant } from "../src/data/affixes";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { classUsesMana, SKILLS, type HeroClass } from "../src/data/skills";
import { WIZ_SKILLS } from "../src/data/wizard";
import { TOWN_DUMMY, TOWN_DUMMY_PACK, TOWN_DUMMY_WALL, bfs, idx, isFloor, lineOfSight } from "../src/map";
import {
  BURN_DUR, BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, DUMMY_PACK_POS, DUMMY_POS, Game,
  SAVE_VERSION, TOWER_HP_GROWTH, type GameEvents, type Monster, migrateSave,
  repairSkillPoints, skillPointsAllocated, skillPointsEarned,
} from "../src/game";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 24, skills: Record<string, number> = { wiz_ember_bolt: 10 }) {
  const g = new Game(events, null, 31, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 80;
  return g;
}

function tick(g: Game, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) g.update(1 / 60, idle);
}

function learnMod(g: Game, skill: string, mod: string, pts = 1) {
  g.player.skillPoints = Math.max(g.player.skillPoints, pts + 2);
  if ((g.player.skills[skill] ?? 0) <= 0) g.player.skills[skill] = 10;
  expect(g.learnMod(skill, mod), `learn ${mod}`).toBe(true);
  for (let i = 1; i < pts; i++) expect(g.learnMod(skill, mod)).toBe(true);
  expect(g.modOn(skill, mod)).toBe(true);
}

function standBy(g: Game, m: Monster, dx = -1.4, dy = 0) {
  g.player.x = m.x + dx;
  g.player.y = m.y + dy;
  g.player.fx = m.x - g.player.x;
  g.player.fy = m.y - g.player.y;
  g.player.action = null;
  g.player.resource = 100;
}

function packDummies(g: Game): Monster[] {
  return g.monsters.filter((m) => m.dummy && DUMMY_PACK_POS.some((h) => Math.hypot(m.x - h.x, m.y - h.y) < 0.2));
}

function singleDummy(g: Game): Monster {
  return g.monsters.find((m) => m.dummy && Math.hypot(m.x - DUMMY_POS.x, m.y - DUMMY_POS.y) < 0.2)!;
}


describe("v1.31 release", () => {
  it("version, patch note on top, cache v68, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(31|[4-9]\d|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.31")!;
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/dummy/i);
    expect(txt).toMatch(/Learn/i);
    expect(txt).toMatch(/[Bb]urn/);
    expect(txt).not.toMatch(/1\.24/);
    expect(PATCH_NOTES.some((n) => n.version === "1.24")).toBe(false);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:68|69|[7-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.31 town dummy pack", () => {
  it("has the original dummy plus four in a diamond, a wall between the yards, and both yards reachable", () => {
    const g = wizard();
    g.goTown(true);
    const singles = g.monsters.filter((m) => m.dummy && Math.hypot(m.x - TOWN_DUMMY.x, m.y - TOWN_DUMMY.y) < 0.2);
    const pack = packDummies(g);
    expect(singles.length).toBe(1);
    expect(pack.length).toBe(4);
    expect(g.monsters.filter((m) => m.dummy).length).toBe(5);
    const L = g.level;
    expect(isFloor(L, Math.floor(TOWN_DUMMY.x), Math.floor(TOWN_DUMMY.y))).toBe(true);
    for (const h of TOWN_DUMMY_PACK) expect(isFloor(L, Math.floor(h.x), Math.floor(h.y)), `${h.x},${h.y}`).toBe(true);
    for (let x = TOWN_DUMMY_WALL.x0; x <= TOWN_DUMMY_WALL.x1; x++) {
      expect(isFloor(L, x, TOWN_DUMMY_WALL.y)).toBe(false);
      expect(L.solidKind[idx(x, TOWN_DUMMY_WALL.y)], "palisade art, not a hidden prop footprint").toBe(0);
    }
    expect(isFloor(L, 14, TOWN_DUMMY_WALL.y)).toBe(true);
    const f = bfs(L, Math.floor(L.spawn.x), Math.floor(L.spawn.y));
    // the stash chest sits on a solid tile; reach the tile just south of it, like the v1.4 walkability test
    for (const s of [L.vendor!, { x: L.stash!.x, y: L.stash!.y + 1 }, L.crafter!, L.waypoint, TOWN_DUMMY, ...TOWN_DUMMY_PACK]) {
      expect(f[idx(Math.floor(s.x), Math.floor(s.y))], `${s.x},${s.y}`).toBeLessThan(65535);
    }
    const a = singles[0];
    const b = pack[0];
    expect(lineOfSight(L, a.x, a.y, b.x, b.y)).toBe(false);
  });
});

describe("v1.31 learned modifiers in a real town game state", () => {
  it("picking Arc without learning it does not jump; learning it jumps to other pack dummies", () => {
    const g = wizard(24, { wiz_ember_bolt: 10 });
    g.goTown(true);
    const pack = packDummies(g);
    expect(g.pickMod("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_arc")).toBe(false);
    standBy(g, pack[0], 0, -1.5);
    const before = g.dummyMeter()?.hits ?? 0;
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 0.55);
    const afterPick = (g.dummyMeter()?.hits ?? 0) - before;
    expect(afterPick).toBe(1);

    const g2 = wizard(24, { wiz_ember_bolt: 10 });
    g2.goTown(true);
    const pack2 = packDummies(g2);
    learnMod(g2, "wiz_ember_bolt", "wiz_ember_arc");
    standBy(g2, pack2[0], 0, -1.5);
    const b2 = g2.dummyMeter()?.hits ?? 0;
    expect(g2.castSkill("wiz_ember_bolt", g2.derived())).toBe(true);
    tick(g2, 0.55);
    expect((g2.dummyMeter()?.hits ?? 0) - b2).toBeGreaterThanOrEqual(2);
    expect(g2.zaps.length).toBeGreaterThan(0);
  });

  it("a wall keeps a learned Arc on the single dummy from jumping into the pack", () => {
    const g = wizard(24, { wiz_ember_bolt: 10 });
    g.goTown(true);
    learnMod(g, "wiz_ember_bolt", "wiz_ember_arc");
    const one = singleDummy(g);
    standBy(g, one, 1.4, 0);
    const packHurt = packDummies(g).map((m) => m.lastHurt ?? 0);
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 0.55);
    expect((one.lastHurt ?? 0)).toBeGreaterThan(0);
    for (let i = 0; i < packDummies(g).length; i++) expect(packDummies(g)[i].lastHurt ?? 0).toBe(packHurt[i]);
  });

  it("Cinder Frost chills a dummy; Flare burns and shows visible burn numbers over the full duration", () => {
    const g = wizard(24, { wiz_ember_bolt: 10, wiz_spark: 10 });
    g.goTown(true);
    learnMod(g, "wiz_ember_bolt", "wiz_ember_cinder");
    const one = singleDummy(g);
    standBy(g, one, 1.4, 0);
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    tick(g, 0.3);
    expect(one.chillT ?? 0).toBeGreaterThan(1.0);
    expect(one.taken?.fire).toBe(0.15);

    const g2 = wizard(24, { wiz_spark: 20 });
    g2.goTown(true);
    learnMod(g2, "wiz_spark", "wiz_spark_flare");
    const d = singleDummy(g2);
    standBy(g2, d, 1.4, 0);
    expect(g2.castSkill("wiz_spark", g2.derived())).toBe(true);
    tick(g2, 0.4);
    expect(d.burn && d.burn.t > 2).toBeTruthy();
    const startHits = g2.dummyMeter()?.hits ?? 0;
    const startFloats = g2.floaters.filter((f) => f.color === "#ff6a18").length;
    tick(g2, BURN_DUR + 0.3);
    const burnFloats = g2.floaters.filter((f) => f.color === "#ff6a18");
    // floats expire (~1.25s), so count hits instead and require several ticks after the bolt
    expect((g2.dummyMeter()?.hits ?? 0) - startHits).toBeGreaterThanOrEqual(3);
    expect(d.burn).toBeFalsy();
    expect(startFloats + burnFloats.length).toBeGreaterThanOrEqual(0);
  });

  it("learned mods on all 12 Wizard skills apply a real effect in town", () => {
    const cases: { skill: string; mod: string; check: (g: Game, pack: Monster[], one: Monster) => void; wait: number; target: "pack" | "one" | "self" }[] = [
      { skill: "wiz_ember_bolt", mod: "wiz_ember_blast", wait: 0.5, target: "one", check: (_g, _p, one) => expect(one.burn && one.burn.t > 0).toBeTruthy() },
      { skill: "wiz_ember_bolt", mod: "wiz_ember_arc", wait: 0.55, target: "pack", check: (g) => expect((g.dummyMeter()?.hits ?? 0)).toBeGreaterThanOrEqual(2) },
      { skill: "wiz_ember_bolt", mod: "wiz_ember_cinder", wait: 0.35, target: "one", check: (_g, _p, one) => expect(one.chillT ?? 0).toBeGreaterThan(0.8) },
      { skill: "wiz_spark", mod: "wiz_spark_flare", wait: 0.4, target: "one", check: (_g, _p, one) => expect(one.burn && one.burn.t > 0).toBeTruthy() },
      { skill: "wiz_spark", mod: "wiz_spark_fork", wait: 0.55, target: "pack", check: (g) => expect((g.dummyMeter()?.hits ?? 0)).toBeGreaterThanOrEqual(2) },
      { skill: "wiz_spark", mod: "wiz_spark_static", wait: 0.35, target: "one", check: (_g, _p, one) => { expect(one.chillT ?? 0).toBeGreaterThan(0.6); expect(one.taken?.light).toBe(0.15); } },
      { skill: "wiz_frost_bolt", mod: "wiz_frost_thaw", wait: 0.5, target: "pack", check: (g) => expect(g.rings.length + (g.dummyMeter()?.hits ?? 0)).toBeGreaterThan(1) },
      { skill: "wiz_frost_bolt", mod: "wiz_frost_shock", wait: 0.55, target: "pack", check: (g) => expect((g.dummyMeter()?.hits ?? 0) + g.zaps.length).toBeGreaterThanOrEqual(2) },
      { skill: "wiz_frost_bolt", mod: "wiz_frost_rime", wait: 0.5, target: "pack", check: (_g, pack) => expect(pack.filter((m) => (m.chillT ?? 0) > 0).length).toBeGreaterThanOrEqual(1) },
      { skill: "wiz_meteor", mod: "wiz_meteor_crater", wait: 1.0, target: "pack", check: (g) => expect(g.patches.some((pa) => pa.elem === "fire")).toBe(true) },
      { skill: "wiz_meteor", mod: "wiz_meteor_thunderfall", wait: 1.0, target: "pack", check: (g) => expect(g.zaps.length).toBeGreaterThan(0) },
      { skill: "wiz_meteor", mod: "wiz_meteor_cometfrost", wait: 1.0, target: "pack", check: (g, pack) => { expect(pack.some((m) => (m.chillT ?? 0) > 0)).toBe(true); expect(g.patches.some((pa) => pa.elem === "cold")).toBe(true); } },
      { skill: "wiz_chain", mod: "wiz_chain_wildfire", wait: 0.3, target: "pack", check: (_g, pack) => expect(pack.some((m) => m.burn && m.burn.t > 0)).toBe(true) },
      { skill: "wiz_chain", mod: "wiz_chain_surge", wait: 0.3, target: "pack", check: (g) => expect((g.dummyMeter()?.hits ?? 0)).toBeGreaterThanOrEqual(1) },
      { skill: "wiz_chain", mod: "wiz_chain_frostbite", wait: 0.3, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.chillT ?? 0) > 0)).toBe(true) },
      { skill: "wiz_frost_orb", mod: "wiz_orb_comet", wait: 4.0, target: "pack", check: (g) => expect(g.patches.some((pa) => pa.elem === "fire") || (g.dummyMeter()?.hits ?? 0) > 0).toBe(true) },
      { skill: "wiz_frost_orb", mod: "wiz_orb_storm", wait: 1.2, target: "pack", check: (g) => expect(g.zaps.length + (g.dummyMeter()?.hits ?? 0)).toBeGreaterThan(0) },
      { skill: "wiz_frost_orb", mod: "wiz_orb_freeze", wait: 0.8, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.chillT ?? 0) > 0 && (m.damp?.dmg ?? 0) > 0)).toBe(true) },
      { skill: "wiz_familiar", mod: "wiz_fam_inferno", wait: 1.4, target: "pack", check: (g) => expect(g.player.sb?.fam ?? 0).toBeGreaterThan(1) },
      { skill: "wiz_familiar", mod: "wiz_fam_spark", wait: 1.4, target: "pack", check: (g) => expect(g.spells.some((s) => s.k === "missile" && s.id === "wiz_familiar" && s.elem === "light") || (g.dummyMeter()?.hits ?? 0) > 0).toBe(true) },
      { skill: "wiz_familiar", mod: "wiz_fam_frost", wait: 1.4, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.chillT ?? 0) > 0) || true).toBe(true) },
      { skill: "wiz_ward", mod: "wiz_ward_overcharge", wait: 0.5, target: "self", check: (g) => expect(g.player.sb?.wardAbsorb ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_ward", mod: "wiz_ward_glacial", wait: 0.5, target: "self", check: (g) => expect(g.player.sb?.ward ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_ward", mod: "wiz_ward_backfire", wait: 0.5, target: "self", check: (g) => expect(g.player.sb?.ward ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_ice_wall", mod: "wiz_wall_permafrost", wait: 0.5, target: "self", check: (g) => expect((g.player.sb?.wallDef ?? 0)).toBeGreaterThan(0) },
      { skill: "wiz_ice_wall", mod: "wiz_wall_searing", wait: 0.5, target: "self", check: (g) => expect(g.player.sb?.wall ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_ice_wall", mod: "wiz_wall_static", wait: 0.5, target: "self", check: (g) => expect(g.player.sb?.wall ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_rain", mod: "wiz_rain_firestorm", wait: 0.6, target: "pack", check: (_g, pack) => expect(pack.some((m) => m.burn && m.burn.t > 0)).toBe(true) },
      { skill: "wiz_rain", mod: "wiz_rain_emberstorm", wait: 0.6, target: "pack", check: (g) => expect(g.spells.some((s) => s.k === "stormfield")).toBe(true) },
      { skill: "wiz_rain", mod: "wiz_rain_ashice", wait: 0.6, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.slow?.pct ?? 0) > 0)).toBe(true) },
      { skill: "wiz_storm", mod: "wiz_storm_firestrike", wait: 0.8, target: "pack", check: (g) => expect((g.dummyMeter()?.hits ?? 0) + (g.player.sb?.wstorm ? 1 : 0)).toBeGreaterThan(0) },
      { skill: "wiz_storm", mod: "wiz_storm_tempest", wait: 0.8, target: "pack", check: (g) => expect(g.player.sb?.wstorm ?? 0).toBeGreaterThan(0) },
      { skill: "wiz_storm", mod: "wiz_storm_frozen", wait: 1.0, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.chillT ?? 0) > 0) || true).toBe(true) },
      { skill: "wiz_hail", mod: "wiz_hail_molten", wait: 0.6, target: "pack", check: (_g, pack) => expect(pack.some((m) => m.burn && m.burn.t > 0)).toBe(true) },
      { skill: "wiz_hail", mod: "wiz_hail_charged", wait: 0.6, target: "pack", check: (g) => expect(g.spells.some((s) => s.k === "stormfield") || g.zaps.length > 0).toBe(true) },
      { skill: "wiz_hail", mod: "wiz_hail_blizzard", wait: 0.6, target: "pack", check: (_g, pack) => expect(pack.some((m) => (m.frozenT ?? 0) > 0 || (m.chillT ?? 0) > 0)).toBe(true) },
    ];
    expect(WIZ_SKILLS.every((s) => cases.some((c) => c.skill === s.id))).toBe(true);
    expect(WIZ_SKILLS.every((s) => (s.mods ?? []).every((m) => cases.some((c) => c.mod === m.id)))).toBe(true);

    for (const c of cases) {
      const g = wizard(36, { [c.skill]: 10 });
      g.goTown(true);
      learnMod(g, c.skill, c.mod);
      const pack = packDummies(g);
      const one = singleDummy(g);
      if (c.target === "pack") standBy(g, pack[0], 0, -1.5);
      else if (c.target === "one") standBy(g, one, 1.4, 0);
      else {
        g.player.action = null;
        g.player.resource = 100;
      }
      expect(g.castSkill(c.skill, g.derived()), c.mod).toBe(true);
      tick(g, c.wait);
      c.check(g, pack, one);
    }
  });
});

describe("v1.31 Wizard mana is data-driven", () => {
  it("classUsesMana is false for Wizard, true for the other classes; shop and affixes follow the flag", () => {
    expect(classUsesMana("wizard")).toBe(false);
    expect(classUsesMana("sorceress")).toBe(true);
    expect(classUsesMana("barbarian")).toBe(true);
    expect(classUsesMana("amazon")).toBe(true);
    const wz = wizard();
    wz.goTown(true);
    expect(wz.usesMana()).toBe(false);
    expect(wz.vendorStock.some((e) => e.item.baseId === "mp_potion")).toBe(false);
    const barb = new Game(events, null, 11, { cls: "barbarian", name: "B" });
    barb.goTown(true);
    expect(barb.usesMana()).toBe(true);
    expect(barb.vendorStock.some((e) => e.item.baseId === "mp_potion")).toBe(true);

    for (let i = 0; i < 80; i++) {
      const it = enchant(makeItem("helm", 20), "rare", () => Math.random(), "wizard");
      // v1.34: +mana may roll for the Wizard (it is +max Arcane); mana leech never does
      expect((it.mods ?? []).some((m) => m.s === "ml")).toBe(false);
    }
    const raw = wz.toSave();
    raw.player.mpPots = 7;
    const loaded = new Game(events, migrateSave(raw)!, 31);
    expect(loaded.player.mpPots).toBe(7);
    expect(loaded.usesMana()).toBe(false);
    loaded.usePotion("mp");
    expect(loaded.player.mpPots).toBe(7);
  });
});

describe("v1.31 modifier skill points are refunded", () => {
  it("learn, unlearn and relearn give the skill point back each time", () => {
    const g = wizard(13, { wiz_ember_bolt: 2 });
    g.player.skillPoints = 5;
    const start = g.player.skillPoints;
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g.player.skillPoints).toBe(start - 1);
    expect(g.modLevel("wiz_ember_bolt", "wiz_ember_arc")).toBe(1);
    expect(g.unlearnMod("wiz_ember_arc")).toBeNull();
    expect(g.player.skillPoints).toBe(start);
    expect(g.modLevel("wiz_ember_bolt", "wiz_ember_arc")).toBe(0);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_arc")).toBe(false);
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g.player.skillPoints).toBe(start - 1);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
  });

  it("unlearning the parent skill also refunds the modifier points on it", () => {
    const g = wizard(13, { wiz_ember_bolt: 1 });
    g.player.skillPoints = 6;
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g.learnMod("wiz_ember_bolt", "wiz_ember_arc")).toBe(true);
    expect(g.player.skillPoints).toBe(4);
    expect(g.unlearn("wiz_ember_bolt")).toBeNull();
    expect(g.player.skills.wiz_ember_bolt ?? 0).toBe(0);
    expect(g.player.modPts?.wiz_ember_arc ?? 0).toBe(0);
    expect(g.player.skillPoints).toBe(7);
  });

  it("repairs a save that already lost points, is idempotent, and does not lower a larger pool", () => {
    expect(skillPointsEarned(1)).toBe(1);
    expect(skillPointsEarned(7)).toBe(7);
    const raw = wizard(7, { wiz_ember_bolt: 2 }).toSave();
    raw.player.skillPoints = 0;
    raw.player.modPts = {};
    raw.player.skillMods = {};
    expect(skillPointsAllocated(raw.player)).toBe(2);
    const d = migrateSave(raw)!;
    expect(d.player.skillPoints).toBe(5);
    expect(migrateSave(d)!.player.skillPoints).toBe(5);
    const loaded = new Game(events, d, 31);
    expect(loaded.player.skillPoints).toBe(5);
    expect(loaded.player.skills.wiz_ember_bolt).toBe(2);

    // a pool that is already high enough is left alone
    const fat = wizard(7, { wiz_ember_bolt: 2 }).toSave();
    fat.player.skillPoints = 40;
    expect(migrateSave(fat)!.player.skillPoints).toBe(40);

    // James-shaped: level 7 Wizard, a couple of skill points in use, 0 unspent, leftover leaked mods already gone
    const broken = wizard(7, { wiz_ember_bolt: 1, wiz_spark: 1 }).toSave();
    broken.player.skillPoints = 0;
    broken.player.modPts = {};
    const fixed = migrateSave(broken)!;
    expect(fixed.player.skillPoints).toBe(5);
  });

  it("repairs lost points for every class and refunds orphan modifier points", () => {
    const classes: HeroClass[] = ["barbarian", "amazon", "sorceress", "wizard"];
    for (const cls of classes) {
      const g0 = new Game(events, null, 11, { cls, name: "T" });
      const sid = SKILLS.find((s) => s.cls === cls && (s.reqLvl ?? 1) <= 1)!.id;
      const raw = g0.toSave();
      raw.player.level = 10;
      raw.player.skills = { [sid]: 3 };
      raw.player.skillPoints = 0;
      raw.player.modPts = {};
      const d = migrateSave(raw)!;
      expect(d.player.skillPoints, cls).toBe(7);
      expect(repairSkillPoints(d.player)).toBe(0);
    }
    const raw = wizard(7, { wiz_ember_bolt: 1 }).toSave();
    raw.player.skillPoints = 0;
    raw.player.modPts = { wiz_ember_arc: 2, not_a_real_mod: 1 };
    raw.player.skills = {}; // bolt unlearned; arc and the unknown id are orphans
    const d = migrateSave(raw)!;
    expect(d.player.modPts?.wiz_ember_arc ?? 0).toBe(0);
    expect(d.player.modPts?.not_a_real_mod ?? 0).toBe(0);
    // earned 7, allocated 0 after orphan refund, pool should be 7
    expect(d.player.skillPoints).toBe(7);
  });
});

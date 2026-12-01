// v1.25: Wizard class shell — a new caster, separate from the live Sorceress. Basic bolts build Arcane;
// Combat spenders spend it. Existing heroes and the v1.23 Sorceress numbers stay untouched.
import { describe, expect, it } from "vitest";
import { classesFor, skillPoolFor } from "../src/data/affixes";
import { CLASS_DROP_WEIGHTS, CLASS_WEAPON_BASES, makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { fireBoltK, fireMastery, iceBoltK } from "../src/data/sorc";
import { CLASS_TABS, CLASS_NAME, HERO_CLASSES, SKILL_BY_ID, TREE_FIT, treeFitsBase } from "../src/data/skills";
import { BASIC_GAIN, BURST_COST, COMBAT_COST, RES_MAX, RES_NAME, WIZ_METEOR_DELAY, WIZ_METEOR_R, WIZ_SKILLS, emberBoltK, sparkK, frostBoltK, wizMeteorK } from "../src/data/wizard";
import { CLASS_WEAPONS, Game, SAVE_VERSION, type GameEvents, migrateSave } from "../src/game";
import { spellDps, spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function wizard(level = 1, skills: Record<string, number> = { wiz_ember_bolt: 1 }, ene = 200) {
  const g = new Game(events, null, 25, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 0;
  return g;
}

function sorc(level: number, skills: Record<string, number>, ene = 200) {
  const g = new Game(events, null, 25, { cls: "sorceress", name: "Tess" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  return g;
}

function finishCast(g: Game, frames = 40) {
  for (let i = 0; i < frames; i++) g.update(1 / 60, idle);
}

describe("v1.25 release", () => {
  it("version, patch note on top, cache v62+, save version unchanged", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[5-9]|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.25")!;
    expect(note.title).toMatch(/Wizard/i);
    expect(note.notes.join(" ")).toMatch(/Arcane/);
    expect(note.notes.join(" ")).toMatch(/bolts/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(62|6[3-9]|[7-9][0-9])/);
    expect(SAVE_VERSION).toBe(7);
  });
});

describe("v1.25 Wizard shell", () => {
  it("is a new selectable class, not a Sorceress replacement", () => {
    expect(HERO_CLASSES).toContain("wizard");
    expect(HERO_CLASSES).toContain("sorceress");
    expect(CLASS_NAME.wizard).toBe("Wizard");
    expect(CLASS_TABS.wizard).toEqual(["wbasic", "wcombat", "wutility", "wultimate"]);
    expect(CLASS_TABS.sorceress).toEqual(["fire", "cold", "lightning", "basic"]);
    const g = wizard();
    expect(g.player.cls).toBe("wizard");
    expect(g.player.equip.main?.baseId).toBe("battle_staff");
    expect(g.player.bag.some((e) => e.item.baseId === "wand")).toBe(true);
    expect(g.player.mpPots).toBe(0);
    expect(g.hasResourceBar()).toBe(true);
    expect(g.resourceName()).toBe(RES_NAME);
    expect(g.resourceMax()).toBe(RES_MAX);
    expect(g.player.resource).toBe(0);
    const s = new Game(events, null, 26, { cls: "sorceress", name: "Tess" });
    expect(s.hasResourceBar()).toBe(false);
    expect(s.player.mpPots).toBe(3);
  });

  it("shares staves, wands and orbs; +skills roll on fitting items including helms and amulets", () => {
    expect(CLASS_WEAPONS.wizard).toEqual(["battle_staff", "wand"]);
    expect(CLASS_WEAPON_BASES.wizard).toEqual(["battle_staff", "wand"]);
    expect(CLASS_DROP_WEIGHTS.wizard.orb).toBeGreaterThan(CLASS_DROP_WEIGHTS.barbarian.orb);
    for (const id of ["battle_staff", "wand", "orb"]) {
      expect(treeFitsBase("wbasic", id)).toBe(true);
      expect(classesFor(id)).toEqual(["sorceress", "wizard"]);
    }
    const pool = skillPoolFor("battle_staff", () => 0.99);
    expect(pool).toContain("wiz_ember_bolt");
    expect(pool).toContain("fire_bolt");
    expect(skillPoolFor("helm", () => 0, "wizard").some((id) => SKILL_BY_ID[id].cls === "wizard")).toBe(true);
    expect(skillPoolFor("amulet", () => 0, "wizard").some((id) => SKILL_BY_ID[id].cls === "wizard")).toBe(true);
    expect(TREE_FIT.wbasic.slots).toEqual(["helm", "amulet"]);
  });

  it("the four-tier tree has three skills each; Basic is playable", () => {
    const byTab = (t: string) => WIZ_SKILLS.filter((s) => s.tab === t);
    expect(byTab("wbasic").map((s) => s.id)).toEqual(["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt"]);
    expect(byTab("wbasic").every((s) => s.implemented)).toBe(true);
    expect(SKILL_BY_ID.wiz_meteor.implemented).toBe(true);
    expect(SKILL_BY_ID.wiz_meteor.resCost?.(1)).toBe(COMBAT_COST);
    expect(BURST_COST).toBe(COMBAT_COST);
    expect(["wiz_familiar", "wiz_ward", "wiz_ice_wall", "wiz_rain", "wiz_storm", "wiz_hail"].every((id) => SKILL_BY_ID[id] && !SKILL_BY_ID[id].implemented)).toBe(true);
  });

  it("Arcane is build-and-spend: basics generate it, Burst spends it, it does not regen, mana potions do not fill it", () => {
    const g = wizard(10, { wiz_ember_bolt: 5, wiz_meteor: 5 });
    g.goDungeon(1);
    const p = g.player;
    expect(p.resource).toBe(0);
    expect(g.castSkill("wiz_meteor", g.derived())).toBe(false);
    expect(p.resource).toBe(0);
    expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
    finishCast(g);
    expect(p.resource).toBe(BASIC_GAIN);
    for (let i = 0; i < 4; i++) {
      p.action = null;
      expect(g.castSkill("wiz_ember_bolt", g.derived())).toBe(true);
      finishCast(g);
    }
    expect(p.resource).toBe(RES_MAX);
    const manaBefore = p.mana;
    p.action = null;
    expect(g.castSkill("wiz_meteor", g.derived())).toBe(true);
    finishCast(g);
    expect(p.resource).toBe(RES_MAX - BURST_COST);
    expect(p.mana).toBe(manaBefore);
    // no passive regen
    const held = p.resource;
    for (let i = 0; i < 180; i++) g.update(1 / 60, idle);
    expect(p.resource).toBe(held);
    // a mana potion does not fill Arcane
    p.mpPots = 1;
    p.mana = 0;
    g.usePotion("mp");
    expect(p.resource).toBe(held);
  });

  it("existing heroes and a v7 save stay valid; Wizard resource is optional", () => {
    const barb = new Game(events, null, 7, { cls: "barbarian", name: "Rok" });
    const raw = barb.toSave();
    expect(raw.v).toBe(7);
    expect(raw.player.cls).toBe("barbarian");
    expect(raw.player.resource).toBeUndefined();
    const loaded = new Game(events, migrateSave(raw)!, 7);
    expect(loaded.player.cls).toBe("barbarian");
    expect(loaded.hasResourceBar()).toBe(false);
    expect(loaded.player.resource).toBe(0);
    const w = wizard(8, { wiz_ember_bolt: 5 });
    w.player.resource = 40;
    const wr = w.toSave();
    expect(wr.v).toBe(7);
    expect(wr.player.resource).toBe(40);
    const w2 = new Game(events, migrateSave(wr)!, 25);
    expect(w2.player.cls).toBe("wizard");
    expect(w2.player.resource).toBe(40);
    expect(w2.player.level).toBe(8);
  });
});

describe("v1.25 Wizard numbers vs post-v1.23 Sorceress", () => {
  it("Ember Bolt matches Fire Bolt (no mastery); pack time-to-kill is in a sensible band", () => {
    expect(emberBoltK(1)).toBeCloseTo(fireBoltK(1), 8);
    expect(emberBoltK(20)).toBeCloseTo(fireBoltK(20), 8);
    expect(frostBoltK(10)).toBeCloseTo(iceBoltK(10), 8);
    const L = 20;
    const wz = wizard(L, { wiz_ember_bolt: 20, wiz_spark: 20, wiz_frost_bolt: 20, wiz_meteor: 20 }, 200);
    const sc = sorc(L, { fire_bolt: 20 }, 200);
    const ember = spellHit(wz, "fire", emberBoltK(20));
    const fire = spellHit(sc, "fire", fireBoltK(20));
    expect(ember).toBeCloseTo(fire, 0);
    // a mid-level Sorceress with Fire Mastery 20 pulls ahead, as intended for this shell (no Wizard mastery yet)
    const scM = sorc(L, { fire_bolt: 20, fire_mastery: 20 }, 200);
    const fireM = spellHit(scM, "fire", fireBoltK(20));
    expect(fireM / ember).toBeCloseTo(1 + fireMastery(20) / 100, 2);

    wz.goDungeon(20);
    const pack = wz.monsters.find((m) => m.def.rank === "normal" && !m.minion);
    expect(pack).toBeTruthy();
    const dt = wz.castTime();
    const emberHits = Math.ceil((pack!.maxHp + 0.01) / ember);
    const meteor = spellHit(wz, "fire", wizMeteorK(20));
    const spark = spellHit(wz, "light", sparkK(20));
    // three bolts (fill 60 Arcane) + one Meteor (50) vs four Fire Bolts
    const cycleDmg = ember * 3 + meteor;
    const cycleTtk = 3 * dt + WIZ_METEOR_DELAY;
    const fourBoltsTtk = Math.ceil((pack!.maxHp + 0.01) / fire) * dt;
    const packTtkEmber = emberHits * dt;
    // eslint-disable-next-line no-console
    console.log(
      "v1.25 TTK report",
      JSON.stringify({
        L,
        ene: 200,
        staff: true,
        baseSpell: Math.round(wz.spellBaseParts().total),
        emberBolt: Math.round(ember),
        spark: Math.round(spark),
        frostBolt: Math.round(spellHit(wz, "cold", frostBoltK(20))),
        meteor: Math.round(meteor),
        meteorR: WIZ_METEOR_R,
        fireBolt: Math.round(fire),
        fireBoltWithMastery20: Math.round(fireM),
        packHp: pack!.maxHp,
        emberHits,
        packTtkEmberS: +packTtkEmber.toFixed(2),
        fireBoltTtkS: +fourBoltsTtk.toFixed(2),
        cycle3boltsPlusMeteorDmg: Math.round(cycleDmg),
        cycleTtkS: +cycleTtk.toFixed(2),
        castTimeS: +dt.toFixed(3),
        sparkVsEmber: +(spark / ember).toFixed(2),
      }),
    );
    expect(emberHits).toBeGreaterThanOrEqual(1);
    expect(packTtkEmber).toBeGreaterThan(0);
    // without mastery, Ember Bolt TTK matches Fire Bolt
    expect(packTtkEmber).toBeCloseTo(fourBoltsTtk, 5);
    // the spend cycle is at least as fast as bolt-only on a single pack member (Meteor is bigger than a bolt)
    expect(cycleDmg / cycleTtk).toBeGreaterThan(ember / dt * 0.9);
    expect(spellDps(wz, "wiz_ember_bolt")).toBeCloseTo(ember / dt, 0);
  });
});

// v1.32: Wizard-only level gating (Ultimates at 18). Other classes unchanged.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import {
  CLASS_SKILL_GATES, SKILL_BY_ID, SKILLS, classUsesMana, modUnlockLevel, skillUnlockLevel, treeUnlockLevel,
  type HeroClass,
} from "../src/data/skills";
import { WIZ_SKILLS } from "../src/data/wizard";
import {
  BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents, migrateSave,
} from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import uiSrc from "../src/ui.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

function wizard(level = 1, skills: Record<string, number> = {}) {
  const g = new Game(events, null, 32, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", Math.max(1, level));
  p.resource = 100;
  p.skillPoints = 80;
  return g;
}

describe("v1.32 release", () => {
  it("version, patch note on top, cache v69, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(32|[4-9]\d|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.32");
    expect(note).toBeTruthy();
    const txt = note!.notes.join(" ");
    expect(txt).toMatch(/Basic at 1/i);
    expect(txt).toMatch(/Combat at 6/i);
    expect(txt).toMatch(/Utility at 12/i);
    expect(txt).toMatch(/Ultimates at 18/i);
    expect(txt).toMatch(/24 \/ 30 \/ 36/);
    expect(txt).toMatch(/keep them|already have points/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(PATCH_NOTES.some((n) => n.version === "1.24")).toBe(false);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:69|[7-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.32 gating is a class-data option, Wizard only", () => {
  it("only the Wizard has skill gates; other classes have no tree or modifier gates and the same required levels", () => {
    expect(Object.keys(CLASS_SKILL_GATES).sort()).toEqual(["berserker", "wildlance", "wizard"]); // v1.39: the Berserker opens like the Wizard; v1.58: the Wildlance too
    expect(CLASS_SKILL_GATES.barbarian).toBeUndefined();
    expect(CLASS_SKILL_GATES.amazon).toBeUndefined();
    expect(CLASS_SKILL_GATES.sorceress).toBeUndefined();
    for (const cls of ["barbarian", "amazon", "sorceress"] as HeroClass[]) {
      for (const s of SKILLS.filter((x) => x.cls === cls)) {
        expect(treeUnlockLevel(cls, s.tab)).toBe(0);
        expect(skillUnlockLevel(s)).toBe(s.reqLvl);
      }
    }
    expect(SKILL_BY_ID.bash.reqLvl).toBe(1);
    expect(SKILL_BY_ID.frenzy.reqLvl).toBe(24);
    expect(SKILL_BY_ID.whirlwind.reqLvl).toBe(30);
    expect(SKILL_BY_ID.magic_arrow.reqLvl).toBe(1);
    expect(SKILL_BY_ID.valkyrie.reqLvl).toBe(30);
    expect(SKILL_BY_ID.fire_bolt.reqLvl).toBe(1);
    expect(SKILL_BY_ID.blizzard?.reqLvl ?? SKILL_BY_ID.frozen_orb.reqLvl).toBeGreaterThanOrEqual(1);
    // a level-1 Barbarian can still learn Bash; a level-23 Barbarian still cannot learn Frenzy
    const barb = new Game(events, null, 11, { cls: "barbarian", name: "B" });
    barb.player.skillPoints = 5;
    expect(barb.canLearn("bash").ok).toBe(true);
    barb.player.level = 23;
    barb.player.skills = { bash: 1, double_swing: 1, double_throw: 1 };
    expect(barb.canLearn("frenzy").ok).toBe(false);
    expect(barb.canLearn("frenzy").why).toMatch(/24/);
    barb.player.level = 24;
    expect(barb.canLearn("frenzy").ok).toBe(true);
    // no wizard-only hard-coding in the learn path
    expect(gameSrc).not.toMatch(/canLearn\([^\n]*cls === ["']wizard["']/);
    expect(gameSrc).not.toMatch(/cls === ["']wizard["'][^\n]{0,80}skillUnlockLevel/);
    expect(classUsesMana("wizard")).toBe(false);
  });

  it("the UI shows unlock levels on locked trees, skills and modifiers", () => {
    expect(uiSrc).toMatch(/treeUnlockLevel/);
    expect(uiSrc).toMatch(/skillUnlockLevel/);
    expect(uiSrc).toMatch(/modUnlockLevel/);
    expect(uiSrc).toMatch(/stab-lvl/);
    expect(uiSrc).toMatch(/Lv \$\{need\}/);
    expect(uiSrc).toMatch(/Lv \$\{unlock\}/);
    expect(uiSrc).toMatch(/Lv \$\{mNeed\}/);
  });
});

describe("v1.32 Wizard unlock table", () => {
  const byTab = (tab: string) => WIZ_SKILLS.filter((s) => s.tab === tab);

  it("Basic 1, Combat 6, Utility 12, Ultimates 18; same-element mods at skill+6, then +6, then +6", () => {
    expect(treeUnlockLevel("wizard", "wbasic")).toBe(1);
    expect(treeUnlockLevel("wizard", "wcombat")).toBe(6);
    expect(treeUnlockLevel("wizard", "wutility")).toBe(12);
    expect(treeUnlockLevel("wizard", "wultimate")).toBe(18);
    for (const s of byTab("wbasic")) expect(skillUnlockLevel(s)).toBe(1);
    for (const s of byTab("wcombat")) expect(skillUnlockLevel(s)).toBe(6);
    for (const s of byTab("wutility")) expect(skillUnlockLevel(s)).toBe(12);
    for (const s of byTab("wultimate")) expect(skillUnlockLevel(s)).toBe(18);

    const g = CLASS_SKILL_GATES.wizard!.modExtra!;
    const cycle = g.cycle ?? ["fire", "light", "cold"];
    const expectSkill = (id: string, skillAt: number) => {
      const s = WIZ_SKILLS.find((x) => x.id === id)!;
      expect(s.elem, id).toBeTruthy();
      for (const m of s.mods ?? []) {
        const start = cycle.indexOf(s.elem!);
        const mine = cycle.indexOf(m.elem!);
        const off = (mine - start + cycle.length) % cycle.length;
        expect(modUnlockLevel(s, m.id), `${id} ${m.id}`).toBe(skillAt + g.after + off * g.step);
      }
    };
    for (const id of ["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt"]) expectSkill(id, 1);
    for (const id of ["wiz_meteor", "wiz_chain", "wiz_frost_orb"]) expectSkill(id, 6);
    for (const id of ["wiz_familiar", "wiz_ward", "wiz_ice_wall"]) expectSkill(id, 12);
    for (const id of ["wiz_rain", "wiz_storm", "wiz_hail"]) expectSkill(id, 18);
    // same-element first, then the fire → lightning → cold cycle
    const bolt = WIZ_SKILLS.find((s) => s.id === "wiz_ember_bolt")!;
    expect(modUnlockLevel(bolt, "wiz_ember_blast")).toBe(7);
    expect(modUnlockLevel(bolt, "wiz_ember_arc")).toBe(13);
    expect(modUnlockLevel(bolt, "wiz_ember_cinder")).toBe(19);
    const spark = WIZ_SKILLS.find((s) => s.id === "wiz_spark")!;
    expect(modUnlockLevel(spark, "wiz_spark_fork")).toBe(7);
    expect(modUnlockLevel(spark, "wiz_spark_static")).toBe(13);
    expect(modUnlockLevel(spark, "wiz_spark_flare")).toBe(19);
    const frost = WIZ_SKILLS.find((s) => s.id === "wiz_frost_bolt")!;
    expect(modUnlockLevel(frost, "wiz_frost_rime")).toBe(7);
    expect(modUnlockLevel(frost, "wiz_frost_thaw")).toBe(13);
    expect(modUnlockLevel(frost, "wiz_frost_shock")).toBe(19);
    const rain = WIZ_SKILLS.find((s) => s.id === "wiz_rain")!;
    expect(modUnlockLevel(rain, "wiz_rain_firestorm")).toBe(24);
    expect(modUnlockLevel(rain, "wiz_rain_emberstorm")).toBe(30);
    expect(modUnlockLevel(rain, "wiz_rain_ashice")).toBe(36);
  });

  it("a new Wizard can learn Basic at 1, Combat at 6, Utility at 12 and Ultimates at 18, not sooner", () => {
    const cases: [number, string, boolean][] = [
      [1, "wiz_ember_bolt", true],
      [1, "wiz_meteor", false],
      [5, "wiz_meteor", false],
      [6, "wiz_meteor", true],
      [6, "wiz_chain", true],
      [6, "wiz_familiar", false],
      [11, "wiz_ward", false],
      [12, "wiz_familiar", true],
      [12, "wiz_ice_wall", true],
      [12, "wiz_rain", false],
      [17, "wiz_hail", false],
      [18, "wiz_rain", true],
      [18, "wiz_storm", true],
      [18, "wiz_hail", true],
    ];
    for (const [lvl, id, ok] of cases) {
      const g = wizard(lvl);
      expect(g.canLearn(id).ok, `${id} at ${lvl}`).toBe(ok);
      if (!ok) expect(g.canLearn(id).why, `${id} at ${lvl}`).toMatch(/Requires level/);
      if (ok) expect(g.learn(id)).toBe(true);
    }
  });

  it("modifiers do not unlock when the skill is learned; same-element is first at skill+6", () => {
    const g = wizard(1, { wiz_ember_bolt: 1 });
    expect(g.canLearnMod("wiz_ember_bolt", "wiz_ember_blast").ok).toBe(false);
    expect(g.canLearnMod("wiz_ember_bolt", "wiz_ember_blast").why).toMatch(/Requires level 7/);
    expect(g.canLearnMod("wiz_ember_bolt", "wiz_ember_arc").why).toMatch(/Requires level 13/);
    expect(g.canLearnMod("wiz_ember_bolt", "wiz_ember_cinder").why).toMatch(/Requires level 19/);

    const g7 = wizard(7, { wiz_ember_bolt: 1, wiz_spark: 1, wiz_frost_bolt: 1 });
    expect(g7.learnMod("wiz_ember_bolt", "wiz_ember_blast")).toBe(true);
    expect(g7.canLearnMod("wiz_ember_bolt", "wiz_ember_arc").ok).toBe(false);
    expect(g7.canLearnMod("wiz_spark", "wiz_spark_fork").ok).toBe(true);
    expect(g7.canLearnMod("wiz_spark", "wiz_spark_flare").ok).toBe(false);
    expect(g7.canLearnMod("wiz_frost_bolt", "wiz_frost_rime").ok).toBe(true);
    expect(g7.canLearnMod("wiz_frost_bolt", "wiz_frost_thaw").ok).toBe(false);

    const g13 = wizard(13, { wiz_ember_bolt: 1 });
    expect(g13.canLearnMod("wiz_ember_bolt", "wiz_ember_arc").ok).toBe(true);
    expect(g13.canLearnMod("wiz_ember_bolt", "wiz_ember_cinder").ok).toBe(false);

    const g12 = wizard(12, { wiz_meteor: 1, wiz_chain: 1 });
    expect(g12.canLearnMod("wiz_meteor", "wiz_meteor_crater").ok).toBe(true);
    expect(g12.canLearnMod("wiz_meteor", "wiz_meteor_thunderfall").ok).toBe(false);
    expect(g12.canLearnMod("wiz_chain", "wiz_chain_surge").ok).toBe(true);
    expect(g12.canLearnMod("wiz_chain", "wiz_chain_wildfire").ok).toBe(false);

    const g19 = wizard(19, { wiz_ember_bolt: 1 });
    expect(g19.canLearnMod("wiz_ember_bolt", "wiz_ember_cinder").ok).toBe(true);

    const g18 = wizard(18, { wiz_rain: 1 });
    expect(g18.canLearnMod("wiz_rain", "wiz_rain_firestorm").ok).toBe(false);
    expect(g18.canLearnMod("wiz_rain", "wiz_rain_firestorm").why).toMatch(/Requires level 24/);
    const g24 = wizard(24, { wiz_rain: 1 });
    expect(g24.canLearnMod("wiz_rain", "wiz_rain_firestorm").ok).toBe(true);
    expect(g24.canLearnMod("wiz_rain", "wiz_rain_emberstorm").ok).toBe(false);
    expect(g24.canLearnMod("wiz_rain", "wiz_rain_emberstorm").why).toMatch(/Requires level 30/);
    expect(g24.canLearnMod("wiz_rain", "wiz_rain_ashice").why).toMatch(/Requires level 36/);
    const g30 = wizard(30, { wiz_rain: 1 });
    expect(g30.canLearnMod("wiz_rain", "wiz_rain_emberstorm").ok).toBe(true);
    expect(g30.canLearnMod("wiz_rain", "wiz_rain_ashice").ok).toBe(false);
    const g36 = wizard(36, { wiz_rain: 1 });
    expect(g36.canLearnMod("wiz_rain", "wiz_rain_ashice").ok).toBe(true);
  });
});

describe("v1.32 existing saves are grandfathered", () => {
  it("keeps points already spent in a now-locked skill or modifier, still lets you use them, and blocks only new points", () => {
    // a pre-1.32 level 7 Wizard who already put points into Rain and a late modifier
    const raw = wizard(7, { wiz_ember_bolt: 2, wiz_rain: 3 }).toSave();
    raw.player.modPts = { wiz_rain_ashice: 2, wiz_ember_cinder: 1 };
    raw.player.skillMods = { wiz_rain: "wiz_rain_ashice", wiz_ember_bolt: "wiz_ember_cinder" };
    raw.player.skillPoints = 1;
    raw.player.slots = ["wiz_rain", "wiz_ember_bolt", null];
    const d = migrateSave(raw)!;
    expect(d.player.skills.wiz_rain).toBe(3);
    expect(d.player.modPts?.wiz_rain_ashice).toBe(2);
    expect(d.player.modPts?.wiz_ember_cinder).toBe(1);
    const g = new Game(events, d, 32);
    expect(g.player.skills.wiz_rain).toBe(3);
    expect(g.modOn("wiz_rain", "wiz_rain_ashice")).toBe(true);
    expect(g.modOn("wiz_ember_bolt", "wiz_ember_cinder")).toBe(true);
    expect(g.canLearn("wiz_rain").ok).toBe(false);
    expect(g.canLearn("wiz_rain").why).toMatch(/Requires level 18/);
    expect(g.canLearnMod("wiz_rain", "wiz_rain_ashice").ok).toBe(false);
    expect(g.canLearnMod("wiz_rain", "wiz_rain_ashice").why).toMatch(/Requires level 36/);
    // still usable in combat (channel the skill; resource/cost not required for ultimates)
    g.goTown(true);
    g.player.action = null;
    expect(g.castSkill("wiz_rain", g.derived())).toBe(true);
    // a respec still refunds
    expect(g.unlearn("wiz_rain")).toBeNull();
    expect(g.player.skills.wiz_rain ?? 0).toBe(2);
    expect(g.player.skillPoints).toBeGreaterThanOrEqual(2);
  });

  it("does not refund locked investments on load, and a second load is a no-op", () => {
    const raw = wizard(7, { wiz_familiar: 4, wiz_rain: 2 }).toSave();
    raw.player.modPts = { wiz_fam_frost: 3 };
    raw.player.skillMods = { wiz_familiar: "wiz_fam_frost" };
    raw.player.skillPoints = 0;
    const once = migrateSave(raw)!;
    const twice = migrateSave(JSON.parse(JSON.stringify(once)))!;
    expect(once.player.skills).toEqual({ wiz_familiar: 4, wiz_rain: 2 });
    expect(once.player.modPts).toEqual({ wiz_fam_frost: 3 });
    expect(twice.player.skills).toEqual(once.player.skills);
    expect(twice.player.modPts).toEqual(once.player.modPts);
  });
});

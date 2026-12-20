// v1.33: Wizard-only skill panel (display). Other classes and skill values unchanged.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID, SKILLS, type HeroClass } from "../src/data/skills";
import { WIZ_SKILLS, wizMeteorBurnK, wizMeteorK } from "../src/data/wizard";
import {
  ELEM_WORD, ORB_STORM_EVERY, craterBurnT, craterRadius, modNext, modNow, modsInUnlockOrder, pct, skillNext, skillNow,
} from "../src/data/wizardPanel";
import {
  BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, Game, SAVE_VERSION, TOWER_HP_GROWTH,
  type GameEvents,
} from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import spellsSrc from "../src/spells.ts?raw";
import uiSrc from "../src/ui.ts?raw";
import { makeItem } from "../src/data/items";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

function wizard(level = 14, skills: Record<string, number> = { wiz_meteor: 6, wiz_chain: 3 }) {
  const g = new Game(events, null, 33, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", Math.max(1, level));
  p.resource = 100;
  p.skillPoints = 20;
  p.gold = 10000;
  return g;
}

describe("v1.33 release", () => {
  it("version, patch note on top, cache v70, save version unchanged, curves untouched, no v1.24", () => {
    expect(GAME_VERSION).toMatch(/^1\.(33|3[4-9]|[4-9]\d)/);
    const txt = PATCH_NOTES.find((n) => n.version === "1.33")!.notes.join(" ");
    expect(txt).toMatch(/Wizard/i);
    expect(txt).toMatch(/tabs/i);
    expect(txt).toMatch(/modifier/i);
    expect(txt).toMatch(/Other classes keep/i);
    expect(txt).toMatch(/unchanged/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(PATCH_NOTES.some((n) => n.version === "1.24")).toBe(false);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:70|7[1-9]|[89]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });

  it("does not change skill combat behavior or values", () => {
    expect(gameSrc).not.toMatch(/v1\.33/);
    expect(spellsSrc).not.toMatch(/v1\.33/);
    expect(wizMeteorK(6)).toBeCloseTo(3.936, 5);
    expect(wizMeteorBurnK(6)).toBeCloseTo(0.792, 5);
  });
});

describe("v1.33 Wizard panel is display-only and Wizard-only", () => {
  it("the new panel markup is gated to the Wizard; other classes still use the tree grid", () => {
    // v1.39: the tiered panel follows the class's gates (Wizard and Berserker); classic classes have none
    expect(uiSrc).toMatch(/if \(CLASS_SKILL_GATES\[p\.cls\]\?\.modExtra\) return this\.wizardSkillsHtml\(\)/);
    expect(uiSrc).toMatch(/class="wpanel"/);
    expect(uiSrc).toMatch(/data-act="selmod"/);
    expect(uiSrc).toMatch(/class="wtree /);
    expect(uiSrc).toMatch(/class="ico"/);
    // the original tree remains in skillsHtml for everyone else
    const skillsHtml = uiSrc.slice(uiSrc.indexOf("private skillsHtml()"), uiSrc.indexOf("private wizardSkillsHtml()"));
    expect(skillsHtml).toMatch(/sgrid/);
    expect(skillsHtml).toMatch(/snode/);
    expect(skillsHtml).not.toMatch(/class="wpanel"/);
  });

  it("modifiers are listed in unlock order", () => {
    const chain = modsInUnlockOrder(SKILL_BY_ID.wiz_chain);
    expect(chain.map((m) => m.id)).toEqual(["wiz_chain_surge", "wiz_chain_frostbite", "wiz_chain_wildfire"]);
    const orb = modsInUnlockOrder(SKILL_BY_ID.wiz_frost_orb);
    expect(orb.map((m) => m.id)).toEqual(["wiz_orb_freeze", "wiz_orb_comet", "wiz_orb_storm"]);
    const rain = modsInUnlockOrder(SKILL_BY_ID.wiz_rain);
    expect(rain.map((m) => m.id)).toEqual(["wiz_rain_firestorm", "wiz_rain_emberstorm", "wiz_rain_ashice"]);
    const storm = modsInUnlockOrder(SKILL_BY_ID.wiz_storm);
    expect(storm.map((m) => m.id)).toEqual(["wiz_storm_tempest", "wiz_storm_frozen", "wiz_storm_firestrike"]);
    expect(ELEM_WORD.fire).toBe("Fire");
  });
});

describe("v1.33 damage copy uses real formulas", () => {
  it("Meteor at rank 6 / 7 matches k(level) × 100, rounded, and burn is DPS × 3s", () => {
    expect(pct(wizMeteorK(6))).toBe(394);
    expect(pct(wizMeteorBurnK(6) * 3)).toBe(238);
    const now = skillNow("wiz_meteor", 6);
    expect(now).toMatch(/Hits for 394% base damage/);
    expect(now).toMatch(/Adds 238% burning damage over 3 seconds/);
    expect(skillNext("wiz_meteor", 6)).toBe("Next level: Impact 394% → 434%. Burn 238% → 259%");
  });

  it("Crater at rank 2 uses the real radius and longer burn; next rank is two-decimal radius", () => {
    expect(craterRadius(2)).toBeCloseTo(2.856, 5);
    expect(craterBurnT(2)).toBeCloseTo(3.3, 5);
    const now = modNow("wiz_meteor_crater", 2, 6);
    expect(now).toMatch(/radius of 2\.86/);
    expect(now).toMatch(/3\.3 seconds/);
    expect(now).toMatch(/261% burning/);
    expect(modNext("wiz_meteor_crater", 2, 6)).toMatch(/2\.86 → 2\.90/);
    expect(modNext("wiz_meteor_crater", 2, 6)).toMatch(/3\.3s → 3\.5s/);
    expect(modNext("wiz_meteor_crater", 2, 6)).toMatch(/261% → 273%/);
  });

  it("Rain of Fire at level 1 shows per-wave damage and burn; next level scales both", () => {
    const now = skillNow("wiz_rain", 1);
    expect(now).toMatch(/Each wave hits for 148% base damage \(6 waves/);
    expect(now).toMatch(/Adds 37% burning damage over 3 seconds each wave/);
    expect(skillNext("wiz_rain", 1)).toMatch(/Per wave 148% → 179%/);
    expect(skillNext("wiz_rain", 1)).toMatch(/Burn 37% → 45%/);
  });

  it("Frost Orb Storm interval shrinks with rank in the panel (0.45s at rank 1) and combat reads it", () => {
    expect(ORB_STORM_EVERY).toBe(0.45);
    expect(modNow("wiz_orb_storm", 1, 6)).toMatch(/every 0\.45s/);
    expect(modNow("wiz_orb_storm", 10, 6)).toMatch(/every 0\.36s/);
    expect(modNext("wiz_orb_storm", 1, 6)).toMatch(/zap interval 0\.45s → 0\.44s/);
    expect(spellsSrc).toMatch(/zapEvery \?\? 0\.45/);
  });

  it("covers every Wizard skill and modifier with a description", () => {
    for (const s of WIZ_SKILLS) {
      expect(skillNow(s.id, 1).length, s.id).toBeGreaterThan(10);
      for (const m of s.mods ?? []) expect(modNow(m.id, 1, 1).length, m.id).toBeGreaterThan(8);
    }
    expect(SKILLS.filter((s) => s.cls === "wizard").map((s) => s.id).sort()).toEqual(WIZ_SKILLS.map((s) => s.id).sort());
  });
});

describe("v1.33 learn and remove still use the existing skill-point rules", () => {
  it("learning and unlearning a modifier refunds the point (panel will call the same APIs)", () => {
    const g = wizard(14, { wiz_meteor: 6 });
    const before = g.player.skillPoints;
    expect(g.learnMod("wiz_meteor", "wiz_meteor_crater")).toBe(true);
    expect(g.player.skillPoints).toBe(before - 1);
    expect(g.modOn("wiz_meteor", "wiz_meteor_crater")).toBe(true);
    expect(g.unlearnMod("wiz_meteor_crater")).toBeNull();
    expect(g.player.skillPoints).toBe(before);
    expect(g.modLevel("wiz_meteor", "wiz_meteor_crater")).toBe(0);
  });

  it("other classes are unchanged: a Barbarian still learns Bash on the existing tree", () => {
    const barb = new Game(events, null, 11, { cls: "barbarian", name: "B" });
    barb.player.skillPoints = 5;
    expect(barb.canLearn("bash").ok).toBe(true);
    expect(SKILL_BY_ID.bash.cls).toBe("barbarian");
    for (const cls of ["barbarian", "amazon", "sorceress"] as HeroClass[]) {
      expect(SKILLS.some((s) => s.cls === cls)).toBe(true);
    }
  });
});

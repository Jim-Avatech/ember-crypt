// v1.59: trim Wildlance AoE vs champions; short labels on HUD skill buttons when the full name is cut off.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { SKILLS, SKILL_BTN_SHORT, SKILL_BY_ID, skillBtnName } from "../src/data/skills";
import { aoeVsElite } from "../src/data/wildlance";
import { BAL } from "../src/balance";

import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";

describe("v1.59 release", () => {
  it("version, patch note, cache v96+, save version unchanged (8)", () => {
    // v1.60 moved the top note and the cache on; the v1.59 note stays in the list
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.59);
    const note = PATCH_NOTES.find((n) => n.version === "1.59")!;
    expect(note.title.toLowerCase()).toMatch(/wildlance|skill/);
    expect(note.notes.join(" ")).toMatch(/Tempest/);
    expect(note.notes.join(" ")).toMatch(/tooltip|skill tree/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:9[6-9]))/);
    expect(SAVE_VERSION).toBe(8);
    expect(PATCH_NOTES.some((n) => n.version === "1.59")).toBe(true);
    expect(PATCH_NOTES.some((n) => n.version === "1.58")).toBe(true);
  });
});

describe("v1.59 short labels on skill buttons", () => {
  it("HUD buttons use skillBtnName; the skill tree and tooltips still use the full name", () => {
    expect(uiSrc).toMatch(/skillBtnName\(s\)/);
    expect(uiSrc).toMatch(/aria-label", s\.name/);
    // skill tree / tooltip still print s.name (not skillBtnName) on the skill title
    expect(uiSrc).toMatch(/class="sn">\$\{esc\(s\.name\)\}/);
    expect(uiSrc).toMatch(/class="iname">\$\{s\.glyph\} \$\{esc\(s\.name\)\}/);
  });
  it("every shortened button label is shorter than the full name, and every clipped name has one", () => {
    // Names whose 8.5px system-ui width on the 54px button label was measured over 54px (Chromium, 852x393 HUD).
    const clipped = [
      "bzk_hammer", "bzk_wrath", "bzk_stomp",
      "wl_conv", "wl_tempest", "wl_ward", "wl_nova", "wl_lance", "wl_skewer", "wl_mark",
      "immolation_arrow", "exploding_arrow", "freezing_arrow", "guided_arrow",
      "lightning_strike", "lightning_fury", "lightning_bolt", "charged_strike",
      "poison_javelin", "plague_javelin",
      "battle_command", "double_throw", "double_swing",
      "chain_lightning", "wiz_chain", "thunder_storm", "wiz_storm",
      "chilling_armor", "frozen_armor",
    ];
    for (const id of clipped) {
      const s = SKILL_BY_ID[id];
      expect(s, id).toBeTruthy();
      expect(SKILL_BTN_SHORT[id], id).toBeTruthy();
      expect(skillBtnName(s).length).toBeLessThan(s.name.length);
      expect(skillBtnName(s)).not.toBe(s.name);
    }
    // example James asked for
    expect(skillBtnName("wl_tempest")).toBe("Tempest");
    expect(SKILL_BY_ID.wl_tempest.name).toBe("Tempest of Spears");
    // no short on a name that already fits
    expect(skillBtnName("wl_fall")).toBe("Spearfall");
    expect(SKILL_BTN_SHORT.wl_fall).toBeUndefined();
    // every entry in the map points at a real skill
    for (const id of Object.keys(SKILL_BTN_SHORT)) {
      expect(SKILL_BY_ID[id], id).toBeTruthy();
    }
  });
  it("active skills keep their full names for the tree", () => {
    expect(SKILLS.find((s) => s.id === "bzk_hammer")!.name).toBe("Hammer of the Ancients");
    expect(SKILLS.find((s) => s.id === "wl_conv")!.name).toBe("Primal Convergence");
  });
});

describe("v1.59 Wildlance AoE trim (Nova vs elites)", () => {
  it("Sweep, Resonant Nova / Mega Slam and Tempest hit champions, uniques and bosses for less than a full hit; trash is unchanged", () => {
    expect(BAL.wlAoeElite).toBeLessThan(1);
    expect(BAL.wlAoeElite).toBeGreaterThan(0.5);
    expect(aoeVsElite()).toBe(BAL.wlAoeElite);
  });
});

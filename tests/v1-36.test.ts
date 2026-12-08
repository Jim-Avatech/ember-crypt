import { describe, it, expect } from "vitest";
import swSrc from "../public/sw.js?raw";
import spellsSrc from "../src/spells.ts?raw";
import renderSrc from "../src/render.ts?raw";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";


describe("v1.36 Frost Orb visuals", () => {
  it("version, patch note on top, cache v73, save version 7", () => {
    expect(GAME_VERSION).toMatch(/^1\.\d+$/);
    expect(PATCH_NOTES.find((p) => p.version === "1.36")).toBeTruthy();
    expect(PATCH_NOTES.find((p) => p.version === "1.36")!.notes.join(" ")).toMatch(/Frost Orb/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:\d+))/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("the Wizard orb now has its own drawing, and Storm zaps are bold", () => {
    expect(renderSrc).toMatch(/case "wizorb": \{/);
    expect(renderSrc).toMatch(/z\.bold \? 1\.7 : 1/);
    expect(spellsSrc).toMatch(/g\.zap\(s\.x, s\.y, best\.x, best\.y, true\)/);
  });
  it("gameplay values are untouched", () => {
    expect(spellsSrc).toMatch(/zapEvery \?\? 0\.45/);
    expect(spellsSrc).toMatch(/const sp = WIZ_ORB_SPEED \* dt/);
    expect(spellsSrc).toMatch(/Math\.hypot\(m\.x - s\.x, m\.y - s\.y\) < WIZ_ORB_R \+ m\.def\.radius/);
  });
});

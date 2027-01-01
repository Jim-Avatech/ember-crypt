// v1.76 chunky Wildlance slams + a small Hammer bump
import { describe, expect, it } from "vitest";
import * as WL from "../src/data/wildlance";
import * as BZ from "../src/data/berserker";
import { SKILL_BY_ID } from "../src/data/skills";
import { PATCH_NOTES } from "../src/data/patchNotes";
// @ts-ignore node types are not in this project
import { readFileSync } from "node:fs";

describe("v1.76", () => {
  it("Spearfall hits harder: 210% + 35 per rank", () => {
    expect(WL.fallDmg(1)).toBe(210);
    expect(WL.fallDmg(20)).toBe(210 + 35 * 19);
  });
  it("Resonant Nova and Splitting Lance base damage unchanged", () => {
    expect(WL.novaDmg(1)).toBe(220); expect(WL.novaDmg(11)).toBe(670);
    expect(WL.lanceDmg(1)).toBe(100);
  });
  it("slam charge: x1 at 40 Surge, grows with the bar", () => {
    expect(WL.slamCharge(1)).toBe(1);
    expect(WL.slamCharge(3)).toBeCloseTo(1.6, 6);
    expect(WL.slamCharge(3.75)).toBeCloseTo(1.825, 6);
    expect(3.75 * WL.slamCharge(3.75)).toBeCloseTo(6.84, 2);
  });
  it("Skybreak and Mega Slam text shows the charged multipliers; Overcharge keeps the plain one", () => {
    const mod = (sk: string, id: string) => SKILL_BY_ID[sk].mods!.find((m) => m.id === id)!;
    expect(mod("wl_fall", "wl_fall_sky").effect!(1, 1)).toContain("150 = ×6.84");
    expect(mod("wl_nova", "wl_nova_mega").effect!(1, 1)).toContain("120 = ×4.8");
    expect(mod("wl_lance", "wl_lance_over").effect!(1, 1)).toContain("150 = ×3.75");
  });
  it("Hammer: small bump only (250% + 61 per rank, elite multiplier unchanged)", () => {
    expect(BZ.hammerDmg(1)).toBe(250);
    expect(BZ.hammerDmg(20)).toBe(250 + 61 * 19);
    expect(BZ.hammerDmg(24) / (220 + 56 * 23)).toBeLessThan(1.1);
    expect(BZ.hammerVsElite()).toBe(3);
  });
  it("Whirlwind, Leap and the basics are unchanged", () => {
    expect(BZ.bzLeapDmg(1)).toBe(100); expect(BZ.bzFrenzyDmg(1)).toBe(35); expect(BZ.bzBashDmg(1)).toBe(140);
    expect(WL.jabDmg(1)).toBe(50); expect(WL.sweepDmg(1)).toBe(90); expect(WL.skewerDmg(1)).toBe(80);
  });
  it("version, patch note and SW cache", () => {
    const n = PATCH_NOTES.findIndex((p) => p.version === "1.76");
    expect(n).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[n].date).toBe("2026-12-31");
    const sw = readFileSync("public/sw.js", "utf8");
    expect(sw).toMatch(/ember-crypt-shell-v1\d\d/);
  });
});

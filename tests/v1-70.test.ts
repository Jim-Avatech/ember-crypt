import { describe, it, expect } from "vitest";
import { PATCH_NOTES, GAME_VERSION } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import * as BZ from "../src/data/berserker";
import swSrc from "../public/sw.js?raw";
describe("v1.70 release", () => {
  it("version 1.70, dated plain patch note, cache v107, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.7);
    const n = PATCH_NOTES.find((x) => x.version === "1.70")!;
    expect(n.date).toBe("2026-12-11");
    const t = n.notes.join(" ");
    for (const w of [/Bash/, /Whirlwind/, /Earthquake/, /Chain Blades/, /Frenzy and Leap/, /saves are safe/i]) expect(t).toMatch(w);
    expect(PATCH_NOTES.find((x) => x.version === "1.69")!.notes.join(" ")).toMatch(/Jab's Flurry/);
    expect(PATCH_NOTES.map((x) => x.version).join(" ")).not.toMatch(/Flurry Jab/);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(107);
    expect(SAVE_VERSION).toBe(8);
  });
  it("Earthquake and Chain Blades ignore attack speed; Whirlwind seeks 7 tiles", () => {
    expect(BZ.QUAKE_TICK).toBe(1);
    expect(BZ.BZ_WW_SEEK).toBe(7);
  });
});

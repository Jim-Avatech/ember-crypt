// v1.66: every player screen on the game-UI kit (the ?kit=2 mock made permanent).
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import heroesSrc from "../src/heroes.ts?raw";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore node types are not in tsconfig
import { readFileSync } from "node:fs";
const cssSrc: string = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

const kitCss = cssSrc.slice(cssSrc.indexOf("/* ===== v1.66"));
const rules = (css: string) => css.split("\n").filter((l) => l.trim() && !l.startsWith("/*"));

describe("v1.66 release", () => {
  it("version 1.66 or newer, dated patch note in plain words, cache v103 or newer, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.66);
    const n = PATCH_NOTES.find((x) => x.version === "1.66")!;
    expect(n.date).toBe("2026-12-09");
    const t = n.notes.join(" ");
    expect(t).toMatch(/Character/);
    expect(t).toMatch(/Skills/);
    expect(t).toMatch(/Waypoint/);
    expect(t).toMatch(/round attack, skill and potion buttons are unchanged/);
    expect(t).toMatch(/saves are safe/i);
    expect(n.notes.length).toBeLessThanOrEqual(7);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(103);
    expect(SAVE_VERSION).toBe(8);
  });
  it("patch notes stay newest first", () => {
    const v = PATCH_NOTES.map((n) => Number(n.version));
    expect(v).toEqual([...v].sort((a, b) => b - a));
  });
  it("the service worker still leaves Classic and its caches alone", () => {
    expect(swSrc).toMatch(/const mine = \(k\) => k\.startsWith\("ember-crypt-"\) && !k\.startsWith\("ember-crypt-classic-"\)/);
    expect(swSrc).toMatch(/CLASSIC_PATH/);
  });
});

describe("kit everywhere is permanent (no ?kit=2 switch, no old markup)", () => {
  it("the flag, its module and its class are gone", () => {
    for (const src of [uiSrc, heroesSrc]) {
      expect(src).not.toMatch(/\bK2\b|kit2|get\("kit"\)/);
    }
    expect(cssSrc).not.toMatch(/\.k2\b|--k2-/);
    expect(kitCss).not.toMatch(/\bk2/);
  });
  it("old Character header is gone; both columns are kit frames with a header", () => {
    expect(uiSrc).not.toMatch(/class="char-head"/);
    expect(cssSrc).not.toMatch(/^\.char-head\b/m);
    expect(uiSrc).toMatch(/char-left kfcol/);
    expect(uiSrc).toMatch(/char-right kfcol/);
    expect(uiSrc).toMatch(/kh\("Combat &amp; gear", "⚔"\)/);
  });
  it("death box and hero frame are real markup", () => {
    expect(uiSrc).toMatch(/<div class="death-box">/);
    expect(heroesSrc.match(/class="hbox hframe"/g)?.length).toBe(2);
  });
  it("one tab look and one gold button: every tab family and old blue button is in the kit block", () => {
    for (const sel of [".ptab", ".wtree", ".gsec", ".stab", ".wprow", ".sp-classicbtn", ".gbtn", ".mbtn"]) {
      expect(kitCss, sel).toContain(`:root ${sel}`);
    }
  });
  it("kit rules keep the specificity of the old panel rules (all start with :root)", () => {
    const bad = rules(kitCss).filter((l) => /^[.#a-z]/i.test(l.trim()) && /\{/.test(l) && !/^(:root\b|@)/.test(l.trim()));
    expect(bad).toEqual([]);
  });
  it("the round play buttons, potions, swap and the stance gem are not restyled", () => {
    for (const sel of [".abtn", ".sbtn", ".pbtn", ".ebtn", ".egem", "#btn-attack", "#btn-s0", "#btn-hp", "#btn-elem"]) {
      expect(kitCss.includes(`:root ${sel}`) || kitCss.includes(`, ${sel}`), sel).toBe(false);
    }
  });
  it("touch targets: tabs 44 px, buttons min 44 px, hero delete 44 px, Classic/hero buttons at least 141 px wide", () => {
    expect(kitCss).toMatch(/:root \.ptab \{[^}]*height: 44px/);
    expect(kitCss).toMatch(/min-height: 44px; border: 1px solid #a8803e/);
    expect(kitCss).toMatch(/:root \.hdelb \{ width: 44px; height: 44px/);
    expect(kitCss).toMatch(/:root \.sp-classicbtn \{ min-width: 141px/);
    expect(kitCss).toMatch(/:root \.splus \{ width: 46px; height: 44px/);
    expect(kitCss).toMatch(/:root \.sminus \{ width: 44px; height: 44px/);
  });
  it("greyed-out stat buttons (no points to spend) stay invisible, not empty brown boxes", () => {
    expect(kitCss).toMatch(/:root \.splus\.off, :root \.sminus\.off \{ border: none; background: none/);
  });
});

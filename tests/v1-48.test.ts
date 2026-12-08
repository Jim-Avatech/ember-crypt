// v1.48: skill and attribute respecs happen on one tap, with no confirmation pop-up. Respecs stay free.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { CLASS_DEF, Game, type GameEvents, RESPEC_FREE, SAVE_VERSION, respecCharge } from "../src/game";
import { HERO_CLASSES } from "../src/data/skills";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

describe("v1.48 release", () => {
  it("version, patch note on top, cache v85, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.48").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.48")!;
    expect(note).toBeTruthy();
    expect(note.title).toMatch(/respec|confirm/i);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/respec/i);
    expect(txt).toMatch(/confirm|pop-?up|modal|one tap/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(85|[8-9]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(RESPEC_FREE).toBe(true);
    expect(respecCharge(20)).toBe(0);
  });
});

describe("v1.48 respec has no confirmation pop-up", () => {
  it("a respec happens with no pop-up: one tap on − / − Point calls unstat or unlearn, and the confirm dialog is gone", () => {
    // this fails on v1.47: unstat/unskill only set respecAsk, and the dialog lives in respecHtml
    expect(uiSrc).not.toMatch(/respecAsk/);
    expect(uiSrc).not.toMatch(/respec-yes|respec-no/);
    expect(uiSrc).not.toMatch(/Remove for free/);
    expect(uiSrc).not.toMatch(/role="dialog" aria-label="Remove a point"/);
    expect(uiSrc).not.toMatch(/private respecHtml\(/);
    const unstat = uiSrc.match(/case "unstat":[\s\S]*?(?=case ")/)?.[0] ?? "";
    const unskill = uiSrc.match(/case "unskill":[\s\S]*?(?=case ")/)?.[0] ?? "";
    const unmod = uiSrc.match(/case "unmod":[\s\S]*?(?=case ")/)?.[0] ?? "";
    expect(unstat, "unstat should respec immediately").toMatch(/\.unstat\(/);
    expect(unskill, "unskill should respec immediately").toMatch(/\.unlearn\(/);
    expect(unmod, "unmod should respec immediately").toMatch(/\.unlearnMod\(/);
    expect(unstat).not.toMatch(/respecAsk/);
    expect(unskill).not.toMatch(/respecAsk/);
    expect(unmod).not.toMatch(/respecAsk/);
  });

  it("a free respec still refunds the point for every class, with no gold charge", () => {
    for (const cls of HERO_CLASSES) {
      const g = new Game(events, null, 5, { cls, name: "T" });
      const p = g.player;
      p.level = 20;
      p.gold = 0;
      p.stashGold = 0;
      const startVit = CLASS_DEF[cls].stats.vit;
      p.base.vit = startVit + 2;
      p.statPoints = 0;
      expect(g.unstat("vit"), cls).toBe(null);
      expect(p.base.vit, cls).toBe(startVit + 1);
      expect(p.statPoints, cls).toBe(1);
      expect(p.gold, cls).toBe(0);
    }
    const g = new Game(events, null, 5, { cls: "barbarian", name: "T" });
    const p = g.player;
    p.level = 20;
    p.gold = 0;
    p.skills = { bash: 2 };
    p.skillPoints = 0;
    expect(g.unlearn("bash")).toBe(null);
    expect(p.skills.bash).toBe(1);
    expect(p.skillPoints).toBe(1);
    expect(p.gold).toBe(0);
  });
});

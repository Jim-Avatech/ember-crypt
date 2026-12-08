// v1.60: Glaive and Halberd get their own in-hand art and inventory icons (no stat changes).
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { ITEM_BASES, lookOf, makeItem } from "../src/data/items";
import { LOOK_BY_ID } from "../src/data/looks";

import swSrc from "../public/sw.js?raw";
import puppetSrc from "../src/sprites/puppet.ts?raw";
import iconSrc from "../src/sprites/items.ts?raw";

const glaiveStats = {
  id: "glaive",
  speed: 0.52,
  reach: 1.55,
  weight: 0,
  hands: 2,
  w: 2,
  h: 4,
} as const;

describe("v1.60 release", () => {
  it("version, patch note, cache v97, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.60);
    const note = PATCH_NOTES.find((n) => n.version === "1.60")!;
    expect(note.title.toLowerCase()).toMatch(/glaive|halberd/);
    expect(note.notes.join(" ")).toMatch(/naginata|glaive/i);
    expect(note.notes.join(" ")).toMatch(/halberd|war-halberd/i);
    expect(note.notes.join(" ")).toMatch(/pike/);
    expect(note.notes.join(" ")).toMatch(/saves are untouched/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(97|98|99)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(PATCH_NOTES.some((n) => n.version === "1.60")).toBe(true);
    expect(PATCH_NOTES.some((n) => n.version === "1.59")).toBe(true);
  });
});

describe("v1.60 Glaive and Halberd art", () => {
  it("lookOf maps each polearm to its own look, not the pike", () => {
    expect(lookOf(makeItem("glaive", 24))).toBe("glaive");
    expect(lookOf(makeItem("halberd", 24))).toBe("halberd");
    expect(lookOf(makeItem("spear", 20))).toBe("pike");
    expect(LOOK_BY_ID.glaive).toBeTruthy();
    expect(LOOK_BY_ID.halberd).toBeTruthy();
    expect(LOOK_BY_ID.glaive.kind).toBe("spear");
    expect(LOOK_BY_ID.halberd.kind).toBe("spear");
    expect(LOOK_BY_ID.glaive.hands).toBe(2);
    expect(LOOK_BY_ID.halberd.hands).toBe(2);
  });

  it("in-hand puppet art and inventory icons are distinct from the pike", () => {
    expect(puppetSrc).toMatch(/id === "glaive"/);
    expect(puppetSrc).toMatch(/id === "halberd"/);
    expect(puppetSrc).toMatch(/naginata/);
    expect(puppetSrc).toMatch(/war-halberd/);
    expect(iconSrc).toMatch(/id === "glaive"/);
    expect(iconSrc).toMatch(/id === "halberd"/);
    // the pike mesh stays for spears/pikes
    expect(puppetSrc).toMatch(/id === "pike"/);
  });

  it("does not change Glaive or Halberd stats", () => {
    const g = ITEM_BASES.find((b) => b.id === "glaive")!;
    const h = ITEM_BASES.find((b) => b.id === "halberd")!;
    expect(g.speed).toBe(glaiveStats.speed);
    expect(g.reach).toBe(glaiveStats.reach);
    expect(g.weight).toBe(0);
    expect(g.hands).toBe(2);
    expect(g.w).toBe(2);
    expect(g.h).toBe(4);
    expect(g.spread).toEqual([0.55, 1.45]);
    expect(g.dmgMul).toBe(1.65);
    expect(g.str).toEqual([16, 2.0]);
    expect(g.dex).toEqual([12, 1.5]);
    expect(h.speed).toBe(0.6);
    expect(h.reach).toBe(1.6);
    expect(h.weight).toBe(0);
    expect(h.hands).toBe(2);
    expect(h.spread).toEqual([0.45, 1.55]);
    expect(h.dmgMul).toBe(2.0);
    expect(h.str).toEqual([22, 2.4]);
    expect(h.dex).toEqual([8, 1.0]);
  });
});

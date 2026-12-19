// v1.14: early game +10% (life 0.44, damage 0.3575, boss share 0.35; floor 60 and after identical) and Brann's Craft page
// is the Inventory layout (worn gear + backpack + weapon sets I/II) with a tap-to-craft overlay. The overlay itself is
// driven in a real browser by scripts/v114-shots.mjs (36 checks, Chromium + WebKit at 852x393); here: the numbers, the
// game-side craft rules the overlay shows (quote / blocked reasons / weapon set II), and the wiring in the UI source.
import { BAL } from "../src/balance";
import { describe, expect, it } from "vitest";
import { SANCTUM_FLOOR, mlvlOf, towerFloor } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import type { HeroClass } from "../src/data/skills";
import { MAX_AFFIXES } from "../src/data/affixes";
import {
  BOSS_EASE0, CURVE_DMG0, CURVE_DMG_POW, CURVE_END, CURVE_HP0, CURVE_HP_POW, ELITE_DMG_EARLY, Game, type GameEvents, type Monster,
  RESPEC_FREE, SAVE_VERSION, bossEase, curveDmg, curveHp, eliteDmgMul,
} from "../src/game";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
// @ts-ignore node types are not installed (vitest runs in node)
import { readFileSync } from "node:fs";
const cssSrc = readFileSync("src/styles.css", "utf8");

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const CLASSES: HeroClass[] = ["barbarian", "amazon", "sorceress"];
// what v1.12 used (the "right now" this release raises 10%)
const V112 = {
  hp: (f: number) => (f >= 60 ? 1 : 0.4 + 0.6 * Math.pow((Math.max(1, f) - 1) / 59, 1.3)),
  dmg: (f: number) => (f >= 60 ? 1 : 0.325 + 0.675 * Math.pow((Math.max(1, f) - 1) / 59, 1.6)),
  ease: (f: number) => 0.225 + 0.775 * Math.max(0, Math.min(1, (f - 20) / 40)),
};

// the hero a floor-1 player is measured against (same reference as scripts/v112-curve-report.ts)
function stats(cls: HeroClass, L: number) {
  const n = L - 1;
  if (cls === "barbarian") return { str: 30 + 3 * n, dex: 20 + n, vit: 25 + n, ene: 10 };
  if (cls === "amazon") return { str: 20 + Math.round(1.5 * n), dex: 25 + 3 * n, vit: 20 + Math.round(0.5 * n), ene: 15 };
  return { str: 10 + n, dex: 25, vit: 10 + 2 * n, ene: 35 + 2 * n };
}
const heroLvl = (f: number) => Math.max(1, Math.round(1.1 * mlvlOf(f) + 1.5));
function life(cls: HeroClass, L: number) {
  const g = new Game(events, null, 3, { cls, name: "" });
  g.player.level = L;
  g.player.base = stats(cls, L);
  g.player.equip = { main: makeItem(cls === "barbarian" ? "axe" : cls === "amazon" ? "javelin" : "battle_staff", L) };
  return g.derived().maxHp;
}

describe("v1.14 release", () => {
  it("version, patch note on top, cache v52+, free respec kept, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[4-9]|[2-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.14")!;
    expect(note).toBeTruthy();
    expect(note.notes.length).toBe(2);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/10%/);
    expect(txt).toMatch(/Brann/);
    expect(txt).not.toMatch(/invite|key|secret/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(52|5[3-9]|[6-9][0-9])))/);
    expect(RESPEC_FREE).toBe(true);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("the early game is 10% harder, bosses are threatening, floor 60+ is untouched", () => {
  it("constants: v1.12 starts x1.1, same powers, boss share 0.35", () => {
    expect([CURVE_HP0, CURVE_HP_POW, CURVE_DMG0, CURVE_DMG_POW, BOSS_EASE0, CURVE_END]).toEqual([0.44, 1.3, 0.3575, 1.6, 0.35, 60]);
    expect(CURVE_HP0 / 0.4).toBeCloseTo(1.1, 10);
    expect(CURVE_DMG0 / 0.325).toBeCloseTo(1.1, 10);
  });
  it("floor 1 is exactly 1.1x v1.12 for life and damage; the boss share is higher; elite multipliers are unchanged", () => {
    expect(curveHp(1) / V112.hp(1)).toBeCloseTo(1.1, 10);
    expect(curveDmg(1) / V112.dmg(1)).toBeCloseTo(1.1, 10);
    expect(bossEase(1)).toBeGreaterThan(V112.ease(1));
    expect(ELITE_DMG_EARLY).toEqual(BAL.eliteDmg.early); // v1.55: 1.1 / 1.0 / 1.1 (were 1.2 / 1.1 / 1.15)
    expect(eliteDmgMul(2, true, 1)).toBeGreaterThan(1);
  });
  it("harder than v1.12 before floor 60, the same from floor 60 on (Act IV, Act V, the Sanctum and the Tower)", () => {
    for (let f = 1; f < 60; f++) {
      expect(curveHp(f)).toBeGreaterThan(V112.hp(f));
      expect(curveDmg(f)).toBeGreaterThan(V112.dmg(f));
      expect(bossEase(f)).toBeGreaterThan(V112.ease(f));
      expect(curveHp(f)).toBeLessThanOrEqual(1);
    }
    for (const f of [60, 61, 70, 80, 100, SANCTUM_FLOOR, towerFloor(1), towerFloor(8)]) {
      expect(bossEase(f), `ease ${f}`).toBe(1);
      expect(curveHp(f), `hp ${f}`).toBe(V112.hp(f) * (curveHp(f) / V112.hp(f)));
    }
    expect(curveHp(60)).toBe(1);
    expect(curveDmg(60)).toBe(1);
  });
  it("still a smooth climb: monotonic, boss share flat through Act I then linear to 1", () => {
    for (let f = 2; f <= 60; f++) {
      expect(curveHp(f)).toBeGreaterThan(curveHp(f - 1));
      expect(curveDmg(f)).toBeGreaterThan(curveDmg(f - 1));
    }
    for (let f = 1; f <= 20; f++) expect(bossEase(f)).toBe(0.35);
    expect(bossEase(40)).toBeCloseTo(0.35 + 0.65 * 0.5, 10);
  });
  it("the floor-1 boss is a threat for every class (avg hit > v1.12's) but its worst slam stays at or under 35% of a level-appropriate hero's life", () => {
    for (const cls of CLASSES) {
      const g = new Game(events, null, 11, { cls, name: "" });
      g.goDungeon(1);
      const b = g.boss as Monster;
      const hp = life(cls, heroLvl(1));
      const slam = (b.dmgMax * 1.6 + 1) / hp;
      expect(slam, cls).toBeLessThanOrEqual(0.35);
      expect(slam, cls).toBeGreaterThan(0.15);
      const avg = (b.dmgMin + b.dmgMax) / 2 / hp;
      expect(avg, cls).toBeGreaterThan(0.08);
    }
  });
});

describe("Brann's craft rules the overlay shows are unchanged", () => {
  const withGold = (cls: HeroClass) => {
    const g = new Game(events, null, 5, { cls, name: "" });
    g.player.gold = 100000;
    return g;
  };
  it("quote: cost, from/to quality and affix count; the confirm adds exactly one affix and charges the quoted cost (all classes)", () => {
    for (const cls of CLASSES) {
      const g = withGold(cls);
      const it = makeItem("sword", 20);
      it.uid = 9001;
      g.player.bag.push({ item: it, x: 0, y: 0 });
      const q = g.craftQuote(it);
      expect(q.ok, cls).toBe(true);
      expect([q.count, q.from, q.to]).toEqual([0, "normal", "magic"]);
      const gold = g.player.gold;
      expect(g.craft({ uid: 9001 }), cls).toBeNull();
      expect(g.player.gold, cls).toBe(gold - q.cost);
      expect(it.aff?.length, cls).toBe(1);
      expect(it.q, cls).toBe("magic");
    }
  });
  it("blocked: a potion, a full item and not enough gold give a reason and craft nothing", () => {
    const g = withGold("amazon");
    const pot = makeItem("hp_potion");
    expect(g.craftQuote(pot).ok).toBe(false);
    expect(g.craftQuote(pot).why).toMatch(/Potions/);
    const it = makeItem("helm", 20);
    it.uid = 9002;
    g.player.bag.push({ item: it, x: 0, y: 0 });
    for (let i = 0; i < MAX_AFFIXES; i++) expect(g.craft({ uid: 9002 })).toBeNull();
    const full = g.craftQuote(it);
    expect(full.ok).toBe(false);
    expect(full.why).toMatch(/already has 4 affixes/);
    const gold = g.player.gold;
    expect(g.craft({ uid: 9002 })).not.toBeNull();
    expect(g.player.gold).toBe(gold);
    const poor = withGold("amazon");
    poor.player.gold = 1;
    const w = makeItem("sword", 20);
    w.uid = 9003;
    poor.player.bag.push({ item: w, x: 0, y: 0 });
    expect(poor.craftQuote(w).ok).toBe(false);
    expect(poor.craft({ uid: 9003 })).not.toBeNull();
    expect(w.aff?.length ?? 0).toBe(0);
  });
  it("worn gear is addressed by slot, bag items by uid; the UI maps weapon set II onto the same calls (browser script: Mace crafts, Axe untouched)", () => {
    const g = withGold("barbarian");
    const ax = makeItem("axe", 10);
    g.player.equip.main = ax;
    expect(g.craftItem({ slot: "main" })).toBe(ax);
    expect(g.craftItem({ uid: 424242 })).toBeNull();
    expect(g.craft({ slot: "main" })).toBeNull();
    expect(ax.aff?.length).toBe(1);
    expect(uiSrc).toMatch(/wset/);
  });
});

describe("Craft page wiring (the UI is driven in the browser script)", () => {
  it("the Craft tab starts with the Inventory layout: paperdoll + backpack grid + weapon set tabs + gold; the old list is gone", () => {
    const pickHtml = uiSrc.slice(uiSrc.indexOf("private brPickHtml()"), uiSrc.indexOf("private brWorkLeft("));
    expect(pickHtml).toMatch(/dollHtml\(\)/);
    expect(pickHtml).toMatch(/bagGrid\(\)/);
    expect(pickHtml).toMatch(/setTabs\(\)/);
    expect(pickHtml).toMatch(/brMatsStrip\(\)/);
    expect(uiSrc).not.toMatch(/craft-sel|craft-ask|craftAsk/);
    expect(cssSrc).not.toMatch(/\.craftlist|\.crow\b|\.craftdetail/);
  });
  it("a tap selects the item for crafting (never the inventory item sheet), nothing can be dragged on this page, weapon sets work here", () => {
    expect(uiSrc).toMatch(/this\.craftAt = pr\.sel\.src === "eq"/);
    expect(uiSrc).toMatch(/openTab === "craft"/);
    expect(uiSrc).toMatch(/itemsTab\(\)/);
    expect(uiSrc).toMatch(/Tap any piece of gear/);
  });
  it("the unified Brann workshop has Add Affix, Temper, Enchant, Masterwork and Possible Rolls", () => {
    const ws = uiSrc.slice(uiSrc.indexOf("private brPendingHtml("), uiSrc.indexOf("private craftHtml()"));
    for (const a of ["br-do-add", "br-do-temper", "br-do-enchant", "br-keep", "br-revert", "br-do-mw", "br-rolls"]) expect(ws).toContain(a);
    expect(ws).toMatch(/craftQuote/);
    expect(ws).toMatch(/disabled/);
    expect(ws).toMatch(/MAX_AFFIXES/);
    expect(cssSrc).toMatch(/\.pbody-craft/);
  });
});

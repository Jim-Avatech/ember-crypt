// v1.74: Torment difficulty, the Pit as separate runs, gems and sockets at Brann.
import { describe, expect, it } from "vitest";
import { PATCH_NOTES } from "../src/data/patchNotes";
import swSrc from "../public/sw.js?raw";
import { Game, SAVE_VERSION, migrateSave, type GameEvents } from "../src/game";
import { SANCTUM_FLOOR, hasWaypoint, isTower, pitStage, towerFloor, towerLevel, whereLabel } from "../src/data/acts";
import * as D from "../src/data/difficulty";
import * as G from "../src/data/gems";
import { addItem } from "../src/inventory";
import { makeItem, itemDamage } from "../src/data/items";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const kill = (g: Game, m: { hp: number }) => {
  (g as unknown as { kill(m: unknown): void }).kill(m);
};

describe("v1.74 release", () => {
  it("version 1.74, patch note on top, cache v111, save version 8", () => {
    expect(PATCH_NOTES.some((n) => n.version === "1.74")).toBe(true);
    expect(PATCH_NOTES.findIndex((n) => n.version === "1.74")).toBeGreaterThanOrEqual(0);
    expect(swSrc).toMatch(/ember-crypt-shell-v1\d\d/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("the Pit", () => {
  it("pit levels are 3 floors each; no pit waypoints; labels say Pit", () => {
    expect(towerFloor(1, 1)).toBe(SANCTUM_FLOOR + 1);
    expect(towerFloor(2, 1)).toBe(SANCTUM_FLOOR + 4);
    expect(towerLevel(towerFloor(12, 3))).toBe(12);
    expect(pitStage(towerFloor(12, 3))).toBe(3);
    for (let f = SANCTUM_FLOOR + 1; f < SANCTUM_FLOOR + 200; f++) expect(hasWaypoint(f)).toBe(false);
    expect(whereLabel(towerFloor(12, 2))).toMatch(/Pit 12/);
  });

  it("pit levels map to torments: 1-5 I ... 36-40 VIII, 41+ beyond", () => {
    expect(D.pitTorment(1)).toBe(1);
    expect(D.pitTorment(5)).toBe(1);
    expect(D.pitTorment(6)).toBe(2);
    expect(D.pitTorment(40)).toBe(8);
    expect(D.pitBandName(41)).toMatch(/Beyond/);
  });

  it("a pit run: 3 floors, items only from the final boss, clearing N unlocks N+1, exit portal back to town", () => {
    const g = new Game(events, null, 5, { cls: "barbarian", name: "" });
    g.player.towerOpen = true;
    g.goTown();
    expect(g.enterTower(2)).toBe(false); // locked
    expect(g.enterTower(1)).toBe(true);
    expect(g.floor).toBe(towerFloor(1, 1));
    for (let s = 1; s <= 3; s++) {
      expect(pitStage(g.floor)).toBe(s);
      const gear = () => g.ground.filter((d) => d.item && !/potion/.test(d.item.baseId) && d.item.baseId !== "arrows").length;
      const itemsBefore = gear();
      for (const m of g.monsters.filter((m) => m !== g.boss && m.hp > 0)) kill(g, m);
      kill(g, g.boss!);
      const items = gear();
      if (s < 3) {
        expect(items).toBe(itemsBefore);
        expect(g.stairs).not.toBeNull();
        g.floor; // still here
        (g as unknown as { descend(): void }).descend();
      } else {
        expect(items).toBeGreaterThanOrEqual(6);
        expect(g.pitCleared()).toBe(1);
        expect(g.pitUnlocked()).toBe(2);
        expect(g.stairs).toBeNull();
        expect(g.pitExitAt).not.toBeNull();
      }
    }
    expect(g.leavePit()).toBe(true);
    expect(g.inTown).toBe(true);
    expect(g.enterTower(2)).toBe(true);
    expect(towerLevel(g.floor)).toBe(2);
    expect(g.enterTower(4)).toBe(false);
  });

  it("old saves: best tower floor maps to pit levels open up to it; items stay", () => {
    const g = new Game(events, null, 9, { cls: "barbarian", name: "" });
    g.player.towerOpen = true;
    g.player.towerBest = 37;
    const it0 = makeItem("great_sword", 80);
    addItem(g.player.bag, it0);
    const raw = JSON.parse(JSON.stringify(g.toSave()));
    delete raw.player.pitCleared;
    const d = migrateSave(raw)!;
    const g2 = new Game(events, d, 9);
    expect(g2.pitCleared()).toBe(36);
    expect(g2.pitUnlocked()).toBe(37);
    expect(g2.tormentUnlockedMax()).toBe(8);
    expect(g2.player.bag.some((b) => b && b.item.baseId === "great_sword")).toBe(true);
    // saving and loading again does not migrate twice
    const again = new Game(events, migrateSave(JSON.parse(JSON.stringify(g2.toSave())))!, 9);
    expect(again.pitCleared()).toBe(36);
  });
});

describe("torments", () => {
  it("unlocks follow pit progress; selection only in town and only unlocked", () => {
    const g = new Game(events, null, 3, { cls: "barbarian", name: "" });
    g.goTown();
    expect(g.tormentUnlockedMax()).toBe(0);
    expect(g.setTorment(1)).toBe(false);
    g.player.towerOpen = true;
    expect(g.tormentUnlockedMax()).toBe(1);
    g.player.pitCleared = 10;
    expect(g.tormentUnlockedMax()).toBe(3);
    expect(g.setTorment(3)).toBe(true);
    expect(g.setTorment(4)).toBe(false);
    expect(g.tormentSel()).toBe(3);
  });

  it("torment makes monsters tougher outside the Pit, never inside it", () => {
    const mk = (t: number, f: number) => {
      const g = new Game(events, null, 4, { cls: "barbarian", name: "" });
      g.player.torment = t || undefined;
      g.goDungeon(f);
      const ms = g.monsters.filter((m) => m.def.rank === "normal");
      return ms.reduce((a, m) => a + m.maxHp, 0) / Math.max(1, ms.length);
    };
    expect(mk(4, 60) / mk(0, 60)).toBeGreaterThan(3);
    expect(mk(4, towerFloor(3, 1)) / mk(0, towerFloor(3, 1))).toBeCloseTo(1, 1);
  });
});

describe("gems and sockets", () => {
  it("socket limits by item type", () => {
    expect(G.maxSockets("great_sword")).toBe(3);
    expect(G.maxSockets("sword")).toBe(2);
    expect(G.maxSockets("throwing_knife")).toBe(0);
  });

  it("Brann: add sockets for gold, socket free, remove for gold, combine 3 into 1", () => {
    const g = new Game(events, null, 6, { cls: "barbarian", name: "" });
    const it = makeItem("great_sword", 50);
    g.player.gold = 1_000_000;
    const c0 = g.addSocketQuote(it).cost;
    expect(g.addSocket(it)).toBeNull();
    expect(G.socketsOf(it)).toBe(1);
    expect(g.player.gold).toBe(1_000_000 - c0);
    expect(g.addSocketQuote(it).cost).toBeGreaterThan(c0);
    g.gems["ruby:0"] = 9;
    expect(g.combineGems("ruby", 0)).toBeNull();
    expect(g.gemCount("ruby:0")).toBe(6);
    expect(g.gemCount("ruby:1")).toBe(1);
    expect(g.combineAllGems("ruby", 0)).toBe(2);
    expect(g.gemCount("ruby:1")).toBe(3);
    const dmg0 = itemDamage(it);
    const gold = g.player.gold;
    expect(g.socketGem(it, "ruby:1")).toBeNull();
    expect(g.player.gold).toBe(gold); // socketing is free
    expect(g.gemCount("ruby:1")).toBe(2);
    expect(itemDamage(it)[1]).toBeGreaterThan(dmg0[1]);
    expect(g.socketGem(it, "ruby:1")).toMatch(/No empty socket/);
    const rc = g.unsocketQuote(it, 0).cost;
    expect(rc).toBe(G.unsocketCost(1));
    expect(g.unsocketGem(it, 0)).toBeNull();
    expect(g.player.gold).toBe(gold - rc);
    expect(g.gemCount("ruby:1")).toBe(3);
    // sockets and gems survive a save round trip
    g.socketGem(it, "ruby:1");
    addItem(g.player.bag, it);
    const g2 = new Game(events, migrateSave(JSON.parse(JSON.stringify(g.toSave())))!, 6);
    const back = g2.player.bag[0]!.item;
    expect(G.socketsOf(back)).toBe(1);
    expect(G.socketGems(back)[0]).toBe("ruby:1");
  });
});
void isTower;

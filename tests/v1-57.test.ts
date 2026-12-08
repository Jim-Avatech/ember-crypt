// v1.57: James asked to drop all charger telegraphing (the rear-up, the red !, the floor mark, and the
// 0.8 s wind-up). Chargers rush the way they did in v1.55: same targeting and timing. Charge damage
// (BAL.charge = 1) and the 3.5 s floor-entry grace stay. The v1.56 telegraph tests were removed on purpose.
import { describe, expect, it } from "vitest";
import { BAL } from "../src/balance";
import { MONSTERS } from "../src/data/monsters";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { Game, type GameEvents, type Monster } from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import renderSrc from "../src/render.ts?raw";
import balanceSrc from "../src/balance.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const step = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 30); i++) g.update(1 / 30, idle); };
const spawn = (g: Game, kind: keyof typeof MONSTERS, ml: number) =>
  (g as unknown as { spawn: (k: string, ml: number, x: number, y: number, p: number) => Monster }).spawn(kind, ml, 5, 5, 1);
const startCharge = (g: Game, m: Monster, dx: number, dy: number, dist: number) =>
  (g as unknown as { startCharge(m: Monster, dx: number, dy: number, dist: number): void }).startCharge(m, dx, dy, dist);

describe("v1.57 release", () => {
  it("version, patch note, cache v94+", () => {
    // v1.58 moved the top note and the cache on; the v1.57 note stays right under it
    expect(GAME_VERSION >= "1.57").toBe(true);
    const i = PATCH_NOTES.findIndex((n) => n.version === "1.57");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(PATCH_NOTES[i].notes.join(" ")).toMatch(/no longer rear up|no longer telegraph|charge the way they did/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(9[4-9])))/);
    expect(PATCH_NOTES[i + 1].version).toBe("1.56");
  });
});

describe("v1.57 chargers rush with no telegraph (v1.55 timing), grace and damage kept", () => {
  it("there is no wind-up, no rear-up, no red !, and no floor mark in the code", () => {
    expect(balanceSrc).not.toMatch(/chargeWindS/);
    expect((BAL as { chargeWindS?: number }).chargeWindS).toBeUndefined();
    expect(gameSrc).not.toMatch(/launchCharge/);
    expect(gameSrc).not.toMatch(/cwTx/);
    expect(gameSrc).not.toMatch(/m\.cw = /);
    expect(renderSrc).not.toMatch(/drawChargeBang/);
    expect(renderSrc).not.toMatch(/drawChargeMark/);
    expect(renderSrc).not.toMatch(/fillText\("!"/);
  });

  it("charge damage is still ×1 and nothing charges in the first 3.5 s on a floor", () => {
    expect(BAL.charge).toBe(1);
    expect(BAL.graceS).toBe(3.5);
    expect(gameSrc).toMatch(/monsterHit\(m, d, BAL\.charge\)/);
    expect(gameSrc).toMatch(/this\.time >= this\.graceUntil/);
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    expect(g.graceUntil).toBeGreaterThanOrEqual(g.time + BAL.graceS - 0.01);
    const p = g.player;
    const m = spawn(g, "raider", 20);
    m.x = p.x + 4;
    m.y = p.y;
    m.state = "chase";
    m.cd = 0;
    step(g, 1);
    expect(m.charging).toBe(0);
  });

  it("startCharge begins the rush immediately, aimed at the hero, for pack chargers and charging bosses", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    g.graceUntil = 0;
    const p = g.player;
    const m = spawn(g, "raider", 20);
    m.x = p.x + 4;
    m.y = p.y;
    m.state = "chase";
    const dist = 4;
    startCharge(g, m, p.x - m.x, p.y - m.y, dist);
    expect(m.charging).toBeGreaterThan(0);
    expect(m.charging).toBeCloseTo(Math.min(1.1, dist / (m.def.speed * 3.2) + 0.25), 5);
    expect(m.cdx).toBeCloseTo(-1, 5);
    expect(m.cdy).toBeCloseTo(0, 5);
    expect(m.cd).toBe(4);

    const boss = spawn(g, "sekhet", 40);
    boss.x = p.x + 5;
    boss.y = p.y;
    boss.state = "chase";
    startCharge(g, boss, p.x - boss.x, p.y - boss.y, 5);
    expect(boss.charging).toBeGreaterThan(0);
    expect(boss.charging).toBeCloseTo(Math.min(1.1, 5 / (boss.def.speed * 4) + 0.25), 5);
    expect(boss.cd).toBe(3);
  });
});

// v1.56: charger wind-up telegraph B. Every charging monster rears up, shows a "!", and marks the
// tile you stood on, then rushes that tile. Wind-up is 0.8 s, dodgeable, and does not change charge
// damage (BAL.charge) or the 3.5 s floor-entry grace (BAL.graceS).
import { describe, expect, it } from "vitest";
import { BAL } from "../src/balance";
import { MONSTERS } from "../src/data/monsters";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { Game, type GameEvents, type Monster } from "../src/game";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import renderSrc from "../src/render.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const step = (g: Game, s: number) => { for (let i = 0; i < Math.round(s * 30); i++) g.update(1 / 30, idle); };
const spawn = (g: Game, kind: keyof typeof MONSTERS, ml: number) =>
  (g as unknown as { spawn: (k: string, ml: number, x: number, y: number, p: number) => Monster }).spawn(kind, ml, 5, 5, 1);
const startCharge = (g: Game, m: Monster, dx: number, dy: number, dist: number) =>
  (g as unknown as { startCharge(m: Monster, dx: number, dy: number, dist: number): void }).startCharge(m, dx, dy, dist);

describe("v1.56 release", () => {
  it("version, patch note on top, cache v93", () => {
    expect(GAME_VERSION).toBe("1.56");
    expect(PATCH_NOTES[0].version).toBe("1.56");
    expect(PATCH_NOTES[0].notes.join(" ")).toMatch(/rear up/i);
    expect(PATCH_NOTES[0].notes.join(" ")).toMatch(/mark/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v93/);
    expect(Number(PATCH_NOTES[1].version)).toBe(1.55);
  });
});

describe("v1.56 charge telegraph", () => {
  it("wind-up is 0.8 s; charge damage and the 3.5 s grace are unchanged", () => {
    expect(BAL.chargeWindS).toBe(0.8);
    expect(BAL.charge).toBe(1);
    expect(BAL.graceS).toBe(3.5);
    expect(gameSrc).toMatch(/monsterHit\(m, d, BAL\.charge\)/);
    expect(gameSrc).toMatch(/this\.time >= this\.graceUntil/);
  });

  it("every charging monster winds up first and the tell is drawn (rear-up, !, mark)", () => {
    expect(gameSrc).toMatch(/m\.cw = BAL\.chargeWindS/);
    expect(gameSrc).toMatch(/private startCharge/);
    expect(gameSrc).toMatch(/private launchCharge/);
    // both pack chargers and boss specials go through startCharge
    expect(gameSrc).toMatch(/if \(kind === "charge"\)[\s\S]{0,200}this\.startCharge/);
    expect(gameSrc).toMatch(/behavior === "charger"[\s\S]{0,200}this\.startCharge/);
    expect(renderSrc).toMatch(/drawChargeBang/);
    expect(renderSrc).toMatch(/drawChargeMark/);
    expect(renderSrc).toMatch(/fillText\("!"/);
  });

  it("startCharge stands and marks the hero's tile; it does not start the rush yet", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    g.graceUntil = 0;
    const p = g.player;
    const m = spawn(g, "raider", 20);
    m.x = p.x + 4;
    m.y = p.y;
    m.state = "chase";
    m.cd = 0;
    startCharge(g, m, p.x - m.x, p.y - m.y, 4);
    expect(m.cw).toBeCloseTo(BAL.chargeWindS, 5);
    expect(m.charging).toBe(0);
    expect(m.cwTx).toBeCloseTo(p.x, 5);
    expect(m.cwTy).toBeCloseTo(p.y, 5);
    step(g, 0.4);
    expect(m.cw).toBeGreaterThan(0.2);
    expect(m.charging).toBe(0);
    expect(m.x).toBeCloseTo(p.x + 4, 1); // still standing
  });

  it("after the wind-up the rush aims at the marked tile, not where the hero moved to", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    g.graceUntil = 0;
    const p = g.player;
    const m = spawn(g, "raider", 20);
    m.x = p.x + 4;
    m.y = p.y;
    m.state = "chase";
    const markX = p.x;
    const markY = p.y;
    startCharge(g, m, markX - m.x, markY - m.y, 4);
    p.x += 3;
    p.y += 2;
    step(g, BAL.chargeWindS + 1 / 30);
    expect(m.cw).toBe(0);
    expect(m.charging).toBeGreaterThan(0);
    const dx = markX - m.x;
    const dy = markY - m.y;
    const len = Math.hypot(dx, dy);
    expect(m.cdx).toBeCloseTo(dx / len, 5);
    expect(m.cdy).toBeCloseTo(dy / len, 5);
    // must not aim at the hero's new tile
    const ndx = p.x - m.x;
    const ndy = p.y - m.y;
    const nlen = Math.hypot(ndx, ndy);
    expect(Math.abs(m.cdx - ndx / nlen) + Math.abs(m.cdy - ndy / nlen)).toBeGreaterThan(0.2);
  });

  it("nothing starts a wind-up or a charge in the first 3.5 s on a floor", () => {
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
    expect(m.cw).toBe(0);
    expect(m.charging).toBe(0);
  });

  it("a stun breaks the wind-up and the monster does not rush", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(30);
    g.graceUntil = 0;
    const p = g.player;
    const m = spawn(g, "raider", 20);
    m.x = p.x + 4;
    m.y = p.y;
    m.state = "chase";
    startCharge(g, m, p.x - m.x, p.y - m.y, 4);
    expect(m.cw).toBeGreaterThan(0);
    m.stunT = 1;
    step(g, 0.15);
    expect(m.cw).toBe(0);
    expect(m.charging).toBe(0);
  });

  it("act bosses that charge also go through the same wind-up", () => {
    const g = new Game(events, null, 7, { cls: "barbarian", name: "" });
    g.goDungeon(20);
    g.graceUntil = 0;
    const p = g.player;
    const m = spawn(g, "sekhet", 40);
    m.x = p.x + 5;
    m.y = p.y;
    m.state = "chase";
    startCharge(g, m, p.x - m.x, p.y - m.y, 5);
    expect(m.cw).toBeCloseTo(BAL.chargeWindS, 5);
    expect(m.charging).toBe(0);
    expect(m.cd).toBe(3); // final-boss cooldown
    step(g, BAL.chargeWindS + 1 / 30);
    expect(m.charging).toBeGreaterThan(0);
  });
});

// v1.71 drop-rate sim for the Horadric Cube materials: real generated floors (monster counts by kind) x the drop rules.
// Prints expected Cinder / Soulglass / Pyre Cores per floor clear, and per hour at an assumed clear pace.
// Writes balance-results/v171-mats.json.
import { describe, expect, it } from "vitest";
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
const { Game } = await import("../src/game");
const C = await import("../src/data/cube");
const { firstFloorOf, towerFloor, actDef, isTower, towerLevel } = await import("../src/data/acts");
const events = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
/** assumed minutes per full clear (kill everything, boss included); an act level and a tower floor */
const MIN_ACT = 2.5;
const MIN_TOWER = 3;
const SEEDS = 12;
type Row = { where: string; floor: number; mlvl: number; normal: number; minion: number; champion: number; unique: number; boss: number; c: number; s: number; p: number; pNewBest: number; perHour: { c: number; s: number; p: number } };
function floorRow(where: string, floor: number): Row {
  const acc = { normal: 0, minion: 0, champion: 0, unique: 0, boss: 0, c: 0, s: 0, p: 0, pNB: 0, mlvl: 0 };
  for (let sd = 0; sd < SEEDS; sd++) {
    const g = new Game(events, null, 1000 + sd * 77, { cls: "berserker" });
    g.goDungeon(floor);
    const tower = isTower(floor) ? towerLevel(floor) : 0;
    const act = actDef(floor).n;
    for (const m of g.monsters) {
      if (m.dummy) continue;
      const boss = m.def.rank !== "normal";
      const kind = boss ? "boss" : m.elite === 2 ? "unique" : m.elite ? "champion" : "normal";
      if (kind === "normal" && m.minion) acc.minion++; else acc[kind]++;
      const e = C.expectedMats({ mlvl: m.mlvl, kind, minion: m.minion, tower, act });
      acc.c += e.c; acc.s += e.s; acc.p += e.p;
      if (boss) { acc.pNB += 1; acc.mlvl += m.mlvl; }
    }
  }
  const n = (v: number) => Math.round((v / SEEDS) * 100) / 100;
  const per = 60 / (isTower(floor) ? MIN_TOWER : MIN_ACT);
  const c = n(acc.c), s = n(acc.s), p = n(acc.p);
  return { where, floor, mlvl: Math.round(acc.mlvl / Math.max(1, acc.boss)), normal: n(acc.normal), minion: n(acc.minion), champion: n(acc.champion), unique: n(acc.unique), boss: n(acc.boss), c, s, p, pNewBest: n(acc.pNB), perHour: { c: Math.round(c * per), s: Math.round(s * per * 10) / 10, p: Math.round(p * per * 100) / 100 } };
}
describe("v1.71 material drop rates", () => {
  it("per floor and per hour", () => {
    const rows: Row[] = [];
    for (const [a, l] of [[1, 5], [2, 10], [3, 10], [4, 15], [5, 1], [5, 10], [5, 20]] as const) rows.push(floorRow("Act " + a + " L" + l, firstFloorOf(a) + l - 1));
    for (const t of [1, 5, 10, 20, 30, 45, 60]) rows.push(floorRow("Tower " + t, towerFloor(t)));
    console.log("where          mlvl  mobs(n/min/ch/un/boss)      Cinder  Soulglass  Pyre   |  per hour: Cinder Soulglass Pyre");
    for (const r of rows) console.log(r.where.padEnd(14), String(r.mlvl).padStart(4), (r.normal + "/" + r.minion + "/" + r.champion + "/" + r.unique + "/" + r.boss).padEnd(26), String(r.c).padStart(7), String(r.s).padStart(9), String(r.p).padStart(6), "  |", String(r.perHour.c).padStart(14), String(r.perHour.s).padStart(9), String(r.perHour.p).padStart(6));
    mkdirSync("balance-results", { recursive: true });
    writeFileSync("balance-results/v171-mats.json", JSON.stringify({ assumptions: { MIN_ACT, MIN_TOWER, SEEDS }, rows }, null, 1));
    // sanity: deeper pays more; Pyre Cores only from Act V and the tower, rising with floor and capped at 60% per boss
    const at = (w: string) => rows.find((r) => r.where === w)!;
    expect(at("Act 1 L5").p).toBe(0);
    expect(at("Act 4 L15").p).toBe(0);
    expect(at("Act 5 L20").p).toBeGreaterThan(0);
    expect(at("Tower 45").p).toBeGreaterThan(at("Tower 10").p);
    expect(at("Tower 60").p / at("Tower 60").boss).toBeCloseTo(0.6, 2);
    expect(at("Tower 20").c).toBeGreaterThan(at("Act 1 L5").c);
    expect(at("Tower 20").s).toBeGreaterThan(at("Act 1 L5").s);
  });
});

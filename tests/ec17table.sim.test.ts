import { expect, it } from "vitest";
import { towerFloor } from "../src/data/acts";
import { ENV, incoming, killTime, SWEEP, type Scen } from "./ec17sim";
const ROWS: [string, number, number | undefined][] = [["L30", 30, undefined], ["L50", 50, undefined], ["L70", 70, undefined], ["L85", 85, undefined], ["L99 (F" + "~T23)", 99, undefined], ["L99 T25", 99, towerFloor(25)], ["L99 T50", 99, towerFloor(50)]];
const SC: Scen[] = ["trash5", "champ3", "unique", "boss"];
const SEEDS = [1, 2, 3, 4, 5, 6];
it("table", () => {
  const out: string[] = [];
  for (const [label, L, fl] of ROWS) {
    const kt = SC.map((s) => SEEDS.reduce((a, sd) => a + killTime(L, SWEEP, s, sd, 180, fl), 0) / SEEDS.length);
    const inc = SC.map((s) => { const r = SEEDS.map((sd) => incoming(L, s, sd, 20, false, fl)); return { m: r.reduce((q, x) => q + x.maxHitPct, 0) / r.length, b: r.reduce((q, x) => q + x.burst1sPct, 0) / r.length, a: r.reduce((q, x) => q + x.avgDpsPct, 0) / r.length, hp: r[0].hp }; });
    // v1.55 targets (EC-17): plain packs die in about a second (the tower's later floors are life-only, so they are left out), champion packs, uniques
    // and bosses are real fights, and the biggest hit and the worst second stay around or below 30-40% of life (no coded cap, only the curve)
    // v1.71: EC_CUBE=... (a Horadric Cube kit, tests/cubeKit.ts) only prints the table to compare against
    if (!ENV.EC_CUBE && !label.startsWith("L99 T")) {
      expect(kt[0], label + " trash").toBeLessThan(1.5);
      expect(kt[1], label + " champions").toBeGreaterThan(2.5);
      expect(kt[2], label + " unique").toBeGreaterThan(3);
      expect(kt[3], label + " boss").toBeGreaterThan(kt[0] * 4);
    }
    // v1.74: "L99 T25/T50" are now pit levels (3 floors each, steeper curve); their pit targets are checked by tests/v174-pit.sim.test.ts
    for (let i = 0; i < 4 && !ENV.EC_CUBE && !label.startsWith("L99 T"); i++) {
      expect(inc[i].m, label + " max hit " + SC[i]).toBeLessThan(i === 3 ? 33 : 22);
      expect(inc[i].b, label + " burst " + SC[i]).toBeLessThan(42);
    }
    out.push(`${label.padEnd(10)} hp ${inc[0].hp}  TTK(s) trash ${kt[0].toFixed(1)} champ3 ${kt[1].toFixed(1)} unique ${kt[2].toFixed(1)} boss ${kt[3].toFixed(1)} | maxhit% ` + inc.map((x) => x.m.toFixed(0)).join("/") + " | burst1s% " + inc.map((x) => x.b.toFixed(0)).join("/") + " | avg%/s " + inc.map((x) => x.a.toFixed(0)).join("/"));
  }
  const txt = out.join("\n");
  console.log("TABLE\n" + txt);
}, 600000);

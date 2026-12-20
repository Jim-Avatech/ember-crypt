
import { it } from "vitest";
import { towerFloor } from "../src/data/acts";
import { incoming, killTime, SWEEP } from "./ec17sim";
const SEEDS = [1, 2, 3, 4, 5, 6];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("pit table", () => {
  for (const n of [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60]) {
    const fl = towerFloor(n, 3);
    const kt = (["trash5", "champ3", "unique", "boss"] as const).map((s) => avg(SEEDS.map((sd) => killTime(99, SWEEP, s, sd, 400, fl))));
    const inc = (["trash5", "champ3", "unique", "boss"] as const).map((s) => SEEDS.map((sd) => incoming(99, s, sd, 20, false, fl)));
    const mh = inc.map((r) => avg(r.map((x) => x.maxHitPct)));
    const bu = inc.map((r) => avg(r.map((x) => x.burst1sPct)));
    const dp = inc.map((r) => avg(r.map((x) => x.avgDpsPct)));
    console.log("PIT " + n + " hp " + inc[0][0].hp + " TTK trash " + kt[0].toFixed(1) + " champ " + kt[1].toFixed(1) + " uniq " + kt[2].toFixed(1) + " boss " + kt[3].toFixed(1) + " | maxhit " + mh.map((x) => x.toFixed(0)).join("/") + " | burst " + bu.map((x) => x.toFixed(0)).join("/") + " | dps% " + dp.map((x) => x.toFixed(1)).join("/"));
  }
}, 700000);

// v1.76: pit boss time-to-kill for the spender builds (level 99, stationary harmless boss, real kills). Prints only.
import { it } from "vitest";
import { towerFloor } from "../src/data/acts";
import { killTime, HAMMER_ST, SAVAGE } from "./ec17sim";
import { WL_AOE, WL_ST, wlKillTime } from "./wlSim";
const SEEDS = [1, 2, 3];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("v1.76 pit boss TTK", () => {
  const out: string[] = [];
  for (const n of [10, 20, 24, 30, 45]) {
    const fl = towerFloor(n, 3);
    const bz = avg(SEEDS.map((s) => killTime(99, HAMMER_ST, "boss", s, 600, fl)));
    const bzs = avg(SEEDS.map((s) => killTime(99, SAVAGE, "boss", s, 600, fl)));
    const st = avg(SEEDS.map((s) => wlKillTime(99, WL_ST, "boss", s, 600, fl)));
    const ao = avg(SEEDS.map((s) => wlKillTime(99, WL_AOE, "boss", s, 600, fl)));
    const tr = avg(SEEDS.map((s) => wlKillTime(99, WL_AOE, "trash5", s, 600, fl)));
    out.push(`PIT ${n} boss TTK: BZ Savage+Hammer ${bz.toFixed(1)}s  BZ Savage only ${bzs.toFixed(1)}s  WL ST (Skybreak) ${st.toFixed(1)}s  WL AoE (Mega Slam) ${ao.toFixed(1)}s | WL AoE trash5 ${tr.toFixed(2)}s`);
  }
  console.log("PITTTK\n" + out.join("\n"));
}, 1800000);

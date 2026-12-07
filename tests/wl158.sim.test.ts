// v1.59 Wildlance balance (EC-17 rules): AoE trash dies in about a second; 3 champions take ~2.5 s or more at L50/L70;
// the single-target build clearly beats the AoE build on uniques and bosses.
import { expect, it } from "vitest";
import { ENV, type Scen } from "./ec17sim";
import { WL_AOE, WL_ST, wlKillTime, type WlBuild } from "./wlSim";
const SC: Scen[] = ["trash5", "champ3", "unique", "boss"];
const SEEDS = [1, 2, 3, 4];
it("Wildlance AoE vs single target", () => {
  const out: string[] = [];
  const k = (L: number, b: WlBuild) => SC.map((s) => SEEDS.reduce((x, sd) => x + wlKillTime(L, b, s, sd), 0) / SEEDS.length);
  const rows: Record<number, { aoe: number[]; st: number[] }> = {};
  for (const L of (ENV.EC_LV || "30,50,70,99").split(",").map(Number)) {
    const aoe = k(L, WL_AOE);
    const st = k(L, WL_ST);
    rows[L] = { aoe, st };
    out.push(`L${L}`);
    for (const [b, kt] of [[WL_AOE, aoe], [WL_ST, st]] as const) out.push(`  ${b.name.padEnd(48)} trash5 ${kt[0].toFixed(2)}  champ3 ${kt[1].toFixed(2)}  unique+3 ${kt[2].toFixed(2)}  boss ${kt[3].toFixed(2)}`);
  }
  console.log("WILDLANCE\n" + out.join("\n"));
  for (const L of [50, 70, 99]) {
    const r = rows[L];
    if (!r) continue;
    expect(r.aoe[0], `L${L} AoE trash about a second`).toBeLessThan(1.15);
    if (L === 50 || L === 70) expect(r.aoe[1], `L${L} AoE champ3 ~2.5 s or more`).toBeGreaterThanOrEqual(2.5);
    expect(r.st[0], `L${L} trash: AoE faster`).toBeGreaterThan(r.aoe[0] * 1.08);
    expect(r.aoe[2], `L${L} unique: single target clearly faster`).toBeGreaterThan(r.st[2] * 1.15);
    expect(r.aoe[3], `L${L} boss: single target clearly faster`).toBeGreaterThan(r.st[3] * 1.3);
    expect(r.st[3], `L${L} boss is a real fight`).toBeGreaterThan(r.aoe[0] * 4);
  }
}, 600000);

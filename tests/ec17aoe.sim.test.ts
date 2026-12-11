import { expect, it } from "vitest";
import { ENV, killTime, SWEEP, SAVAGE, HAMMER, HAMMER_ST, type Scen, type Build } from "./ec17sim";
const BUILDS: Build[] = [SWEEP, SAVAGE, HAMMER, HAMMER_ST];
const SC: Scen[] = ["trash5", "champ3", "unique", "boss"];
const SEEDS = [1, 2, 3, 4];
it("aoe vs st", () => {
  const out: string[] = [];
  for (const L of (ENV.EC_LV || "50,70,99").split(",").map(Number)) {
    out.push(`L${L}`);
    for (const b of BUILDS) {
      const kt = SC.map((s) => SEEDS.reduce((a, sd) => a + killTime(L, b, s, sd), 0) / SEEDS.length);
      out.push(`  ${b.name.padEnd(34)} trash5 ${kt[0].toFixed(1)}  champ3 ${kt[1].toFixed(1)}  unique+3 ${kt[2].toFixed(1)}  boss ${kt[3].toFixed(1)}`);
    }
  }
  console.log("AOE\n" + out.join("\n"));
  // the sweep wins on plain packs, the single-target picks win on elites and bosses (EC-17, James's sweep-Frenzy build)
  for (const L of [50, 70, 99]) {
    const k = (b: Build) => SC.map((s) => SEEDS.reduce((x, sd) => x + killTime(L, b, s, sd), 0) / SEEDS.length);
    const sw = k(SWEEP), st = k(SAVAGE), hm = k(HAMMER);
    expect(st[0], `L${L} trash: sweep faster`).toBeGreaterThan(sw[0] * 1.08);
    expect(sw[3], `L${L} boss: single target faster`).toBeGreaterThan(st[3] * 1.3);
    expect(sw[2], `L${L} unique: single target no slower`).toBeGreaterThan(st[2] * 1.0); // v1.70: was 1.15 (the sweep's Whirlwind got stronger)
    expect(sw[1], `L${L} champions: single target faster`).toBeGreaterThan(st[1] * 1.1);
    expect(sw[3], `L${L} boss: hammer rotation no slower than sweep alone`).toBeGreaterThan(hm[3] * 1.0);
  }
}, 600000);

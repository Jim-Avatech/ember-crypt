// v1.77 Eviscerate vs the other Wildlance spenders: stationary DPS (boss, tight pack, spread pack) and real kill times.
// SP_X knobs like v176 (e.g. SP_X='{"evisDmg":[160,30]}'). Prints, asserts, writes balance-results/v177-eviscerate<CL_TAG>.txt
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { ENV, type Scen } from "./ec17sim";
import { spDps, type SpB, type SpOut } from "./spenderSim";
import { WL_AOE, WL_EVIS, WL_ST, wlKillTime } from "./wlSim";
function knobs(o: Record<string, unknown>) {
  const env = (globalThis as any).process?.env ?? {};
  const X = (env.SP_X ? JSON.parse(env.SP_X) : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(X)) {
    if (!(k in o)) continue;
    if (typeof v === "number") out[k] = v;
    else if (Array.isArray(v)) { const [a, b, c] = v as number[]; out[k] = (l: number) => { const x = a + b * (Math.max(1, l) - 1); return c === undefined ? x : Math.min(c, x); }; }
  }
  return { ...o, ...out };
}
vi.mock("../src/data/wildlance", async (orig) => knobs((await orig()) as Record<string, unknown>));
const w = (key: string, x: Record<string, unknown>, noSpend = false): SpB => ({ key, cls: "wildlance", noSpend, b: { name: key, combat: "wl_fall", combatMod: "wl_fall_sky", ult: "wl_sky", spendAt: 120, mark: false, ...x } as any });
export const EV_BUILDS: SpB[] = [
  w("basic Sweep·Full", { main: "wl_sweep", mainMod: "wl_sweep_full" }, true),
  w("basic Jab·Third", { main: "wl_jab", mainMod: "wl_jab_third", mark: true }, true),
  w("Sweep+Nova·Mega", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_nova", combatMod: "wl_nova_mega" }),
  w("Jab+Spearfall·Sky", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_fall", combatMod: "wl_fall_sky", mark: true }),
  w("Sweep+Evis·Blood", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_evis", combatMod: "wl_evis_blood" }),
  w("Jab+Evis·Blood", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_evis", combatMod: "wl_evis_blood", mark: true }),
  w("Sweep+Evis·Shadow@40", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_evis", combatMod: "wl_evis_shadow", spendAt: 40 }),
  w("Sweep+Evis·Twin@40", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_evis", combatMod: "wl_evis_twin", spendAt: 40 }),
  w("Jab+Lance·Over (ref)", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_lance", combatMod: "wl_lance_over", mark: true }),
];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("v1.77 Eviscerate", () => {
  const LV = (ENV.EC_LV || "60,80,99").split(",").map(Number);
  const S = Number(ENV.CL_SEEDS || 3);
  const R: Record<string, Record<string, SpOut>> = {};
  const rows: string[] = [];
  for (const sb of EV_BUILDS) {
    R[sb.key] = {};
    for (const scn of ["boss", "pack6", "spread6"] as const) {
      const cells = LV.map((L) => {
        const rs = Array.from({ length: S }, (_, i) => spDps(L, sb, scn, i + 1));
        const m = Object.fromEntries((Object.keys(rs[0]) as (keyof SpOut)[]).map((k) => [k, avg(rs.map((r) => r[k]))])) as unknown as SpOut;
        R[sb.key][scn + L] = m;
        return `L${L} ${m.dps.toFixed(0).padStart(7)}/s sp${(100 * m.spendShare).toFixed(0).padStart(3)}% cast x${m.perBasic ? (m.perCast / m.perBasic).toFixed(1) : "-"}`;
      });
      rows.push(`${sb.key.padEnd(22)} ${scn.padEnd(7)} ` + cells.join(" | "));
    }
  }
  // real kills (EC-17 rules, stationary harmless monsters that die): trash5, champ3, unique+3, boss
  const SC: Scen[] = ["trash5", "champ3", "unique", "boss"];
  const kt: string[] = [];
  const K: Record<string, Record<number, number[]>> = {};
  for (const L of [70, 99]) for (const b of [WL_AOE, WL_ST, WL_EVIS]) {
    const v = SC.map((sc) => avg([1, 2, 3, 4].map((sd) => wlKillTime(L, b, sc, sd))));
    (K[b.name] ??= {})[L] = v;
    kt.push(`L${L} ${b.name.padEnd(52)} trash5 ${v[0].toFixed(2)} champ3 ${v[1].toFixed(2)} unique+3 ${v[2].toFixed(2)} boss ${v[3].toFixed(2)}`);
  }
  const txt = `EVISCERATE ${ENV.CL_TAG ?? ""}\n` + rows.join("\n") + "\nKILL TIMES (s)\n" + kt.join("\n");
  console.log(txt);
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/v177-eviscerate${ENV.CL_TAG ?? ""}.txt`, txt + "\n");
  if (ENV.SP_ASSERT === "0") return;
  for (const L of LV) {
    const g = (k: string, s: string) => R[k][s + L];
    const ev = g("Sweep+Evis·Blood", "spread6").dps, mega = g("Sweep+Nova·Mega", "spread6").dps;
    expect(ev, `L${L} spread pack: Eviscerate competitive with Mega Slam`).toBeGreaterThan(0.75 * mega); // spread packs: same league as Mega Slam (Mega owns tight packs)
    expect(g("Sweep+Evis·Blood", "pack6").dps, `L${L} tight pack: Eviscerate within reach of Mega Slam`).toBeGreaterThan(0.45 * g("Sweep+Nova·Mega", "pack6").dps);
    const eb = g("Jab+Evis·Blood", "boss").dps, sky = g("Jab+Spearfall·Sky", "boss").dps;
    expect(eb, `L${L} boss: Eviscerate below Skybreak`).toBeLessThan(0.9 * sky);
    expect(eb, `L${L} boss: Eviscerate still a real spender`).toBeGreaterThan(1.2 * g("basic Jab·Third", "boss").dps);
    expect(ev, `L${L} spread pack: Eviscerate beats sweep only`).toBeGreaterThan(1.2 * g("basic Sweep·Full", "spread6").dps);
  }
  // archetypes stay distinct: ST still owns bosses, Eviscerate/AoE own trash
  for (const L of [70, 99]) {
    expect(K[WL_ST.name][L][3], `L${L} boss: ST fastest`).toBeLessThan(K[WL_EVIS.name][L][3]);
    expect(K[WL_EVIS.name][L][0], `L${L} trash: Eviscerate clears like the AoE build`).toBeLessThan(1.3 * K[WL_AOE.name][L][0]);
  }
}, 3000000);

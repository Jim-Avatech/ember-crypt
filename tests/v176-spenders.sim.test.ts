// v1.76 chunky spenders: spender builds vs basic-only builds (Berserker and Wildlance), stationary targets.
// SP_ASSERT=0 prints only. Writes balance-results/v176-spenders<CL_TAG>.txt
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { ENV } from "./ec17sim";
import { BAL } from "../src/balance";
// knobs (like cls-live): SP_X = JSON {"name": number | [a, b] | [a, b, cap]} on data/berserker.ts and data/wildlance.ts exports; CL_BAL = JSON on BAL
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
vi.mock("../src/data/berserker", async (orig) => knobs((await orig()) as Record<string, unknown>));
vi.mock("../src/data/wildlance", async (orig) => knobs((await orig()) as Record<string, unknown>));
if (ENV.CL_BAL) Object.assign(BAL, JSON.parse(ENV.CL_BAL));
import { spDps, type SpB, type SpOut } from "./spenderSim";
const BZ = { cls: "berserker" as const };
const U = { util: "bzk_war_shout", utilMod: "bzk_shout_rally" };
const b = (key: string, x: Record<string, unknown>): SpB => ({ key, cls: "berserker", b: { ...BZ, key, name: key, ...U, ...x } as any });
const w = (key: string, x: Record<string, unknown>, noSpend = false): SpB => ({ key, cls: "wildlance", noSpend, b: { name: key, combat: "wl_fall", combatMod: "wl_fall_sky", ult: "wl_sky", spendAt: 120, mark: true, ...x } as any });
export const SP_BUILDS: SpB[] = [
  b("BZ basic Frenzy·Savage", { main: "bzk_frenzy", mainMod: "bzk_frenzy_savage" }),
  b("BZ basic Bash·Crushing", { main: "bzk_bash", mainMod: "bzk_bash_crush" }),
  b("BZ basic Frenzy·Wide", { main: "bzk_frenzy", mainMod: "bzk_frenzy_wide" }),
  b("BZ Frenzy+Hammer·Earth", { main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", combat: "bzk_hammer", combatMod: "bzk_hammer_earth" }),
  b("BZ Bash+Hammer·Earth", { main: "bzk_bash", mainMod: "bzk_bash_crush", combat: "bzk_hammer", combatMod: "bzk_hammer_earth" }),
  b("BZ Frenzy+Leap·Heavy", { main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", combat: "bzk_leap", combatMod: "bzk_leap_heavy", leap: "dmg" }),
  b("BZ Wide+Whirlwind (ref)", { main: "bzk_frenzy", mainMod: "bzk_frenzy_wide", combat: "bzk_whirlwind", combatMod: "bzk_ww_endless" }),
  w("WL basic Jab·Third", { main: "wl_jab", mainMod: "wl_jab_third" }, true),
  w("WL basic Sweep·Full", { main: "wl_sweep", mainMod: "wl_sweep_full", mark: false }, true),
  w("WL Jab+Spearfall·Sky", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_fall", combatMod: "wl_fall_sky" }),
  w("WL Jab+Spearfall·Twin", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_fall", combatMod: "wl_fall_twin", spendAt: 40 }),
  w("WL Sweep+Nova·Mega", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_nova", combatMod: "wl_nova_mega", mark: false }),
  w("WL Sweep+Nova·Gather", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_nova", combatMod: "wl_nova_gather", spendAt: 40, mark: false }),
  w("WL Jab+Lance·Over (ref)", { main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_lance", combatMod: "wl_lance_over" }),
];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export function measure(L: number, sb: SpB, scn: "boss" | "pack6", seeds: number) {
  const rs: SpOut[] = Array.from({ length: seeds }, (_, i) => spDps(L, sb, scn, i + 1));
  const k = (f: keyof SpOut) => avg(rs.map((r) => r[f]));
  return { dps: k("dps"), spendShare: k("spendShare"), perCast: k("perCast"), perBasic: k("perBasic"), perFury: k("perFury"), casts: k("casts"), perSpHit: k("perSpHit"), perBasicHit: k("perBasicHit") };
}
it("v1.76 spenders vs basics", () => {
  const LV = (ENV.EC_LV || "60,80,99").split(",").map(Number);
  const S = Number(ENV.CL_SEEDS || 3);
  const keys = ENV.SP_KEYS ? ENV.SP_KEYS.split(",") : null;
  const rows: string[] = [];
  const R: Record<string, Record<string, ReturnType<typeof measure>>> = {};
  for (const sb of SP_BUILDS.filter((x) => !keys || keys.some((k) => x.key.includes(k)))) {
    R[sb.key] = {};
    for (const scn of ["boss", "pack6"] as const) {
      const cells = LV.map((L) => { const m = measure(L, sb, scn, S); R[sb.key][scn + L] = m; return `L${L} ${m.dps.toFixed(0).padStart(7)}/s sp${(100 * m.spendShare).toFixed(0).padStart(3)}% cast x${m.perBasic ? (m.perCast / m.perBasic).toFixed(1) : "-"} hit x${m.perBasicHit ? (m.perSpHit / m.perBasicHit).toFixed(1) : "-"}`; });
      rows.push(`${sb.key.padEnd(24)} ${scn.padEnd(5)} ` + cells.join(" | "));
    }
  }
  const txt = "SPENDERS " + (ENV.CL_TAG ?? "") + "\n" + rows.join("\n");
  console.log(txt);
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/v176-spenders${ENV.CL_TAG ?? ""}.txt`, txt + "\n");
  if (ENV.SP_ASSERT === "0" || keys) return;
  // v1.76 goals: the Wildlance slam spenders pay off like Frenzy + Hammer does (per cast several times a basic hit, and the
  // spender build clearly ahead of the basic-only build), without touching the basic builds.
  for (const L of LV) {
    const g = (k: string, s: string) => R[k][s + L];
    const jab = g("WL basic Jab·Third", "boss"), sweep = g("WL basic Sweep·Full", "pack6");
    const sky = g("WL Jab+Spearfall·Sky", "boss"), twin = g("WL Jab+Spearfall·Twin", "boss"), mega = g("WL Sweep+Nova·Mega", "boss"), megaP = g("WL Sweep+Nova·Mega", "pack6");
    expect(sky.perCast / sky.perBasic, `L${L} Skybreak cast vs a jab`).toBeGreaterThan(7.5);
    expect(mega.perCast / mega.perBasic, `L${L} Mega Slam cast vs a sweep hit`).toBeGreaterThan(7.5);
    expect(twin.perCast / twin.perBasic, `L${L} Twin Fall cast vs a jab`).toBeGreaterThan(4);
    expect(sky.dps, `L${L} Skybreak build vs jab only (boss)`).toBeGreaterThan(1.35 * jab.dps);
    expect(twin.dps, `L${L} Twin Fall build vs jab only (boss)`).toBeGreaterThan(1.35 * jab.dps);
    expect(megaP.dps, `L${L} Mega Slam build vs sweep only (pack)`).toBeGreaterThan(1.35 * sweep.dps);
    const fz = g("BZ basic Frenzy·Savage", "boss"), fh = g("BZ Frenzy+Hammer·Earth", "boss");
    expect(fh.dps, `L${L} Frenzy + Hammer vs Frenzy only (boss)`).toBeGreaterThan(1.35 * fz.dps);
    // one cast is chunky, not a wipe: a Skybreak is well under a pit-24 boss (checked in v176-pit) and under 15x a jab
    expect(sky.perCast / sky.perBasic, `L${L} Skybreak is not absurd`).toBeLessThan(15);
  }
}, 3000000);

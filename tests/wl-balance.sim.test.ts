// Dec 9 2026 Wildlance balance proposal sim. Run: npx vitest run tests/wl-balance.sim.test.ts (WL_PROP=1 for the proposal numbers)
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import { ENV } from "./ec17sim";
import { floorPower, floorSecs, killT, measure, survive, type Res, type Scn } from "./wlBalanceSim";
import { ARCH, BUILDS, WEAPON_BUILDS } from "./wlBuilds";
import { PROPOSAL_BAL, PROPOSAL_BASES, PROPOSAL_WL } from "./wlProposal";
import { BAL } from "../src/balance";
import { BASE_BY_ID } from "../src/data/items";

vi.mock("../src/data/wildlance", async (orig) => {
  const o = (await orig()) as Record<string, unknown>;
  const env = (globalThis as any).process?.env ?? {};
  if (!env.WL_PROP) return o;
  const { PROPOSAL_WL: P } = await import("./wlProposal");
  const off = new Set(String(env.WL_OFF ?? "").split(","));
  return { ...o, ...Object.fromEntries(Object.entries(P(o)).filter(([k]) => !off.has(k))) };
});
void PROPOSAL_WL;
if (ENV.WL_PROP) {
  Object.assign(BAL, PROPOSAL_BAL, ENV.WL_BAL ? JSON.parse(ENV.WL_BAL) : {});
  for (const [id, v] of Object.entries(PROPOSAL_BASES)) Object.assign(BASE_BY_ID[id] as object, v);
}

const SC: Scn[] = ["boss", "champ3", "tight6", "loose6"];
it("wildlance build table", () => {
  const LV = (ENV.EC_LV || "30,50,70").split(",").map(Number);
  const SEEDS = [1, 2];
  const only = ENV.WL_ONLY ? new Set(ENV.WL_ONLY.split(",")) : null;
  const all = ENV.WL_SET === "arch" ? ARCH : [...BUILDS, ...WEAPON_BUILDS, ...ARCH];
  const list = all.filter((b) => !only || only.has(b.key));
  const out: Record<string, Record<number, { r: Record<Scn, Res>; power: number; kt: Record<Scn, number>; floor: number; surv?: ReturnType<typeof survive> }>> = {};
  for (const b of list) {
    out[b.key] = {};
    for (const L of LV) {
      const r = {} as Record<Scn, Res>;
      for (const s of SC) {
        const rs = SEEDS.map((sd) => measure(L, b, s, sd));
        r[s] = { dps: avg(rs.map((x) => x.dps)), surgePerS: avg(rs.map((x) => x.surgePerS)), ultPerMin: avg(rs.map((x) => x.ultPerMin)), combatPerMin: avg(rs.map((x) => x.combatPerMin)), hp: rs[0].hp };
      }
      const kt = {} as Record<Scn, number>;
      for (const s of SC) kt[s] = avg([1, 2, 3].map((sd) => killT(L, b, s, sd)));
      out[b.key][L] = { r, power: floorPower(r), kt, floor: floorSecs(kt), ...(b.key.startsWith("W-") || b.key.startsWith("A") || b.key === "D" || b.key === "U-ward" ? { surv: survive(L, b) } : {}) };
    }
  }
  const label = ENV.WL_PROP ? "proposal" : "current";
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/wl-${label}${ENV.WL_TAG ?? ""}.json`, JSON.stringify({ label, names: Object.fromEntries(list.map((b) => [b.key, b.name])), out }, null, 1));
  const base = out.D ?? out["A1-thrower"];
  const lines: string[] = [];
  for (const b of list) {
    const row = LV.map((L) => {
      const x = out[b.key][L];
      const d = base?.[L];
      const rel = (a: number, c?: number) => (c ? Math.round((100 * a) / c) : 0);
      return `L${L} ST ${rel(x.r.boss.dps, d?.r.boss.dps)} champ ${rel(x.r.champ3.dps, d?.r.champ3.dps)} tight ${rel(x.r.tight6.dps, d?.r.tight6.dps)} loose ${rel(x.r.loose6.dps, d?.r.loose6.dps)} | power ${rel(x.power, d?.power)} | floor ${x.floor.toFixed(1)}s (${rel(d?.floor ?? 0, x.floor)}) kt ${SC.map((q) => x.kt[q].toFixed(1)).join("/")} | surge/s ${x.r.boss.surgePerS.toFixed(0)}`;
    });
    lines.push(`${b.key.padEnd(14)} ${row.join("  ||  ")}`);
  }
  console.log(`WL ${label} (D = 100)\n` + lines.join("\n"));
}, 1800000);
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

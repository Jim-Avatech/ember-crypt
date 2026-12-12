// Dec 9 2026: Wizard / Berserker archetypes against LIVE enemies. CL_X = JSON knobs on data/wizard.ts and
// data/berserker.ts exports: {"name": number | [a, b] (a + b per level after 1) | [a, b, cap] | {"sg": [k, g]} (Wizard
// spellGrow)}. CL_BAL = JSON on BAL. CL_PROP=1 applies tests/clsProposal.ts. Writes balance-results/cls-live-<label>.json.
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import { ENV } from "./ec17sim";
import { DEATH_S, LIVE_FLOOR, RECOVER_S, liveFight, type Live, type LiveScn } from "./clsLiveSim";
import { ARCH, DIAG } from "./clsBuilds";
import { BAL } from "../src/balance";
async function knobs(o: Record<string, unknown>, mod: "wizard" | "berserker") {
  const env = (globalThis as any).process?.env ?? {};
  const { PROPOSAL_X, PROPOSAL_BAL } = await import("./clsProposal");
  void PROPOSAL_BAL;
  const X = { ...(env.CL_PROP ? PROPOSAL_X[mod] : {}), ...(env.CL_X ? JSON.parse(env.CL_X) : {}) } as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(X)) {
    if (!(k in o)) continue;
    if (typeof v === "number") out[k] = v;
    else if (Array.isArray(v)) { const [a, b, c] = v as number[]; out[k] = (l: number) => { const x = a + b * (Math.max(1, l) - 1); return c === undefined ? x : Math.min(c, x); }; }
    else if (v && typeof v === "object" && "sg" in v) { const [kk, gg] = (v as { sg: number[] }).sg; out[k] = (o.spellGrow as (a: number, b: number) => unknown)(kk, gg); }
  }
  return { ...o, ...out };
}
vi.mock("../src/data/wizard", async (orig) => knobs((await orig()) as Record<string, unknown>, "wizard"));
vi.mock("../src/data/berserker", async (orig) => knobs((await orig()) as Record<string, unknown>, "berserker"));
const { PROPOSAL_BAL } = await import("./clsProposal");
if (ENV.CL_PROP) Object.assign(BAL, PROPOSAL_BAL);
if (ENV.CL_BAL) Object.assign(BAL, JSON.parse(ENV.CL_BAL));

const KEYS = ENV.CL_KEYS ? ENV.CL_KEYS.split(",") : ARCH.map((b) => b.key);
const SC: LiveScn[] = ["pack", "champ", "boss"];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("live class archetypes", () => {
  const LV = (ENV.EC_LV || "30,50,70").split(",").map(Number);
  const out: Record<string, Record<number, { sc: Record<LiveScn, Live>; fight: number; eff: number; lostPct: number; refills: number; deaths: number; share: Record<string, number>; bossShare: Record<string, number>; casts: Record<string, number>; stacks: number; wrathUp: number }>> = {};
  for (const b of [...ARCH, ...DIAG].filter((x) => KEYS.includes(x.key))) {
    out[b.key] = {};
    for (const L of LV) {
      const sc = {} as Record<LiveScn, Live>;
      for (const s of SC) {
        const rs = Array.from({ length: Number(ENV.CL_SEEDS || 10) }, (_, i) => i + 1).map((sd) => liveFight(L, b, s, sd));
        const keys = (Object.keys(rs[0]) as (keyof Live)[]).filter((k) => k !== "dmg" && k !== "casts");
        const merge = (f: "dmg" | "casts") => { const o: Record<string, number> = {}; for (const r of rs) for (const [k, v] of Object.entries(r[f])) o[k] = (o[k] ?? 0) + v / rs.length; return o; };
        sc[s] = { ...(Object.fromEntries(keys.map((k) => [k, avg(rs.map((r) => r[k] as number))])) as unknown as Live), dmg: merge("dmg"), casts: merge("casts") };
      }
      const share: Record<string, number> = {}; const castsF: Record<string, number> = {};
      for (const s of SC) { for (const [k, v] of Object.entries(sc[s].dmg)) share[k] = (share[k] ?? 0) + LIVE_FLOOR[s] * v; for (const [k, v] of Object.entries(sc[s].casts)) castsF[k] = (castsF[k] ?? 0) + LIVE_FLOOR[s] * v; }
      const tot = Object.values(share).reduce((a, v) => a + v, 0) || 1;
      for (const k of Object.keys(share)) share[k] = Math.round((1000 * share[k]) / tot) / 10;
      const bossShare: Record<string, number> = {}; { const bt = Object.values(sc.boss.dmg).reduce((a, v) => a + v, 0) || 1; for (const [k, v] of Object.entries(sc.boss.dmg)) bossShare[k] = Math.round((1000 * v) / bt) / 10; }
      const sum = (k: keyof Live) => SC.reduce((a, s) => a + LIVE_FLOOR[s] * (sc[s][k] as number), 0);
      const fight = sum("t"), refills = sum("refills"), deaths = sum("deaths");
      out[b.key][L] = { sc, fight, lostPct: sum("lostPct"), refills, deaths, eff: fight + RECOVER_S * refills + DEATH_S * deaths, share, bossShare, casts: castsF, stacks: sum("stacks") / 13, wrathUp: sum("wrathUp") / 13 };
    }
  }
  const label = (ENV.CL_PROP ? "proposal" : "current") + (ENV.CL_TAG ?? "");
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/cls-live-${label}.json`, JSON.stringify(out, null, 1));
  const lines = Object.entries(out).map(([k, v]) => `${k.padEnd(11)} ` + LV.map((L) => { const x = v[L]; return `L${L} eff ${x.eff.toFixed(1)}s fight ${x.fight.toFixed(0)} pots ${x.refills.toFixed(1)} die ${x.deaths.toFixed(2)} t ${SC.map((s) => x.sc[s].t.toFixed(1)).join("/")} util ${SC.map((s) => x.sc[s].util.toFixed(0)).join("/")}`; }).join(" | "));
  console.log(`LIVE ${label}\n` + lines.join("\n"));
}, 3000000);

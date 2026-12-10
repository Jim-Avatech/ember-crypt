// Dec 9 evening: the archetype test against LIVE enemies (real AI, charges, shoves, chill, damage). WL_PROP=1 = proposal.
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { it, vi } from "vitest";
import { ENV } from "./ec17sim";
import { DEATH_S, LIVE_FLOOR, RECOVER_S, liveFight, type Live, type LiveOpt, type LiveScn } from "./wlBalanceSim";
import { ARCH } from "./wlBuilds";
import { PROPOSAL_BAL, PROPOSAL_BASES } from "./wlProposal";
import { BAL } from "../src/balance";
import { BASE_BY_ID } from "../src/data/items";
vi.mock("../src/data/wildlance", async (orig) => {
  const o = (await orig()) as Record<string, unknown>;
  const env = (globalThis as any).process?.env ?? {};
  const { PROPOSAL_WL: P, extraWL } = await import("./wlProposal");
  if (!env.WL_PROP) return { ...o, ...extraWL() };
  return { ...o, ...P(o), ...extraWL() };
});
if (ENV.WL_BAL && !ENV.WL_PROP) Object.assign(BAL, JSON.parse(ENV.WL_BAL));
if (ENV.WL_BASES) for (const [id, v] of Object.entries(JSON.parse(ENV.WL_BASES) as Record<string, object>)) Object.assign(BASE_BY_ID[id] as object, v);
if (ENV.WL_PROP) {
  Object.assign(BAL, PROPOSAL_BAL, ENV.WL_BAL ? JSON.parse(ENV.WL_BAL) : {});
  for (const [id, v] of Object.entries(PROPOSAL_BASES)) Object.assign(BASE_BY_ID[id] as object, v);
}
const KEYS = ENV.WL_KEYS ? ENV.WL_KEYS.split(",") : ["A1-thrower", "A2-reaver", "A3-warden", "A4-rh-tempest", "A3-wd-2h", "A1-thr-jav"];
const W = ARCH.find((x) => x.key === "A3-warden")!;
const DIAG = [
  { ...W, key: "d-wd-tempest", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { ...W, key: "d-wd-stoke", util: "wl_tempo", utilMod: "wl_tempo_stoke" },
  { ...W, key: "d-wd-nofield", combat: undefined, combatMod: undefined },
  { ...W, key: "d-wd-sweep", main: "wl_sweep", mainMod: "wl_sweep_full" },
  { ...ARCH.find((x) => x.key === "A2-reaver")!, key: "d-rv-ward", util: "wl_ward", utilMod: "wl_ward_hard" },
  { ...ARCH.find((x) => x.key === "A2-reaver")!, key: "d-rv-mark", util: "wl_mark", utilMod: "wl_mark_deep" },
] as typeof ARCH;
const SC: LiveScn[] = ["pack", "champ", "boss"];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("live archetypes", () => {
  const LV = (ENV.EC_LV || "30,50,70").split(",").map(Number);
  const opt: LiveOpt = ENV.WL_LIVEOPT ? JSON.parse(ENV.WL_LIVEOPT) : {};
  const out: Record<string, Record<number, { sc: Record<LiveScn, Live>; fight: number; eff: number; lostPct: number; refills: number; deaths: number }>> = {};
  for (const b of [...ARCH, ...DIAG].filter((x) => KEYS.includes(x.key))) {
    out[b.key] = {};
    for (const L of LV) {
      const sc = {} as Record<LiveScn, Live>;
      for (const s of SC) {
        const rs = Array.from({ length: Number(ENV.WL_SEEDS || 10) }, (_, i) => i + 1).map((sd) => liveFight(L, b, s, sd, opt));
        sc[s] = { t: avg(rs.map((r) => r.t)), lostPct: avg(rs.map((r) => r.lostPct)), shoves: avg(rs.map((r) => r.shoves)), chillS: avg(rs.map((r) => r.chillS)), kiteS: avg(rs.map((r) => r.kiteS)), walkS: avg(rs.map((r) => r.walkS)), hits: avg(rs.map((r) => r.hits)), refills: avg(rs.map((r) => r.refills)), deaths: avg(rs.map((r) => r.deaths)) };
      }
      const fight = SC.reduce((a, s) => a + LIVE_FLOOR[s] * sc[s].t, 0);
      const lostPct = SC.reduce((a, s) => a + LIVE_FLOOR[s] * sc[s].lostPct, 0);
      const refills = SC.reduce((a, s) => a + LIVE_FLOOR[s] * sc[s].refills, 0);
      const deaths = SC.reduce((a, s) => a + LIVE_FLOOR[s] * sc[s].deaths, 0);
      out[b.key][L] = { sc, fight, lostPct, refills, deaths, eff: fight + RECOVER_S * refills + DEATH_S * deaths };
    }
  }
  const label = (ENV.WL_PROP ? "proposal" : "current") + (ENV.WL_TAG ?? "");
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/wl-live-${label}.json`, JSON.stringify(out, null, 1));
  const lines = Object.entries(out).map(([k, v]) => `${k.padEnd(14)} ` + LV.map((L) => { const x = v[L]; return `L${L} fight ${x.fight.toFixed(0)}s lost ${x.lostPct.toFixed(0)}% pots ${x.refills.toFixed(1)} die ${x.deaths.toFixed(2)} eff ${x.eff.toFixed(0)}s shoves ${SC.map((s) => x.sc[s].shoves.toFixed(1)).join("/")} chill ${SC.map((s) => x.sc[s].chillS.toFixed(1)).join("/")} t ${SC.map((s) => x.sc[s].t.toFixed(1)).join("/")}`; }).join(" || "));
  console.log(`LIVE ${label}\n` + lines.join("\n"));
}, 1800000);

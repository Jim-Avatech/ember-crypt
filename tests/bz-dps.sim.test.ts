// Berserker single-target / pack DPS per Basic and per rank (balance/bz-archetypes). Prints a table; writes balance-results/bz-dps<TAG>.json
// @ts-ignore node types are not in this project
import { mkdirSync, writeFileSync } from "node:fs";
import { it } from "vitest";
import { ENV } from "./ec17sim";
import { dps, type CB } from "./clsLiveSim";
import { ARCH } from "./clsBuilds";
const BZ = { cls: "berserker" as const };
const U = { util: "bzk_war_shout", utilMod: "bzk_shout_rally" };
// Basics alone with War Shout up (no Combat, no Ultimate) so the Basic is what is measured
const BASICS: CB[] = [
  { ...BZ, key: "Frenzy", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", ...U },
  { ...BZ, key: "Frenzy-wide", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_wide", ...U },
  { ...BZ, key: "Bash", name: "", main: "bzk_bash", mainMod: "bzk_bash_crush", ...U },
  { ...BZ, key: "Cleave", name: "", main: "bzk_cleave", mainMod: "bzk_cleave_circle", ...U },
  { ...BZ, key: "Cleave-double", name: "", main: "bzk_cleave", mainMod: "bzk_cleave_double", ...U },
];
const COMBOS: CB[] = [
  { ...BZ, key: "Frenzy+Leap", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", combat: "bzk_leap", combatMod: "bzk_leap_heavy", leap: "dmg", ...U },
  { ...BZ, key: "Frenzy+Hammer", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", combat: "bzk_hammer", combatMod: "bzk_hammer_earth", ...U },
  { ...BZ, key: "Frenzy+Whirl", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_wide", combat: "bzk_whirlwind", combatMod: "bzk_ww_endless", ...U },
  { ...BZ, key: "Frenzy+Quake", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", ult: "bzk_quake", ultMod: "bzk_quake_tremors", ...U },
  { ...BZ, key: "Frenzy+Chains", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", ult: "bzk_chains", ultMod: "bzk_chains_more", ...U },
  { ...BZ, key: "Frenzy+Wrath", name: "", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", ult: "bzk_wrath", ultMod: "bzk_wrath_rage", ...U },
];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
it("bz dps", () => {
  const LV = (ENV.EC_LV || "30,50,70").split(",").map(Number);
  const S = Number(ENV.CL_SEEDS || 4);
  const out: Record<string, unknown> = {};
  const rows: string[] = [];
  const SET = ENV.DPS_KEYS ? ARCH.filter((b) => ENV.DPS_KEYS!.split(",").includes(b.key)) : [...BASICS, ...COMBOS];
  for (const b of SET) for (const scn of ["boss", "pack6"] as const) {
    const cells = LV.map((L) => { const rs = Array.from({ length: S }, (_, i) => dps(L, b, scn, i + 1)); return { L, dps: avg(rs.map((r) => r.dps)), ias: avg(rs.map((r) => r.ias)), stacks: avg(rs.map((r) => r.stacks)), by: rs[0].by }; });
    out[`${b.key}/${scn}`] = cells;
    rows.push(`${b.key.padEnd(15)} ${scn.padEnd(6)} ` + cells.map((c) => `L${c.L} ${c.dps.toFixed(0).padStart(6)}/s ias ${(c.ias * 100).toFixed(0)}% stk ${c.stacks.toFixed(1)}`).join(" | "));
  }
  mkdirSync("balance-results", { recursive: true });
  writeFileSync(`balance-results/bz-dps${ENV.CL_TAG ?? ""}.json`, JSON.stringify(out, null, 1));
  console.log("DPS\n" + rows.join("\n"));
}, 3000000);

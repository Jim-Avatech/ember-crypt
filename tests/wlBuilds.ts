// Dec 9 2026 Wildlance build list for the balance proposal sim (tests/wl-balance.sim.test.ts)
import type { WB } from "./wlBalanceSim";
const D: WB = { key: "D", name: "Dominant: Splinter Skewer + Twin Fall + Tempo·Surge + Tempest", main: "wl_skewer", mainMod: "wl_skewer_splinter", combat: "wl_fall", combatMod: "wl_fall_twin", util: "wl_tempo", utilMod: "wl_tempo_surge", ult: "wl_tempest", ultMod: "wl_tempest_barrage" };
const v = (key: string, name: string, o: Partial<WB>): WB => ({ ...D, key, name, ...o });
export const BUILDS: WB[] = [
  D,
  // utility swaps
  v("U-stoke", "D, Tempo·Stoke instead of ·Surge", { utilMod: "wl_tempo_stoke" }),
  v("U-tempo0", "D, plain Tempo (no mod)", { utilMod: undefined }),
  v("U-mark", "D, Mark·Deep instead of Tempo", { util: "wl_mark", utilMod: "wl_mark_deep" }),
  v("U-markfocus", "D, Mark·Hunter's Focus", { util: "wl_mark", utilMod: "wl_mark_focus" }),
  v("U-ward", "D, Ward·Hardened instead of Tempo", { util: "wl_ward", utilMod: "wl_ward_hard" }),
  // combat swaps (rest as D)
  v("C-fall0", "Spearfall, Fallout", { combatMod: "wl_fall_fallout" }),
  v("C-fallsky", "Spearfall, Skybreak (spend-all at 120)", { combatMod: "wl_fall_sky", spendAt: 120 }),
  v("C-novamega", "Nova, Mega Slam (spend-all at 120)", { combat: "wl_nova", combatMod: "wl_nova_mega", spendAt: 120 }),
  v("C-novafield", "Nova, Spearfield", { combat: "wl_nova", combatMod: "wl_nova_field" }),
  v("C-novagather", "Nova, Gathering", { combat: "wl_nova", combatMod: "wl_nova_gather" }),
  v("C-lanceover", "Splitting Lance, Overcharge (spend-all at 120)", { combat: "wl_lance", combatMod: "wl_lance_over", spendAt: 120 }),
  v("C-lanceseek", "Splitting Lance, Seeking Bolts", { combat: "wl_lance", combatMod: "wl_lance_seek" }),
  v("C-lancelong", "Splitting Lance, Long Burst", { combat: "wl_lance", combatMod: "wl_lance_long" }),
  v("C-none", "No Combat skill (points into Utility)", { combat: undefined, combatMod: undefined }),
  // basic swaps (rest as D)
  v("B-pierce", "Skewer, Piercing", { mainMod: "wl_skewer_pierce" }),
  v("B-heavy", "Skewer, Heavy", { mainMod: "wl_skewer_heavy" }),
  v("B-third", "Jab, Third Beat", { main: "wl_jab", mainMod: "wl_jab_third" }),
  v("B-flurry", "Jab, Flurry", { main: "wl_jab", mainMod: "wl_jab_flurry" }),
  v("B-sweepfull", "Sweep, Full Sweep", { main: "wl_sweep", mainMod: "wl_sweep_full" }),
  v("B-sweepdbl", "Sweep, Double Sweep", { main: "wl_sweep", mainMod: "wl_sweep_double" }),
  // basic-only (no Combat; Stoke is the bar payoff)
  v("O-splinter", "Basic-only: Splinter Skewer + Stoke + Tempest", { combat: undefined, combatMod: undefined, utilMod: "wl_tempo_stoke" }),
  v("O-flurry", "Basic-only: Flurry Jab + Stoke + Tempest", { main: "wl_jab", mainMod: "wl_jab_flurry", combat: undefined, combatMod: undefined, utilMod: "wl_tempo_stoke" }),
  v("O-third", "Basic-only: Third Beat Jab + Stoke + Skypiercer", { main: "wl_jab", mainMod: "wl_jab_third", combat: undefined, combatMod: undefined, utilMod: "wl_tempo_stoke", ult: "wl_sky", ultMod: "wl_sky_heavy" }),
  v("O-sweep", "Basic-only: Full Sweep + Stoke + Tempest", { main: "wl_sweep", mainMod: "wl_sweep_full", combat: undefined, combatMod: undefined, utilMod: "wl_tempo_stoke" }),
  // ultimate swaps (rest as D)
  v("X-none", "D without an Ultimate", { ult: undefined, ultMod: undefined }),
  v("X-tempwide", "Tempest, Wider Storm", { ultMod: "wl_tempest_wide" }),
  v("X-skyheavy", "Skypiercer, Heavier", { ult: "wl_sky", ultMod: "wl_sky_heavy" }),
  v("X-skybeam", "Skypiercer, Longer Beam", { ult: "wl_sky", ultMod: "wl_sky_beam" }),
  v("X-convover", "Convergence, Overflow", { ult: "wl_conv", ultMod: "wl_conv_over" }),
  v("X-convprism", "Convergence, Prism Nova", { ult: "wl_conv", ultMod: "wl_conv_prism" }),
];
/** weapon test: the same two builds on each base and tier */
const MELEE: WB = { key: "M", name: "Melee bruiser: Third Beat Jab + Field Nova + Ward·Hardened + Tempest", main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_nova", combatMod: "wl_nova_field", util: "wl_ward", utilMod: "wl_ward_hard", ult: "wl_tempest", ultMod: "wl_tempest_barrage" };
export const WEAPON_BUILDS: WB[] = [];
for (const tier of ["plain", "rare"] as const) for (const [wk, weapon, shield] of [["glaive", "glaive", false], ["halberd", "halberd", false], ["jav+sh", "javelin", true]] as const) {
  WEAPON_BUILDS.push({ ...D, key: `W-D-${wk}-${tier}`, name: `D on ${wk} (${tier})`, weapon, shield, tier });
  WEAPON_BUILDS.push({ ...MELEE, key: `W-M-${wk}-${tier}`, name: `Melee on ${wk} (${tier})`, weapon, shield, tier });
}

/** the proposal's archetypes (and close variants), all on the SAME rare weapon rolls: glaive for the 2H builds, javelin + rare shield for the Warden */
const G = { weapon: "glaive" as const, tier: "rare" as const };
const J = { weapon: "javelin" as const, shield: true, tier: "rare" as const };
export const ARCH: WB[] = [
  { key: "A1-thrower", name: "Skirmisher (2H throws): Splinter Skewer + Twin Fall + Tempo·Surge + Tempest", ...G, main: "wl_skewer", mainMod: "wl_skewer_splinter", combat: "wl_fall", combatMod: "wl_fall_twin", util: "wl_tempo", utilMod: "wl_tempo_surge", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A1-thr-jav", name: "Skirmisher on javelin + shield", ...J, main: "wl_skewer", mainMod: "wl_skewer_splinter", combat: "wl_fall", combatMod: "wl_fall_twin", util: "wl_tempo", utilMod: "wl_tempo_surge", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A1-thr-lance", name: "Skirmisher with Seeking Lance", ...G, main: "wl_skewer", mainMod: "wl_skewer_splinter", combat: "wl_lance", combatMod: "wl_lance_seek", util: "wl_tempo", utilMod: "wl_tempo_surge", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A2-reaver", name: "Reaver (2H melee): Full Sweep + Mega Slam + Tempo·Stoke + Tempest", ...G, main: "wl_sweep", mainMod: "wl_sweep_full", combat: "wl_nova", combatMod: "wl_nova_mega", spendAt: 120, util: "wl_tempo", utilMod: "wl_tempo_stoke", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A2-rv-field", name: "Reaver with Spearfield + Mark", ...G, main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_nova", combatMod: "wl_nova_field", util: "wl_mark", utilMod: "wl_mark_deep", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A2-rv-sky", name: "Reaver: Third Beat Jab + Skybreak + Tempo·Stoke + Skypiercer", ...G, main: "wl_jab", mainMod: "wl_jab_third", combat: "wl_fall", combatMod: "wl_fall_sky", spendAt: 120, util: "wl_tempo", utilMod: "wl_tempo_stoke", ult: "wl_sky", ultMod: "wl_sky_heavy" },
  { key: "A3-warden", name: "Warden (javelin + shield): Flurry Jab + Spearfield + Ward·Hardened + Convergence·Prism", ...J, main: "wl_jab", mainMod: "wl_jab_flurry", combat: "wl_nova", combatMod: "wl_nova_field", util: "wl_ward", utilMod: "wl_ward_hard", ult: "wl_conv", ultMod: "wl_conv_prism" },
  { key: "A3-wd-thorn", name: "Warden with Ward·Thorned", ...J, main: "wl_jab", mainMod: "wl_jab_flurry", combat: "wl_nova", combatMod: "wl_nova_field", util: "wl_ward", utilMod: "wl_ward_thorn", ult: "wl_conv", ultMod: "wl_conv_prism" },
  { key: "A3-wd-2h", name: "Warden build on a glaive (no shield)", ...G, main: "wl_jab", mainMod: "wl_jab_flurry", combat: "wl_nova", combatMod: "wl_nova_field", util: "wl_ward", utilMod: "wl_ward_hard", ult: "wl_conv", ultMod: "wl_conv_prism" },
  { key: "A4-rhythm", name: "Rhythm (Basic-only): Flurry Jab + Tempo·Stoke + Convergence·Prism", ...G, main: "wl_jab", mainMod: "wl_jab_flurry", util: "wl_tempo", utilMod: "wl_tempo_stoke", ult: "wl_conv", ultMod: "wl_conv_prism" },
  { key: "A4-rh-tempest", name: "Rhythm with Tempest", ...G, main: "wl_jab", mainMod: "wl_jab_flurry", util: "wl_tempo", utilMod: "wl_tempo_stoke", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
  { key: "A4-rh-splinter", name: "Rhythm, ranged: Splinter Skewer + Tempo·Stoke + Tempest", ...G, main: "wl_skewer", mainMod: "wl_skewer_splinter", util: "wl_tempo", utilMod: "wl_tempo_stoke", ult: "wl_tempest", ultMod: "wl_tempest_barrage" },
];

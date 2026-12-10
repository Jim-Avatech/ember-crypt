// Dec 9 2026 Wizard / Berserker archetypes for the moving-enemy test (tests/clsLiveSim.ts). Proposal work only.
import type { CB } from "./clsLiveSim";
export const ARCH: CB[] = [
  // Berserker (two swords, the EC-17 set)
  { key: "B1-whirl", cls: "berserker", name: "Whirler: Wide Frenzy + Whirlwind·Endless Spin + War Shout + Earthquake·Tremors", main: "bzk_frenzy", mainMod: "bzk_frenzy_wide", combat: "bzk_whirlwind", combatMod: "bzk_ww_endless", util: "bzk_war_shout", utilMod: "bzk_shout_surge", ult: "bzk_quake", ultMod: "bzk_quake_tremors" },
  { key: "B2-hammer", cls: "berserker", name: "Hammer: Savage Frenzy + Hammer·Earthbreaker + Iron Skin·Hardened + Unbridled Wrath·Rage", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage", combat: "bzk_hammer", combatMod: "bzk_hammer_earth", util: "bzk_iron_skin", utilMod: "bzk_iron_hard", ult: "bzk_wrath", ultMod: "bzk_wrath_rage" },
  { key: "B3-leaper", cls: "berserker", name: "Leaper: Full Circle Cleave + Leap·Heavy Landing + War Shout + Chain Blades·More Blades", main: "bzk_cleave", mainMod: "bzk_cleave_circle", combat: "bzk_leap", combatMod: "bzk_leap_heavy", util: "bzk_war_shout", utilMod: "bzk_shout_surge", ult: "bzk_chains", ultMod: "bzk_chains_more" },
  { key: "B4-control", cls: "berserker", name: "Controller: Shockwave Bash + Hammer·Aftershock + Ground Stomp·Quake + Earthquake·Stagger", main: "bzk_bash", mainMod: "bzk_bash_shock", combat: "bzk_hammer", combatMod: "bzk_hammer_after", util: "bzk_stomp", utilMod: "bzk_stomp_quake", ult: "bzk_quake", ultMod: "bzk_quake_stagger" },
  // Basic-only diagnostics (no Combat skill: nothing spends the bar)
  { key: "B5-basic", cls: "berserker", name: "Basic-only: Shockwave Bash + Ground Stomp·Quake + Unbridled Wrath·Rage", main: "bzk_bash", mainMod: "bzk_bash_shock", util: "bzk_stomp", utilMod: "bzk_stomp_quake", ult: "bzk_wrath", ultMod: "bzk_wrath_rage" },
  // Wizard (rare Battle Staff + the EC-17 armour)
  { key: "W1-pyro", cls: "wizard", ranged: true, name: "Pyro: Ember Bolt·Blast + Meteor·Crater + Familiar·Inferno + Rain of Fire·Firestorm", main: "wiz_ember_bolt", mainMod: "wiz_ember_blast", combat: "wiz_meteor", combatMod: "wiz_meteor_crater", util: "wiz_familiar", utilMod: "wiz_fam_inferno", ult: "wiz_rain", ultMod: "wiz_rain_firestorm" },
  { key: "W2-storm", cls: "wizard", ranged: true, name: "Storm: Spark·Fork + Chain Lightning·Surge + Energy Ward·Overcharge + Thunderstorm·Tempest", main: "wiz_spark", mainMod: "wiz_spark_fork", combat: "wiz_chain", combatMod: "wiz_chain_surge", util: "wiz_ward", utilMod: "wiz_ward_overcharge", ult: "wiz_storm", ultMod: "wiz_storm_tempest" },
  { key: "W3-frost", cls: "wizard", ranged: true, name: "Frost: Frost Bolt·Rime + Frost Orb·Deep Freeze + Ice Wall·Permafrost + Hail·Blizzard", main: "wiz_frost_bolt", mainMod: "wiz_frost_rime", combat: "wiz_frost_orb", combatMod: "wiz_orb_freeze", util: "wiz_ice_wall", utilMod: "wiz_wall_permafrost", ult: "wiz_hail", ultMod: "wiz_hail_blizzard" },
  { key: "W5-basic", cls: "wizard", ranged: true, name: "Basic-only: Spark·Fork + Familiar·Spark + Thunderstorm·Tempest", main: "wiz_spark", mainMod: "wiz_spark_fork", util: "wiz_familiar", utilMod: "wiz_fam_spark", ult: "wiz_storm", ultMod: "wiz_storm_tempest" },
];
/** one-change variants used to find what holds an archetype back */
const C = ARCH.find((b) => b.key === "B4-control")!;
export const DIAG: CB[] = [
  { ...C, key: "d-c-frenzy", main: "bzk_frenzy", mainMod: "bzk_frenzy_savage" },
  { ...C, key: "d-c-earth", combatMod: "bzk_hammer_earth" },
  { ...C, key: "d-c-wrath", ult: "bzk_wrath", ultMod: "bzk_wrath_rage" },
  { ...C, key: "d-c-iron", util: "bzk_iron_skin", utilMod: "bzk_iron_hard" },
  { ...C, key: "d-c-tremor", ultMod: "bzk_quake_tremors" },
];

/**
 * v1.33: display-only copy for the Wizard skill panel. Numbers come from the formulas in wizard.ts
 * and, where the short effect() text is silent, from the combat code in spells.ts. Nothing here
 * changes skill behavior or values.
 *
 * Frost Orb's Storm modifier: wizard.ts scales the zap interval with rank, but combat uses a
 * flat 0.45s. The panel shows 0.45s so it matches what actually happens.
 */
import { modUnlockLevel, type SkillDef, type SkillModDef } from "./skills";
import {
  ARC_PCT, ARC_TARGETS, ASH_SLOW, BACKFIRE_PCT, BASIC_GAIN, CINDER_CHILL, CINDER_FIRE_TAKEN, COMBAT_COST,
  COMET_FROST_CHILL, DEEP_FREEZE_BURST, DEEP_FREEZE_CHILL_MUL, DEEP_FREEZE_DAMP, EMBER_STORM_CHAIN,
  FAM_RATE, FLARE_BURN_PCT, FLARE_BURN_T, FROSTBITE_CHILL, HAIL_DUR, HAIL_R, HAIL_TICK, OVERCHARGE_ABSORB,
  PERMAFROST_DEF, RAIN_DUR, RAIN_R, RAIN_TICK, SHOCK_CHAIN_PCT, STATIC_CHILL, STATIC_LIGHT_TAKEN, STORM_DUR,
  STORM_R, STORM_RATE, THAW_PCT, THAW_R, THUNDERFALL_N, THUNDERFALL_PCT, WILDFIRE_BURN_PCT, WIZ_CHAIN_NEXT,
  WIZ_METEOR_R, WIZ_ORB_DUR, WIZ_ORB_R, WIZ_ORB_TICK, WIZ_ULT_CD,
  emberBoltK, famDur, famK, frostBoltChill, frostBoltK, hailK, rainK, sparkK, stormK, wallDefPct, wallDur,
  wardAbsorb, wardDur, wizChainHits, wizChainK, wizMeteorBurnK, wizMeteorK, wizOrbChill, wizOrbDamp, wizOrbK,
} from "./wizard";

export const ELEM_WORD = { fire: "Fire", light: "Lightning", cold: "Cold" } as const;

/** Combat uses a flat 0.45s for Frost Orb Storm zaps (wizard.ts effect() would scale this). */
export const ORB_STORM_EVERY = 0.45;

export const RAIN_WAVES = Math.round(RAIN_DUR / RAIN_TICK);
export const HAIL_WAVES = Math.round(HAIL_DUR / HAIL_TICK);

export const ELEM_ICON: Record<"fire" | "light" | "cold", string> = {
  fire: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.5 4.2-2.2 6.4-2.2 9.2 0 1.6 1.1 2.6 2.2 2.6s2.2-1 2.2-2.6c0-1.2-.4-2.3-.8-3.4 2.8 1.5 4.8 4.3 4.8 7.5 0 3.9-3 7-6.2 7s-6.2-3.1-6.2-7C5.8 9.3 10.2 6 12 2z"/></svg>',
  light: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.2 2 3.8 14.2h7.2L8.6 22 20.2 9.2h-7.1L13.2 2z"/></svg>',
  cold: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.2 6.2l15.6 11.6M4.2 17.8 19.8 6.2M12 5.2l-2-1.6M12 5.2l2-1.6M12 18.8l-2 1.6M12 18.8l2 1.6M6.2 7.6l-2.2.2M6.2 7.6l.6 2.1M17.8 7.6l2.2.2M17.8 7.6l-.6 2.1M6.2 16.4l-2.2-.2M6.2 16.4l.6-2.1M17.8 16.4l2.2-.2M17.8 16.4l-.6-2.1"/></svg>',
};

export const pct = (k: number) => Math.round(k * 100);
export const pcts = (k: number) => `${pct(k)}%`;

export function modsInUnlockOrder(skill: SkillDef): SkillModDef[] {
  return (skill.mods ?? []).slice().sort((a, b) => {
    const d = modUnlockLevel(skill, a.id) - modUnlockLevel(skill, b.id);
    return d !== 0 ? d : a.name.localeCompare(b.name);
  });
}

export function craterRadius(m: number) {
  return WIZ_METEOR_R * (1.15 + 0.02 * m);
}
export function craterBurnT(m: number) {
  return 3 + 0.15 * m;
}

function radNext(a: number, b: number) {
  if (Math.abs(a - b) < 1e-9) return null;
  const d = Math.round(a * 10) === Math.round(b * 10) ? 2 : 1;
  return `${a.toFixed(d)} → ${b.toFixed(d)}`;
}
function secNext(a: number, b: number) {
  if (Math.abs(a - b) < 1e-9) return null;
  const d = Math.round(a * 10) === Math.round(b * 10) ? 2 : 1;
  return `${a.toFixed(d)}s → ${b.toFixed(d)}s`;
}

/** Current (or level-1 preview) description of a Wizard skill. */
export function skillNow(id: string, l: number): string {
  l = Math.max(1, l);
  switch (id) {
    case "wiz_ember_bolt":
      return `Hits for ${pcts(emberBoltK(l))} base damage. Generates ${BASIC_GAIN} Arcane.`;
    case "wiz_spark":
      return `Hits for ${pcts(sparkK(l))} base damage. Generates ${BASIC_GAIN} Arcane.`;
    case "wiz_frost_bolt":
      return `Hits for ${pcts(frostBoltK(l))} base damage and chills for ${frostBoltChill(l).toFixed(1)}s. Generates ${BASIC_GAIN} Arcane.`;
    case "wiz_meteor":
      return `Hits for ${pcts(wizMeteorK(l))} base damage. Adds ${pcts(wizMeteorBurnK(l) * 3)} burning damage over 3 seconds. Radius ${WIZ_METEOR_R}. Costs ${COMBAT_COST} Arcane.`;
    case "wiz_chain":
      return `Hits for ${pcts(wizChainK(l))} base damage on the first target, then ${pcts(wizChainK(l) * WIZ_CHAIN_NEXT)} on each later jump (${wizChainHits(l)} hits). Costs ${COMBAT_COST} Arcane.`;
    case "wiz_frost_orb":
      return `Hits for ${pcts(wizOrbK(l))} base damage per second (${pcts(wizOrbK(l) * WIZ_ORB_TICK)} every ${WIZ_ORB_TICK}s) for ${WIZ_ORB_DUR}s, radius ${WIZ_ORB_R}. Chills for ${wizOrbChill(l).toFixed(1)}s. Enemies deal ${wizOrbDamp(l)}% less damage. Costs ${COMBAT_COST} Arcane.`;
    case "wiz_familiar":
      return `Hits for ${pcts(famK(l))} base damage per shot, every ${FAM_RATE}s for ${famDur(l).toFixed(1)}s. No Arcane cost.`;
    case "wiz_ward":
      return `Absorbs ${wardAbsorb(l)}% of incoming hits for ${wardDur(l).toFixed(1)}s. No Arcane cost.`;
    case "wiz_ice_wall":
      return `+${wallDefPct(l)}% defense for ${wallDur(l).toFixed(1)}s. Attackers are chilled. No Arcane cost.`;
    case "wiz_rain":
      return `Each wave hits for ${pcts(rainK(l))} base damage (${RAIN_WAVES} waves over ${RAIN_DUR}s, radius ${RAIN_R}). Adds ${pcts(rainK(l) * 0.25)} burning damage over 3 seconds each wave. ${WIZ_ULT_CD}s cooldown.`;
    case "wiz_storm":
      return `Each strike hits for ${pcts(stormK(l))} base damage, once every ${STORM_RATE}s for ${STORM_DUR}s (radius ${STORM_R}). ${WIZ_ULT_CD}s cooldown.`;
    case "wiz_hail":
      return `Each wave hits for ${pcts(hailK(l))} base damage (${HAIL_WAVES} waves over ${HAIL_DUR}s, radius ${HAIL_R}) and chills for 1.2s. ${WIZ_ULT_CD}s cooldown.`;
    default:
      return "";
  }
}

/** "Next level: …" line, or empty if nothing numeric changes. `l` is the current rank (0 if unlearned). */
export function skillNext(id: string, l: number): string {
  const from = Math.max(1, l);
  const to = from + 1;
  const bits: string[] = [];
  const dmg = (va: number, vb: number, label = "") => {
    if (pct(va) === pct(vb)) return;
    bits.push(`${label ? label + " " : ""}${pcts(va)} → ${pcts(vb)}`);
  };
  const plain = (va: string | number, vb: string | number, suffix: string, label: string) => {
    if (va === vb) return;
    bits.push(`${label} ${va}${suffix} → ${vb}${suffix}`);
  };
  switch (id) {
    case "wiz_ember_bolt": dmg(emberBoltK(from), emberBoltK(to)); break;
    case "wiz_spark": dmg(sparkK(from), sparkK(to)); break;
    case "wiz_frost_bolt":
      dmg(frostBoltK(from), frostBoltK(to), "Damage");
      plain(frostBoltChill(from).toFixed(1), frostBoltChill(to).toFixed(1), "s", "chill");
      break;
    case "wiz_meteor":
      dmg(wizMeteorK(from), wizMeteorK(to), "Impact");
      dmg(wizMeteorBurnK(from) * 3, wizMeteorBurnK(to) * 3, "Burn");
      break;
    case "wiz_chain":
      dmg(wizChainK(from), wizChainK(to), "First hit");
      dmg(wizChainK(from) * WIZ_CHAIN_NEXT, wizChainK(to) * WIZ_CHAIN_NEXT, "later jumps");
      plain(wizChainHits(from), wizChainHits(to), "", "hits");
      break;
    case "wiz_frost_orb":
      dmg(wizOrbK(from), wizOrbK(to), "Per second");
      plain(wizOrbChill(from).toFixed(1), wizOrbChill(to).toFixed(1), "s", "chill");
      plain(wizOrbDamp(from), wizOrbDamp(to), "%", "enemies deal");
      break;
    case "wiz_familiar":
      dmg(famK(from), famK(to), "Per shot");
      plain(famDur(from).toFixed(1), famDur(to).toFixed(1), "s", "duration");
      break;
    case "wiz_ward":
      plain(wardAbsorb(from), wardAbsorb(to), "%", "Absorb");
      plain(wardDur(from).toFixed(1), wardDur(to).toFixed(1), "s", "duration");
      break;
    case "wiz_ice_wall":
      plain(wallDefPct(from), wallDefPct(to), "%", "Defense");
      plain(wallDur(from).toFixed(1), wallDur(to).toFixed(1), "s", "duration");
      break;
    case "wiz_rain":
      dmg(rainK(from), rainK(to), "Per wave");
      dmg(rainK(from) * 0.25, rainK(to) * 0.25, "Burn");
      break;
    case "wiz_storm":
      dmg(stormK(from), stormK(to), "Per strike");
      break;
    case "wiz_hail":
      dmg(hailK(from), hailK(to), "Per wave");
      break;
  }
  return bits.length ? "Next level: " + bits.join(". ") : "";
}

/** Current (or rank-1 preview) description of a Wizard modifier. `sl` is the parent skill rank. */
export function modNow(modId: string, ml: number, sl: number): string {
  sl = Math.max(1, sl);
  ml = Math.max(1, ml);
  switch (modId) {
    case "wiz_ember_blast":
      return `The bolt also explodes for 45% of the hit (${pcts(emberBoltK(sl) * 0.45)} base) in a ${(1.1 + 0.04 * ml).toFixed(1)} radius, and applies 25% of the hit (${pcts(emberBoltK(sl) * 0.25)}) as burning damage over 3 seconds.`;
    case "wiz_ember_arc":
      return `Arcs to ${ARC_TARGETS} more enemies at ${Math.round(ARC_PCT * 100)}% of the hit (${pcts(emberBoltK(sl) * ARC_PCT)} base each).`;
    case "wiz_ember_cinder":
      return `Chills for ${CINDER_CHILL}s. Chilled enemies take +${Math.round(CINDER_FIRE_TAKEN * 100)}% fire damage.`;
    case "wiz_spark_flare":
      return `Adds ${Math.round(FLARE_BURN_PCT * 100)}% of the bolt (${pcts(sparkK(sl) * FLARE_BURN_PCT)}) as burning damage over ${FLARE_BURN_T} seconds.`;
    case "wiz_spark_fork":
      return `A second bolt jumps to a nearby enemy for +15% of the hit (${pcts(sparkK(sl) * 1.15)} base) within ${(3.6 + 0.1 * ml).toFixed(1)} tiles${ml >= 10 ? ". Two jumps." : ". One jump; a second jump at modifier rank 10."}`;
    case "wiz_spark_static":
      return `Chills for ${STATIC_CHILL}s. Chilled enemies take +${Math.round(STATIC_LIGHT_TAKEN * 100)}% lightning damage.`;
    case "wiz_frost_thaw":
      return `A fire splash for ${Math.round(THAW_PCT * 100)}% of the hit (${pcts(frostBoltK(sl) * THAW_PCT)} base), radius ${THAW_R.toFixed(1)}.`;
    case "wiz_frost_shock":
      return `Pierces 1 enemy, then chains once for ${Math.round(SHOCK_CHAIN_PCT * 100)}% of the hit (${pcts(frostBoltK(sl) * SHOCK_CHAIN_PCT)} base).`;
    case "wiz_frost_rime":
      return `A frost burst for 35% of the hit (${pcts(frostBoltK(sl) * 0.35)} base), radius ${(1.0 + 0.05 * ml).toFixed(1)}, chilling nearby enemies.`;
    case "wiz_meteor_crater":
      return `Widens the blast to a radius of ${craterRadius(ml).toFixed(2)} and extends the burn to ${craterBurnT(ml).toFixed(1)} seconds, for ${pcts(wizMeteorBurnK(sl) * craterBurnT(ml))} burning damage over that time. The impact damage is unchanged.`;
    case "wiz_meteor_thunderfall":
      return `The impact chains lightning to ${THUNDERFALL_N} enemies at ${Math.round(THUNDERFALL_PCT * 100)}% of the impact (${pcts(wizMeteorK(sl) * THUNDERFALL_PCT)} base each).`;
    case "wiz_meteor_cometfrost":
      return `${COMET_FROST_CHILL}s chill and icy slowing ground.`;
    case "wiz_chain_wildfire":
      return `Each jump applies ${Math.round(WILDFIRE_BURN_PCT * 100)}% of that hit as burning damage over 3 seconds (${pcts(wizChainK(sl) * WILDFIRE_BURN_PCT)} on the first jump, ${pcts(wizChainK(sl) * WIZ_CHAIN_NEXT * WILDFIRE_BURN_PCT)} on later jumps).`;
    case "wiz_chain_surge":
      return `+10% damage. First hit ${pcts(wizChainK(sl) * 1.1)}, later jumps ${pcts(wizChainK(sl) * WIZ_CHAIN_NEXT * 1.1)}. The 25% later-hit cap is unchanged.`;
    case "wiz_chain_frostbite":
      return `${FROSTBITE_CHILL}s chill per jump. The last hit also bursts for 35% of the first hit (${pcts(wizChainK(sl) * 0.35)} base cold).`;
    case "wiz_orb_comet":
      return `When the orb ends it explodes for ${pcts(wizOrbK(sl) * 2.2)} base fire damage, radius ${(WIZ_ORB_R + 0.4 + 0.05 * ml).toFixed(1)}, and applies ${pcts(wizOrbK(sl) * 3)} burning damage over 3 seconds.`;
    case "wiz_orb_storm":
      return `A lightning zap for ${pcts(wizOrbK(sl))} base damage every ${ORB_STORM_EVERY}s while the orb flies.`;
    case "wiz_orb_freeze":
      return `Chill becomes ${(wizOrbChill(sl) * DEEP_FREEZE_CHILL_MUL).toFixed(1)}s. Enemies deal an extra ${DEEP_FREEZE_DAMP}% less damage (${wizOrbDamp(sl) + DEEP_FREEZE_DAMP}% less total). At the end, a burst for ${pcts(wizOrbK(sl) * 1.6)} base cold that can freeze normal monsters for ${DEEP_FREEZE_BURST}s. Bosses and elites resist a full freeze.`;
    case "wiz_fam_inferno":
      return `Shots also apply 20% of the hit (${pcts(famK(sl) * 0.2)}) as burning damage over 2 seconds.`;
    case "wiz_fam_spark":
      return `The familiar hurls lightning instead of fire. Each shot still hits for ${pcts(famK(sl))} base damage.`;
    case "wiz_fam_frost":
      return `The familiar's shots are cold, still ${pcts(famK(sl))} base damage, and chill for 1.0s (no freeze).`;
    case "wiz_ward_backfire":
      return `${Math.round(BACKFIRE_PCT * 100)}% of the damage absorbed is thrown back as fire.`;
    case "wiz_ward_overcharge":
      return `+${OVERCHARGE_ABSORB}% absorb (${wardAbsorb(sl) + OVERCHARGE_ABSORB}%, capped at 65%). When the ward breaks it bursts in a lightning nova for ${pcts(emberBoltK(sl))} base damage, radius 2.2.`;
    case "wiz_ward_glacial":
      return `Attackers are chilled for 1.2s.`;
    case "wiz_wall_searing":
      return `Attackers take a fire sting for ${pcts(emberBoltK(sl) * 0.3)} base damage and ${pcts(emberBoltK(sl) * 0.3 * 0.2)} burning damage over 2 seconds.`;
    case "wiz_wall_static":
      return `Attackers take a lightning sting for ${pcts(emberBoltK(sl) * 0.3)} base damage.`;
    case "wiz_wall_permafrost":
      return `+${PERMAFROST_DEF}% defense (total +${wallDefPct(sl) + PERMAFROST_DEF}%).`;
    case "wiz_rain_firestorm":
      return `Waves hit 20% harder (${pcts(rainK(sl) * 1.2)} base each) and the burn lasts 4 seconds (${pcts(rainK(sl) * 1.2 * 0.25)} burning damage over 4 seconds each wave).`;
    case "wiz_rain_emberstorm":
      return `Each wave chains to a nearby enemy at ${Math.round(EMBER_STORM_CHAIN * 100)}% (${pcts(rainK(sl) * EMBER_STORM_CHAIN)} base).`;
    case "wiz_rain_ashice":
      return `${Math.round(ASH_SLOW * 100)}% slow on anything the rain hits.`;
    case "wiz_storm_firestrike":
      return `Strikes become fire and apply 20% of the hit (${pcts(stormK(sl) * 0.2)}) as burning damage over 2 seconds.`;
    case "wiz_storm_tempest":
      return `+20% strike damage (${pcts(stormK(sl) * 1.2)} base per strike).`;
    case "wiz_storm_frozen":
      return `Strikes also chill for 1.0s.`;
    case "wiz_hail_molten":
      return `Each wave applies 25% of the hit (${pcts(hailK(sl) * 0.25)}) as burning damage over 2 seconds.`;
    case "wiz_hail_charged":
      return `Each wave also throws a lightning zap for 40% of the tick (${pcts(hailK(sl) * 0.4)} base).`;
    case "wiz_hail_blizzard":
      return `The hail can freeze normal monsters for 0.6s. Bosses and elites resist a full freeze.`;
    default:
      return "";
  }
}

/** "Next level: …" for a modifier, or empty if rank does not change any number. */
export function modNext(modId: string, ml: number, sl: number): string {
  sl = Math.max(1, sl);
  const from = Math.max(1, ml);
  const to = from + 1;
  const bits: string[] = [];
  switch (modId) {
    case "wiz_ember_blast": {
      const r = radNext(1.1 + 0.04 * from, 1.1 + 0.04 * to);
      if (r) bits.push("radius " + r);
      break;
    }
    case "wiz_spark_fork": {
      const r = radNext(3.6 + 0.1 * from, 3.6 + 0.1 * to);
      if (r) bits.push("jump range " + r + " tiles");
      if (from < 10 && to >= 10) bits.push("gains a second jump");
      break;
    }
    case "wiz_frost_rime": {
      const r = radNext(1.0 + 0.05 * from, 1.0 + 0.05 * to);
      if (r) bits.push("radius " + r);
      break;
    }
    case "wiz_meteor_crater": {
      const r = radNext(craterRadius(from), craterRadius(to));
      const t = secNext(craterBurnT(from), craterBurnT(to));
      if (r) bits.push("radius " + r);
      if (t) bits.push("Burn " + t);
      if (pct(wizMeteorBurnK(sl) * craterBurnT(from)) !== pct(wizMeteorBurnK(sl) * craterBurnT(to))) {
        bits.push(`Total burn ${pcts(wizMeteorBurnK(sl) * craterBurnT(from))} → ${pcts(wizMeteorBurnK(sl) * craterBurnT(to))}`);
      }
      break;
    }
    case "wiz_orb_comet": {
      const r = radNext(WIZ_ORB_R + 0.4 + 0.05 * from, WIZ_ORB_R + 0.4 + 0.05 * to);
      if (r) bits.push("radius " + r);
      break;
    }
    case "wiz_orb_storm":
      // Combat interval is flat; rank does not change the displayed 0.45s.
      break;
    default:
      break;
  }
  return bits.length ? "Next level: " + bits.join(". ") : "";
}

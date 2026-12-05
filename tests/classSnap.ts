// v1.39: a deterministic play-through of each existing class (fixed random numbers, fixed gear and skills), used to
// prove the Berserker release leaves the Barbarian, Amazon, Sorceress and Wizard exactly as they were.
// The fixture tests/fixtures/v139-class-snapshot.json was made from v1.38 (main 39bb9a1) with this same file;
// v140-class-snapshot.json from v1.40 (attack speed now also speeds up Whirlwind and Leap Attack).
import { makeItem, CLASS_DROP_WEIGHTS } from "../src/data/items";
import { DUMMY_PACK_POS, DUMMY_POS, Game, type GameEvents, type Monster } from "../src/game";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Plan { cls: "barbarian" | "amazon" | "sorceress" | "wizard"; skills: Record<string, number>; gear: Record<string, string>; casts: string[]; base: { str: number; dex: number; vit: number; ene: number } }
export const PLANS: Plan[] = [
  { cls: "barbarian", skills: { bash: 8, frenzy: 8, double_swing: 5, whirlwind: 6, leap_attack: 5, shout: 4, battle_orders: 4, sword_mastery: 6, iron_skin: 3, natural_resistance: 3, increased_speed: 2 },
    gear: { main: "sword", off: "sword", chest: "armor" }, base: { str: 90, dex: 60, vit: 60, ene: 10 },
    casts: ["bash", "frenzy", "frenzy", "frenzy", "double_swing", "whirlwind", "leap_attack", "shout", "battle_orders", "bash"] },
  { cls: "barbarian", skills: { bash: 5, frenzy: 5, whirlwind: 5 }, gear: { main: "great_sword", chest: "armor" }, base: { str: 150, dex: 100, vit: 50, ene: 10 },
    casts: ["frenzy", "frenzy", "whirlwind", "bash"] },
  { cls: "amazon", skills: { magic_arrow: 6, fire_arrow: 5, cold_arrow: 4, multiple_shot: 4, critical_strike: 3, dodge: 3, penetrate: 2 }, gear: { main: "short_bow", off: "arrows", chest: "armor" }, base: { str: 40, dex: 90, vit: 50, ene: 30 },
    casts: ["magic_arrow", "fire_arrow", "cold_arrow", "multiple_shot", "magic_arrow"] },
  { cls: "sorceress", skills: { fire_bolt: 8, frozen_orb: 3, ice_bolt: 6, charged_bolt: 5 }, gear: { main: "battle_staff", chest: "armor" }, base: { str: 10, dex: 25, vit: 30, ene: 120 },
    casts: ["fire_bolt", "ice_bolt", "charged_bolt", "frozen_orb", "fire_bolt"] },
  { cls: "wizard", skills: { wiz_ember_bolt: 8, wiz_spark: 6, wiz_frost_bolt: 6, wiz_meteor: 5, wiz_chain: 4, wiz_ward: 3, wiz_rain: 3 }, gear: { main: "battle_staff", chest: "armor" }, base: { str: 10, dex: 25, vit: 30, ene: 150 },
    casts: ["wiz_ember_bolt", "wiz_spark", "wiz_frost_bolt", "wiz_meteor", "wiz_ember_bolt", "wiz_ember_bolt", "wiz_chain", "wiz_ward", "wiz_rain"] },
];

export function snapshot(): unknown {
  const real = Math.random;
  const out: unknown[] = [];
  try {
    for (const [i, plan] of PLANS.entries()) {
      Math.random = seeded(1000 + i);
      const g = new Game(events, null, 77, { cls: plan.cls, name: "Snap" });
      const p = g.player;
      p.level = 24;
      p.base = { ...plan.base };
      p.skills = { ...plan.skills };
      p.equip = {};
      for (const [slot, base] of Object.entries(plan.gear)) (p.equip as Record<string, unknown>)[slot] = makeItem(base, 24);
      p.skillPoints = 0;
      g.goTown(true);
      const d0 = g.derived();
      p.hp = d0.maxHp;
      p.mana = d0.maxMana;
      p.resource = 60;
      let total = 0;
      const gg = g as unknown as { dummyHit: (m: Monster, n: number) => void };
      const orig = gg.dummyHit.bind(g);
      gg.dummyHit = (m, n) => {
        total += n;
        orig(m, n);
      };
      const single = g.monsters.find((m) => m.dummy && Math.hypot(m.x - DUMMY_POS.x, m.y - DUMMY_POS.y) < 0.2)!;
      const pack = g.monsters.filter((m) => m.dummy && DUMMY_PACK_POS.some((h) => Math.hypot(m.x - h.x, m.y - h.y) < 0.2));
      const log: unknown[] = [];
      for (const [k, id] of plan.casts.entries()) {
        const m = k % 2 ? pack[0] : single;
        p.x = m.x - 1.2;
        p.y = m.y;
        p.fx = 1;
        p.fy = 0;
        p.action = null;
        const ok = g.castSkill(id, g.derived());
        for (let t = 0; t < 72; t++) g.update(1 / 60, idle);
        log.push({ id, ok, total, mana: Math.round(p.mana * 100) / 100, res: Math.round((p.resource ?? 0) * 100) / 100, stacks: p.frenzy.stacks, buffs: g.timedBuffs().map((b) => `${b.id}:${b.left.toFixed(2)}`) });
      }
      const d = g.derived();
      out.push({ cls: plan.cls, derived: { ...d, hands: d.hands.map((h) => ({ ...h })) }, log, mpPots: p.mpPots, dual: g.canDualWield(), uses: g.usesMana(), bar: g.hasResourceBar(), resMax: g.resourceMax() });
    }
    // drop weights of every class that existed before v1.39
    out.push({ weights: { barbarian: CLASS_DROP_WEIGHTS.barbarian, amazon: CLASS_DROP_WEIGHTS.amazon, sorceress: CLASS_DROP_WEIGHTS.sorceress, wizard: CLASS_DROP_WEIGHTS.wizard } });
  } finally {
    Math.random = real;
  }
  return JSON.parse(JSON.stringify(out));
}

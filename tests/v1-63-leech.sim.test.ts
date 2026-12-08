// v1.63 life leech retune for the v1.55 durability pass. A realistic Berserker (tests/ec17sim.ts: the level 99 metrics loadout
// with 9% + 8% life leech, scaled down at lower levels) swings at stationary harmless monsters; life is held at half so no
// leech is lost to a full bar. Reported: life leeched per second as % of max life, old drains vs the new ones in BAL, next to
// the damage those same monsters deal per second (% of life) when they fight back. No cap is coded anywhere: only drains.
import { expect, it } from "vitest";
import { Game } from "../src/game";
import { BAL } from "../src/balance";
import { buildMonsters, events, floorFor, incoming, makeHero, seeded, SWEEP, type Scen } from "./ec17sim";
import { packLine } from "./furySim";

const OLD = { leechTierDrain: { normal: 1, champion: 0.75, unique: 0.5, boss: 1 / 3, final: 0.2 } };

function leechPerSec(L: number, scen: Scen, seed: number, secs = 6): number {
  const g = new Game(events, null, 11 + seed, { cls: "berserker", name: "" });
  const floor = floorFor(L);
  g.goDungeon(floor);
  makeHero(g, L, SWEEP);
  const p = g.player;
  const { cx, cy } = packLine(g.level, 1.3);
  const ms = buildMonsters(g, floor, scen, cx, cy, seeded(seed * 31 + 5));
  for (const m of ms) {
    m.def = { ...m.def, speed: 0, specials: undefined, shot: undefined, behavior: "melee" } as typeof m.def;
    m.dmgMin = 0; m.dmgMax = 0; m.state = "chase"; m.fuse = -1;
    m.hp = m.maxHp = m.maxHp * 50; // nothing dies inside the window: leech per second, not per fight
  }
  const home = ms.map((m) => ({ x: m.x, y: m.y }));
  g.monsters = ms; g.allies = []; g.projectiles = [];
  const maxHp = g.derived().maxHp;
  const input = { mx: 0, my: 0, mag: 0, attack: true, skills: [false, false, false] };
  const dt = 1 / 60;
  for (let f = 0; f * dt < secs; f++) {
    p.hp = maxHp / 2; p.moveTarget = null; p.x = cx; p.y = cy;
    const bz = (p.bz ??= { shout: 0, iron: 0, wrath: 0, leap2: 0 }); bz.shout = 999; bz.iron = 999;
    g.update(dt, input);
    ms.forEach((m, i) => { m.x = home[i].x; m.y = home[i].y; m.kx = 0; m.ky = 0; m.state = "chase"; m.stunT = 0; m.frozenT = 0; });
  }
  return (100 * (g.atkLeechGot.hp + g.spellLeechGot.hp)) / secs / maxHp;
}
const withDrain = <T>(over: Record<string, unknown> | null, fn: () => T): T => {
  const keep = BAL.leechTierDrain;
  if (over) (BAL as Record<string, unknown>).leechTierDrain = over.leechTierDrain;
  try { return fn(); } finally { BAL.leechTierDrain = keep; }
};

it("v1.63 leech: elites return less per second, plain packs unchanged", () => {
  const rows: string[] = [];
  const SC: Scen[] = ["trash5", "champ3", "unique", "boss"];
  for (const L of [30, 60, 99]) {
    const before = SC.map((s) => withDrain(OLD, () => [1, 2].reduce((a, sd) => a + leechPerSec(L, s, sd), 0) / 2));
    const after = SC.map((s) => withDrain(null, () => [1, 2].reduce((a, sd) => a + leechPerSec(L, s, sd), 0) / 2));
    const inc = SC.map((s) => incoming(L, s, 1, 12).avgDpsPct);
    expect(Math.abs(after[0] - before[0])).toBeLessThan(before[0] * 0.1 + 0.2); // plain monsters: same drain (Math.random in combat, so not exact)
    for (let i = 1; i < 4; i++) expect(after[i], `L${L} ${SC[i]}`).toBeLessThan(before[i] + 1e-9);
    rows.push(`L${L} F${floorFor(L)}  leech %life/s before ${before.map((x) => x.toFixed(1)).join("/")}  after ${after.map((x) => x.toFixed(1)).join("/")}  | incoming %life/s ${inc.map((x) => x.toFixed(1)).join("/")}  (trash5/champ3/unique/boss)`);
  }
  console.log("LEECH\n" + rows.join("\n"));
}, 600000);

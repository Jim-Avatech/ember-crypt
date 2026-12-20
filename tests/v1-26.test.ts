// v1.26: shared burning damage-over-time, and mixed open / tunnel / linear floor layouts.
import { describe, expect, it } from "vitest";
import { isTower, towerFloor } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { fireBoltK, meteorBurnK, meteorK } from "../src/data/sorc";
import {
  BURN_DUR,
  BURN_TICK,
  BOSS_EASE0,
  CURVE_DMG0,
  CURVE_DMG_POW,
  CURVE_HP0,
  CURVE_HP_POW,
  Game,
  SAVE_VERSION,
  TOWER_HP_GROWTH,
  type GameEvents,
  type Monster,
  migrateSave,
} from "../src/game";
import { bfs, entranceStairs, exitStairs, generateLevel, idx, isFloor, layoutStyleFor, type MapStyle } from "../src/map";
import { Rng } from "../src/rng";
import { spellHit } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

function sorc(level: number, skills: Record<string, number>, ene = 200, seed = 26) {
  const g = new Game(events, null, seed, { cls: "sorceress", name: "Tess" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  return g;
}

function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = {
    ...proto,
    id: Math.floor(Math.random() * 1e9),
    x: proto.x,
    y: proto.y,
    state: "chase" as const,
    hp: 1e7,
    maxHp: 1e7,
    defense: 0,
    kx: 0,
    ky: 0,
    elite: 0 as const,
    ...extra,
  } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}

function tick(g: Game, seconds: number) {
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i++) g.update(1 / 60, idle);
}

describe("v1.26 release", () => {
  it("version, patch note on top, cache v63, save version unchanged", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[6-9]|[3-9]\d)/);
    const note = PATCH_NOTES.find((n) => n.version === "1.26")!;
    expect(note.title).toMatch(/Burning|mixed/i);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/burn/i);
    expect(txt).toMatch(/Meteor/i);
    expect(txt).toMatch(/linear|Tower|variety|open/i);
    expect(txt).not.toMatch(/1\.24/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(63|6[4-9]|[7-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });

  it("difficulty curve constants are unchanged", () => {
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.26 burning DoT", () => {
  it("is a shared mechanic (not hard-coded to one class) and is not saved", () => {
    expect(BURN_DUR).toBe(3);
    expect(BURN_TICK).toBe(0.5);
    expect(gameSrc).toMatch(/applyBurn\(/);
    expect(gameSrc).not.toMatch(/cls === ["']sorceress["'][^\n]{0,80}applyBurn/);
    expect(gameSrc).not.toMatch(/applyBurn[^\n]{0,80}cls ===/);
    const g = sorc(24, { meteor: 10 });
    g.goDungeon(1);
    const m = stillMon(g);
    g.applyBurn(m, 40, 2);
    expect(JSON.stringify(g.toSave())).not.toMatch(/burnTick|"burn":/);
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    expect(new Game(events, migrateSave(raw)!, 26).player.cls).toBe("sorceress");
  });

  it("follows the monster after it leaves burning ground, and refreshes while it stands in it", () => {
    const g = sorc(24, { meteor: 10 });
    g.goDungeon(1);
    const m = stillMon(g, { x: 20, y: 20 });
    g.patches.push({ x: 20, y: 20, r: 1.5, t: 0, life: 3, dps: 40, elem: "fire", tick: 0, id: 9 });
    tick(g, 0.55);
    expect(m.burn?.dps).toBe(40);
    expect(m.burn!.t).toBeGreaterThan(2);
    const hpAfterApply = m.hp;
    // walk out of the patch; the burn stays on the monster
    m.x = 40;
    m.y = 40;
    tick(g, 1.1);
    expect(m.burn).toBeTruthy();
    expect(m.hp).toBeLessThan(hpAfterApply);
    // wait out the rest of the burn
    tick(g, BURN_DUR + 0.6);
    expect(m.burn).toBeFalsy();
  });

  it("Meteor's impact and burning ground apply it; bosses and elites take it", () => {
    const g = sorc(24, { meteor: 20 });
    g.goDungeon(1);
    const pack = stillMon(g, { x: 12, y: 12 });
    const elite = stillMon(g, { x: 12.4, y: 12, elite: 2 });
    const boss = stillMon(g, { x: 11.6, y: 12, def: { ...g.monsters[0].def, rank: "boss", speed: 0, dmgMin: 0, dmgMax: 0 } });
    const burn = spellHit(g, "fire", meteorBurnK(20));
    g.spells.push({ k: "meteor", x: 12, y: 12, t: 0, delay: 0.05, dmg: 50, burn });
    tick(g, 0.2);
    expect(pack.burn?.dps).toBeCloseTo(burn, 5);
    expect(elite.burn?.dps).toBeCloseTo(burn, 5);
    expect(boss.burn?.dps).toBeCloseTo(burn, 5);
    const hpE = elite.hp;
    const hpB = boss.hp;
    tick(g, 1.1);
    expect(elite.hp).toBeLessThan(hpE);
    expect(boss.hp).toBeLessThan(hpB);
  });

  it("Meteor time-to-kill stays competitive with Fire Bolt once the burn is counted", () => {
    const L = 24;
    const g = sorc(L, { meteor: 20, fire_bolt: 20 });
    g.goDungeon(20);
    const pack = g.monsters.find((m) => m.def.rank === "normal" && !m.elite && !m.dummy);
    expect(pack).toBeTruthy();
    const impact = spellHit(g, "fire", meteorK(20));
    const burnDps = spellHit(g, "fire", meteorBurnK(20));
    const burnTotal = burnDps * BURN_DUR;
    const meteorTotal = impact + burnTotal;
    const bolt = spellHit(g, "fire", fireBoltK(20));
    const dt = g.castTime();
    const meteorDelay = 0.5;
    const packHp = pack!.maxHp;
    const boltHits = Math.ceil((packHp + 0.01) / bolt);
    const boltTtk = boltHits * dt;
    // time until the rock lands, then burn ticks every 0.5s; if the impact already kills, TTK is just the delay
    const leftover = packHp - impact;
    const meteorTtk =
      leftover <= 0 ? meteorDelay : meteorDelay + Math.min(BURN_DUR, Math.ceil(leftover / (burnDps * BURN_TICK)) * BURN_TICK);
    console.log(
      "v1.26 TTK report",
      JSON.stringify({
        L,
        ene: 200,
        staff: true,
        packHp,
        fireBolt: Math.round(bolt),
        boltHits,
        fireBoltTtkS: +boltTtk.toFixed(2),
        meteorImpact: Math.round(impact),
        meteorBurnDps: Math.round(burnDps),
        meteorBurnTotal: Math.round(burnTotal),
        meteorTotal: Math.round(meteorTotal),
        meteorTtkS: +meteorTtk.toFixed(2),
        meteorVsBoltTotal: +(meteorTotal / bolt).toFixed(2),
        castTimeS: +dt.toFixed(3),
        burnDur: BURN_DUR,
      }),
    );
    expect(impact).toBeGreaterThan(bolt);
    expect(meteorTotal).toBeGreaterThan(bolt * 1.5);
    // speed-aware: even with the 0.5s fall, Meteor should not be slower than ~three Fire Bolts on a pack member
    expect(meteorTtk).toBeLessThanOrEqual(boltTtk * 1.5 + 0.05);
    expect(meteorTtk).toBeGreaterThan(0);
  });
});

describe("v1.26 mixed rooms and linear floors", () => {
  it("a generateLevel(seed) with no floor stays the original cluster and is deterministic", () => {
    const a = generateLevel(1234);
    const b = generateLevel(1234);
    expect(a.style).toBe("cluster");
    expect([...a.tiles]).toEqual([...b.tiles]);
    expect(a.rooms.length).toBeGreaterThanOrEqual(8);
  });

  it("the same seed and floor always make the same layout", () => {
    for (const floor of [1, 25, 45, 70, towerFloor(3)]) {
      const a = generateLevel(9001 + floor * 17, floor);
      const b = generateLevel(9001 + floor * 17, floor);
      expect([...a.tiles]).toEqual([...b.tiles]);
      expect(a.style).toBe(b.style);
    }
  });

  it("layoutStyleFor: Act I is mostly cluster, Acts II–III lean open, later acts mix, the Tower is linear", () => {
    const count = (floor: number, n = 60) => {
      const c: Record<MapStyle, number> = { cluster: 0, open: 0, linear: 0 };
      for (let i = 0; i < n; i++) c[layoutStyleFor(floor, new Rng(i * 997 + floor))]++;
      return c;
    };
    const act1 = count(5);
    expect(act1.cluster).toBe(60);
    expect(act1.linear + act1.open).toBe(0);
    const act2 = count(25);
    const act3 = count(45);
    expect(act2.open).toBeGreaterThan(act2.cluster);
    expect(act3.open).toBeGreaterThan(act3.linear);
    const act4 = count(70);
    expect(act4.cluster).toBeGreaterThan(5);
    expect(act4.open).toBeGreaterThan(5);
    expect(act4.linear).toBeGreaterThan(5);
    for (let i = 0; i < 20; i++) expect(layoutStyleFor(towerFloor(i + 1), new Rng(i))).toBe("linear");
    expect(isTower(towerFloor(1))).toBe(true);
  });

  it("generated floors stay walkable: rooms connect, stairs sit on floor, and the Tower actually comes out linear", () => {
    const styles: Record<MapStyle, number> = { cluster: 0, open: 0, linear: 0 };
    let towerLinear = 0;
    let towerN = 0;
    const floors = [1, 3, 10, 21, 30, 41, 50, 61, 70, 81, 90, towerFloor(1), towerFloor(6), towerFloor(12)];
    for (let s = 1; s <= 8; s++) {
      for (const floor of floors) {
        const L = generateLevel(s * 7919 + floor, floor);
        expect(L.rooms.length).toBeGreaterThanOrEqual(8);
        expect(L.style).toBeTruthy();
        styles[L.style!]++;
        const dist = bfs(L, L.start.cx, L.start.cy);
        expect(dist[idx(L.bossRoom.cx, L.bossRoom.cy)]).toBeLessThan(65535);
        const up = entranceStairs(L);
        const down = exitStairs(L);
        expect(isFloor(L, Math.floor(up.x), Math.floor(up.y))).toBe(true);
        expect(isFloor(L, Math.floor(down.x), Math.floor(down.y))).toBe(true);
        if (isTower(floor)) {
          towerN++;
          if (L.style === "linear") towerLinear++;
        }
      }
    }
    expect(towerLinear / towerN).toBeGreaterThan(0.85);
    expect(styles.open).toBeGreaterThan(0);
    expect(styles.linear).toBeGreaterThan(0);
    expect(styles.cluster).toBeGreaterThan(0);
  });
});

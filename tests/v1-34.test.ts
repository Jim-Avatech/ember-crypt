// v1.34: per-zone DPS counter, Wizard buff bar, Utility durations ×3, +mana is +max Arcane (with passive regen) for the Wizard.
import { describe, expect, it } from "vitest";
import { AFFIXES, enchant, modText } from "../src/data/affixes";
import { makeItem, type Item } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { classUsesMana } from "../src/data/skills";
import { famDur, wallDur, wardDur } from "../src/data/wizard";
import { skillNext, skillNow } from "../src/data/wizardPanel";
import {
  BOSS_EASE0, CLASS_DEF, COMPARE_METRICS, CURVE_DMG0, CURVE_DMG_POW, CURVE_HP0, CURVE_HP_POW, DUMMY_POS, DUMMY_PACK_POS,
  Game, SAVE_VERSION, TOWER_HP_GROWTH, dummyZoneOf, migrateSave, resourceRegenPerSec, type GameEvents,
} from "../src/game";
import { TIMED_SB_BUFFS, castSorc, type SorcHost } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import gameSrc from "../src/game.ts?raw";

const IDLE = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

function wizard(level = 20) {
  const g = new Game(events, null, 34, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 200, dex: 25, vit: 10, ene: 200 };
  p.equip.main = makeItem("battle_staff", Math.max(1, level));
  p.resource = 100;
  return g;
}
const withMana = (base: string, v: number): Item => {
  const it = makeItem(base, 20);
  it.mods = [{ s: "mana", v }];
  return it;
};

describe("v1.34 release", () => {
  it("version, patch note on top, cache v71, save version unchanged, curves untouched", () => {
    const note = PATCH_NOTES.find((n) => n.version === "1.34")!; // v1.35 now sits on top
    expect(Number(GAME_VERSION.split(".")[1])).toBeGreaterThanOrEqual(34);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/DPS/);
    expect(txt).toMatch(/buff bar/i);
    expect(txt).toMatch(/3 times as long/);
    expect(txt).toMatch(/Arcane/);
    expect(txt).not.toMatch(/on hit|Arcane-on-hit/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(?:7\d|[89]\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(CURVE_HP0).toBe(0.44);
    expect(CURVE_HP_POW).toBe(1.3);
    expect(CURVE_DMG0).toBe(0.3575);
    expect(CURVE_DMG_POW).toBe(1.6);
    expect(BOSS_EASE0).toBe(0.35);
    expect(TOWER_HP_GROWTH).toBe(1.055); // v1.74: the Pit grows x1.055 per pit level (was x1.04)
  });
});

describe("v1.34 DPS counter follows the dummy being hit", () => {
  type Hitter = { dummyHit(m: unknown, d: number): void };
  const setup = () => {
    const g = new Game(events, null, 34, { cls: "barbarian", name: "B" });
    g.goTown(true);
    return g;
  };
  it("a hit on a group dummy counts for the group zone only; the main dummy's zone is untouched", () => {
    const g = setup();
    const dummies = g.monsters.filter((m) => m.dummy);
    expect(dummies.length).toBe(1 + DUMMY_PACK_POS.length);
    const main = dummies.find((m) => Math.hypot(m.home!.x - DUMMY_POS.x, m.home!.y - DUMMY_POS.y) < 1)!;
    const grp = dummies.filter((m) => m !== main);
    expect(dummyZoneOf(main)).toBe("main");
    for (const m of grp) expect(dummyZoneOf(m)).toBe("group");
    (g as unknown as Hitter).dummyHit(grp[0], 100);
    (g as unknown as Hitter).dummyHit(grp[1], 50);
    expect(g.dummyMeter("group")!.total).toBe(150);
    expect(g.dummyMeter("group")!.hits).toBe(2);
    expect(g.dummyMeter("main")).toBeNull();
    (g as unknown as Hitter).dummyHit(main, 30);
    expect(g.dummyMeter("main")!.total).toBe(30);
    expect(g.dummyMeter("group")!.total).toBe(150);
    expect(g.dummyMeter()!.total).toBe(180); // the combined meter older callers use
  });
  it("the renderer draws one meter per zone, over that zone's top dummy", () => {
    const src = readRender();
    expect(src).toMatch(/for \(const zone of DUMMY_ZONES\)/);
    expect(src).toMatch(/game\.dummyMeter\(zone\)/);
  });
});

import renderSrc from "../src/render.ts?raw";
function readRender() {
  return renderSrc;
}

describe("v1.34 Wizard Utility durations ×3", () => {
  it("Familiar, Energy Ward and Ice Wall: v1.44 moved them to 30 s + 1.5 s per rank (v1.34 had 3× 8 + 0.25/rank etc.)", () => {
    for (const l of [1, 5, 10, 20]) {
      expect(famDur(l)).toBeCloseTo(30 + 1.5 * (l - 1), 9);
      expect(wardDur(l)).toBeCloseTo(30 + 1.5 * (l - 1), 9);
      expect(wallDur(l)).toBeCloseTo(30 + 1.5 * (l - 1), 9);
    }
    expect(famDur(1)).toBeCloseTo(30, 9);
  });
  it("the cast sets the buff to the new duration", () => {
    const g = wizard();
    const host = g as unknown as SorcHost;
    for (const [id, key, dur] of [["wiz_familiar", "fam", famDur], ["wiz_ward", "ward", wardDur], ["wiz_ice_wall", "wall", wallDur]] as const) {
      castSorc(host, id, 5);
      expect(g.player.sb![key]).toBeCloseTo(dur(5), 9);
    }
  });
  it("descriptions and the detail pane show the new numbers; damage numbers are untouched", () => {
    const g = wizard();
    g.player.skills = { wiz_familiar: 5, wiz_ward: 5, wiz_ice_wall: 5 };
    expect(skillNow("wiz_familiar", 5)).toContain(`${famDur(5).toFixed(1)}s`);
    expect(skillNow("wiz_ward", 5)).toContain(`${wardDur(5).toFixed(1)}s`);
    expect(skillNow("wiz_ice_wall", 5)).toContain(`${wallDur(5).toFixed(1)}s`);
    expect(skillNow("wiz_familiar", 5)).toContain("36.0s"); // v1.44: 30 + 1.5 × 4 (v1.34 had 27.8s)
  });
  it("detail pane next-level row uses the new durations", () => {
    const next = skillNext("wiz_ward", 5);
    expect(next).toContain(wardDur(6).toFixed(1));
  });
});

describe("v1.34 Wizard buffs on the top buff bar", () => {
  it("every timed self-buff table row has a skill with a glyph; the Wizard's three are in it", () => {
    const ids = TIMED_SB_BUFFS.map((b) => b.id);
    for (const id of ["wiz_familiar", "wiz_ward", "wiz_ice_wall", "energy_shield", "enchant", "thunder_storm", "blaze"]) expect(ids).toContain(id);
  });
  it("casting each Utility skill puts it in timedBuffs with its icon, level and countdown", () => {
    const g = wizard();
    const host = g as unknown as SorcHost;
    expect(g.timedBuffs().length).toBe(0);
    for (const [id, name, dur] of [["wiz_familiar", "Familiar", famDur(5)], ["wiz_ward", "Energy Ward", wardDur(5)], ["wiz_ice_wall", "Ice Wall", wallDur(5)]] as const) {
      castSorc(host, id, 5);
      const b = g.timedBuffs().find((x) => x.id === id)!;
      expect(b, id).toBeTruthy();
      expect(b.label).toContain(name);
      expect(b.glyph).not.toBe("•");
      expect(b.left).toBeCloseTo(dur, 6);
      expect(b.full).toBeCloseTo(dur, 6);
      expect(b.lvl).toBe(5);
      expect(b.kind).toBe("buff");
    }
    // it counts down and drops off when over
    g.update(1, IDLE);
    expect(g.timedBuffs().find((x) => x.id === "wiz_ward")!.left).toBeLessThan(wardDur(5));
    g.player.sb!.ward = 0;
    expect(g.timedBuffs().some((x) => x.id === "wiz_ward")).toBe(false);
  });
  it("Sorceress buffs still show the same way through the table", () => {
    const g = new Game(events, null, 34, { cls: "sorceress", name: "S" });
    g.player.sb = { es: 10, enchant: undefined } as never;
    const b = g.timedBuffs().find((x) => x.id === "energy_shield")!;
    expect(b.label).toContain("Energy Shield");
  });
});

describe("v1.34 +mana is +max Arcane for the Wizard", () => {
  it("base Arcane max is 100 with no regen; gear +mana adds to max and regenerates", () => {
    const g = wizard();
    expect(g.resourceMax()).toBe(100);
    expect(g.resourceRegen()).toBe(0);
    expect(g.derived().resMax).toBe(100);
    g.player.equip.head = withMana("helm", 18);
    g.player.equip.belt = withMana("belt", 12);
    expect(g.resourceMax()).toBe(130);
    expect(g.resourceRegen()).toBeCloseTo(30 / 45, 9);
    expect(g.derived().resRegen).toBeCloseTo(30 / 45, 9);
    expect(resourceRegenPerSec(20)).toBeCloseTo(0.4444, 3);
  });
  it("Arcane really regenerates from gear only, and is clamped to the max", () => {
    const g = wizard();
    g.player.equip.head = withMana("helm", 20);
    g.goTown(true);
    g.player.resource = 10;
    for (let i = 0; i < 30; i++) g.update(1, IDLE);
    expect(g.player.resource).toBeCloseTo(10 + (20 / 45) * 30, 1);
    g.player.equip.head = undefined;
    g.player.resource = 50;
    for (let i = 0; i < 10; i++) g.update(1, IDLE);
    expect(g.player.resource).toBe(50); // no base regen
    g.player.equip.head = withMana("helm", 20);
    g.player.resource = 119.9;
    for (let i = 0; i < 5; i++) g.update(1, IDLE);
    expect(g.player.resource).toBe(120);
    g.player.equip.head = undefined;
    g.update(1, IDLE);
    expect(g.player.resource).toBe(100); // item off: max drops
  });
  it("it does not touch mana for other classes; their +mana is still mana", () => {
    const b = new Game(events, null, 34, { cls: "barbarian", name: "B" });
    b.player.level = 20; b.player.base.str = 200;
    expect(b.resourceMax()).toBe(0);
    expect(b.resourceRegen()).toBe(0);
    const before = b.derived().maxMana;
    b.player.equip.head = withMana("helm", 20);
    expect(b.derived().maxMana).toBe(before + 20);
    expect(b.derived().resMax).toBe(0);
  });
  it("the Wizard's own mana pool ignores +mana (it is Arcane, not both)", () => {
    const g = wizard();
    const m0 = g.derived().maxMana;
    g.player.equip.head = withMana("helm", 20);
    expect(g.derived().maxMana).toBe(m0);
  });
  it("+mana can roll on Wizard drops again, on its normal item types; mana leech never does", () => {
    expect(classUsesMana("wizard")).toBe(false);
    const cats = AFFIXES.find((a) => a.id === "mana")!.cats;
    expect(cats).toEqual(["orb", "helm", "belt", "weapon", "ring", "amulet"]); // v1.54: caster weapons too (staves, wands)
    let manaSeen = 0;
    for (let i = 0; i < 400; i++) {
      for (const base of ["helm", "belt", "orb"]) {
        const it = enchant(makeItem(base, 30), "rare", () => Math.random(), "wizard");
        expect((it.mods ?? []).some((m) => m.s === "ml")).toBe(false);
        if ((it.mods ?? []).some((m) => m.s === "mana")) manaSeen++;
      }
    }
    expect(manaSeen).toBeGreaterThan(30);
    // not on item types it never rolls on (v1.54: caster weapons now do roll it; attack weapons still never do)
    for (let i = 0; i < 100; i++) {
      const w = enchant(makeItem("sword", 30), "rare", () => Math.random(), "wizard");
      expect((w.mods ?? []).some((m) => m.s === "mana")).toBe(false);
    }
  });
  it("it shows as Arcane for the Wizard and Mana for others, in item text, stat sheet and comparison", () => {
    expect(modText({ s: "mana", v: 15 }, "Arcane")).toBe("+15 to Arcane");
    expect(modText({ s: "mana", v: 15 })).toBe("+15 to Mana");
    expect(uiSrc).toMatch(/modLine\(m, res(, [^)]*)?\)/);
    expect(uiSrc).toMatch(/\$\{g\.resourceName\(\)\} regen/);
    expect(uiSrc).not.toMatch(/!g\.usesMana\(\) && \(m\.s === "mana"/);
    const g = wizard();
    const item = withMana("helm", 20);
    const rows = g.compare(item, "head");
    expect(rows.find((r) => r.id === "arcane")!.diff).toBe(20);
    expect(rows.find((r) => r.id === "arcane_regen")!.diff).toBeCloseTo(20 / 45, 6);
    expect(COMPARE_METRICS.find((m) => m.id === "arcane")!.label).toBe("Arcane");
    expect(CLASS_DEF.wizard.resource!.name).toBe("Arcane");
    expect(gameSrc).not.toMatch(/arcane_on_hit|arcaneOnHit/i);
  });
  it("old saves load: a hero carrying +mana items just gets the Arcane; SAVE_VERSION stays 7", () => {
    const g = wizard();
    g.player.equip.head = withMana("helm", 20);
    g.player.resource = 70;
    const raw = g.toSave();
    expect(raw.v).toBe(8);
    const loaded = new Game(events, migrateSave(JSON.parse(JSON.stringify(raw)))!, 34);
    expect(loaded.player.equip.head!.mods![0]).toMatchObject({ s: "mana", v: 20 });
    expect(loaded.resourceMax()).toBe(120);
    expect(loaded.player.resource).toBe(70);
    // a save with a lower Arcane than max and no mana items: unchanged
    const plain = wizard();
    plain.player.resource = 33;
    const l2 = new Game(events, migrateSave(JSON.parse(JSON.stringify(plain.toSave())))!, 34);
    expect(l2.player.resource).toBe(33);
    expect(l2.resourceMax()).toBe(100);
  });
});

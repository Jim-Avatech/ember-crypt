// v1.62: Hilde's second shop tab (variant A rail) with more magic, and a wider Piercing lane that states its real count.
import { describe, expect, it } from "vitest";
import { makeItem, ITEM_BASES } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILL_BY_ID } from "../src/data/skills";
import * as WL from "../src/data/wildlance";
import { CLASS_WEAPONS, Game, SAVE_VERSION, VENDOR_H, VENDOR_LEVEL_SLACK, VENDOR_W, type GameEvents, type Monster } from "../src/game";
import { generateTown } from "../src/map";
import { sizeOf } from "../src/inventory";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };

describe("v1.62 release", () => {
  it("version, patch note, cache v99, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.62);
    const note = PATCH_NOTES.find((n) => n.version === "1.62")!;
    const text = note.notes.join(" ");
    expect(text).toMatch(/two tabs/);
    expect(text).toMatch(/Piercing/);
    expect(text).toMatch(/up to 4 enemies/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:99|\d{3})/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.62 Piercing", () => {
  it("the label states the real count: pierce N hits N+1 enemies", () => {
    const m = SKILL_BY_ID.wl_skewer.mods!.find((x) => x.id === "wl_skewer_pierce")!;
    expect(WL.pierceCount(1)).toBe(3);
    expect(m.effect!(1, 1)).toBe("Hits up to 4 enemies in a wider line");
    expect(m.effect!(20, 1)).toMatch(new RegExp(`up to ${WL.pierceCount(20) + 1} enemies`));
  });
  function arena() {
    const g = new Game(events, null, 62, { cls: "wildlance", name: "Kaya" });
    const p = g.player;
    p.level = 40;
    p.base = { str: 90, dex: 90, vit: 60, ene: 10 };
    p.skills = { wl_jab: 10, wl_sweep: 10, wl_skewer: 10 };
    p.equip = { main: makeItem("spear", 24), chest: makeItem("armor", 10) };
    p.skillPoints = 20;
    g.goTown(true);
    g.goDungeon(1);
    g.monsters.length = 0;
    g.level = generateTown();
    // find an open stretch to the right
    for (let y = 6; y < g.level.h - 6; y++) for (let x = 6; x < g.level.w - 12; x++) {
      let ok = true;
      for (let dx = -1; dx <= 9 && ok; dx += 0.5) for (let dy = -2.5; dy <= 2.5 && ok; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) ok = false;
      if (ok) { p.x = x + 0.5; p.y = y + 0.5; return g; }
    }
    throw new Error("no open floor");
  }
  function place(g: Game, x: number, y: number): Monster {
    const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn("zombie", 10, x, y, 99);
    m.hp = m.maxHp = 1e7;
    m.defense = 0;
    m.dmgMin = m.dmgMax = 0;
    m.state = "idle";
    return m;
  }
  /** throw to the right; return which of the two monsters were hit (line target, side target) */
  function throwAt(pierce: boolean, sideOffset: number) {
    const g = arena();
    if (pierce) expect(g.learnMod("wl_skewer", "wl_skewer_pierce")).toBe(true);
    const p = g.player;
    p.fx = 1;
    p.fy = 0;
    const line = place(g, p.x + 3, p.y);
    const side = place(g, p.x + 4.6, p.y + sideOffset);
    const r = Math.random;
    Math.random = () => 0.01;
    try {
      g.castSkill("wl_skewer", g.derived());
      for (let i = 0; i < 90; i++) g.update(1 / 60, idle);
    } finally { Math.random = r; }
    return [line.maxHp - line.hp > 0, side.maxHp - side.hp > 0];
  }
  it("an enemy just beside the line is hit with Piercing, not without", () => {
    // side offset 0.62: outside the old lane (zombie radius 0.32 + 0.22 = 0.54), inside the new one (0.32 + 0.42 = 0.74)
    expect(throwAt(true, 0.62)).toEqual([true, true]);
    expect(throwAt(false, 0.62)).toEqual([true, false]);
  });
  it("a straight line still hits 4 enemies with Piercing", () => {
    const g = arena();
    expect(g.learnMod("wl_skewer", "wl_skewer_pierce")).toBe(true);
    const p = g.player;
    p.fx = 1;
    p.fy = 0;
    const ms = Array.from({ length: 6 }, (_, i) => place(g, p.x + 2 + i * 0.9, p.y));
    const r = Math.random;
    Math.random = () => 0.01;
    try {
      g.castSkill("wl_skewer", g.derived());
      for (let i = 0; i < 90; i++) g.update(1 / 60, idle);
    } finally { Math.random = r; }
    expect(ms.filter((m) => m.maxHp - m.hp > 0).length).toBe(4);
  });
});

describe("v1.62 Hilde's two tabs", () => {
  const tabOf = (e: { shopTab?: 0 | 1; item: { q?: string } }) => e.shopTab ?? (e.item.q === "magic" ? 1 : 0);
  for (const cls of ["barbarian", "amazon", "sorceress", "wizard", "berserker", "wildlance"] as const) {
    it(`${cls}: Gear tab has a plain base for every slot, Magic tab has 5-8 pieces, no overlaps per tab, level + ${VENDOR_LEVEL_SLACK}`, () => {
      const g = new Game(events, null, 62, { cls, name: "T" });
      g.player.level = 14;
      const sigs = new Set<string>();
      for (let visit = 0; visit < 5; visit++) {
        g.goTown(true);
        const gear = g.vendorStock.filter((e) => tabOf(e) === 0);
        const magic = g.vendorStock.filter((e) => tabOf(e) === 1);
        expect(gear.every((e) => e.item.q !== "magic")).toBe(true);
        expect(magic.every((e) => e.item.q === "magic")).toBe(true);
        const plainSlots = new Set(gear.map((e) => ITEM_BASES.find((b) => b.id === e.item.baseId)!.slot));
        for (const s of ["armor", "helm", "shield", "gloves", "boots", "belt", "ring", "amulet", "weapon", "potion"]) expect(plainSlots.has(s as never), `${cls} ${s}`).toBe(true);
        const bases = new Set(gear.map((e) => e.item.baseId));
        for (const w of CLASS_WEAPONS[cls]) expect(bases.has(w), `${cls} ${w}`).toBe(true);
        expect(magic.length).toBeGreaterThanOrEqual(5);
        expect(magic.length).toBeLessThanOrEqual(8);
        for (const tab of [gear, magic]) {
          for (let i = 0; i < tab.length; i++) {
            const a = tab[i], sa = sizeOf(a.item);
            expect(a.x + sa.w).toBeLessThanOrEqual(VENDOR_W);
            expect(a.y + sa.h).toBeLessThanOrEqual(VENDOR_H);
            for (let j = i + 1; j < tab.length; j++) {
              const b = tab[j], sb = sizeOf(b.item);
              const overlap = a.x < b.x + sb.w && b.x < a.x + sa.w && a.y < b.y + sb.h && b.y < a.y + sa.h;
              expect(overlap, `${cls} overlap ${a.item.baseId}/${b.item.baseId}`).toBe(false);
            }
          }
        }
        for (const e of g.vendorStock) expect(e.item.ilvl ?? 0).toBeLessThanOrEqual(14 + VENDOR_LEVEL_SLACK);
        sigs.add(magic.map((e) => e.item.baseId + ":" + (e.item.aff ?? []).join("+")).join("|"));
      }
      expect(sigs.size).toBeGreaterThanOrEqual(4);
    });
  }
  it("the shop UI has the variant A rail with Gear and Magic tabs", () => {
    expect(uiSrc).toMatch(/data-act="shop-tab"/);
    expect(uiSrc).toMatch(/shoprail/);
    expect(uiSrc).not.toMatch(/shoppills/);
  });
});

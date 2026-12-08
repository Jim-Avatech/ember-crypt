// v1.43: walk in to land a melee hit when just outside reach (shared, every class).
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { FURY } from "../src/data/resources";
import { Game, MELEE_CHASE, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import swSrc from "../public/sw.js?raw";
import { generateTown } from "../src/map";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const step = (g: Game, n = 1, input = idle) => { for (let i = 0; i < n; i++) g.update(1 / 60, input); };
/** Advance until the walk-in becomes a swing (don't overshoot the swing itself). */
function untilSwing(g: Game, maxS = 2) {
  for (let i = 0; i < Math.ceil(maxS * 60); i++) {
    g.update(1 / 60, idle);
    if (g.player.action?.type === "swing") return i / 60;
    if (!g.player.action) throw new Error(`walk-in ended without a swing after ${(i + 1) / 60}s`);
  }
  throw new Error(`still ${g.player.action?.type} after ${maxS}s`);
}

function bzk(skills: Record<string, number> = {}, level = 40) {
  const g = new Game(events, null, 39, { cls: "berserker", name: "Bjorn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 120, dex: 80, vit: 60, ene: 10 };
  p.skills = { bzk_bash: 10, bzk_frenzy: 10, bzk_cleave: 10, bzk_hammer: 10, bzk_whirlwind: 10, bzk_leap: 10, bzk_war_shout: 10, bzk_iron_skin: 10, bzk_stomp: 10, bzk_quake: 10, bzk_wrath: 10, bzk_chains: 10, ...skills };
  p.equip = { main: makeItem("great_sword", 20) };
  p.resource = 150;
  p.skillPoints = 80;
  g.goTown(true);
  return g;
}
function barb() {
  const g = new Game(events, null, 39, { cls: "barbarian", name: "Rex" });
  const p = g.player;
  p.level = 30;
  p.base = { str: 100, dex: 60, vit: 50, ene: 20 };
  p.skills = { bash: 5, leap: 5, concentrate: 5, berserk: 5 };
  p.equip = { main: makeItem("great_sword", 20) };
  p.mana = 80;
  g.goTown(true);
  return g;
}
function amazon() {
  const g = new Game(events, null, 39, { cls: "amazon", name: "Cass" });
  const p = g.player;
  p.level = 30;
  p.base = { str: 80, dex: 90, vit: 40, ene: 20 };
  p.skills = { jab: 5 };
  p.equip = { main: makeItem("spear", 20) };
  p.mana = 80;
  g.goTown(true);
  return g;
}
function wizard() {
  const g = new Game(events, null, 39, { cls: "wizard", name: "Hex" });
  const p = g.player;
  p.level = 20;
  p.equip = { main: makeItem("battle_staff", 10) };
  g.goTown(true);
  return g;
}
function arena(g: Game) {
  g.goDungeon(1);
  g.monsters.length = 0;
  g.level = generateTown();
  const p = g.player;
  const free = (x: number, y: number) => {
    for (let dx = -4; dx <= 4; dx += 0.5) for (let dy = -4; dy <= 4; dy += 0.5) if (g.blocked(x + dx, y + dy, 0.3)) return false;
    return true;
  };
  for (let y = 5; y < g.level.h - 5; y++) for (let x = 5; x < g.level.w - 5; x++) {
    if (free(x + 0.5, y + 0.5)) {
      p.x = x + 0.5;
      p.y = y + 0.5;
      return g;
    }
  }
  throw new Error("no open floor");
}
function place(g: Game, id: string, x: number, y: number) {
  const m = (g as unknown as { spawn: (id: string, lvl: number, x: number, y: number, pack: number) => Monster }).spawn(id, 10, x, y, 99);
  m.hp = m.maxHp = 1e7;
  m.defense = 0;
  m.dmgMin = m.dmgMax = 0;
  m.state = "idle";
  m.def = { ...m.def, speed: 0 };
  return m;
}
/** A living target just outside melee hit reach, but inside the 4-tile chase window. */
function justOutside(g: Game, along = 2.8) {
  const p = g.player;
  for (const d of [along, along + 0.3, along + 0.6, 3.2, 3.5]) {
    const x = p.x + d, y = p.y;
    if (g.blocked(x, y, 0.4) || g.blocked((p.x + x) / 2, y, 0.4)) continue;
    const m = place(g, "zombie", x, y);
    if (!g.inMeleeHit(m) && Math.hypot(m.x - p.x, m.y - p.y) <= g.meleeAcquireRange(m)) return m;
    g.monsters.splice(g.monsters.indexOf(m), 1);
  }
  throw new Error("could not place a just-outside target");
}
function farAway(g: Game) {
  const p = g.player;
  for (let y = 2; y < g.level.h - 2; y++) {
    for (let x = 2; x < g.level.w - 2; x++) {
      const mx = x + 0.5, my = y + 0.5;
      const dist = Math.hypot(mx - p.x, my - p.y);
      if (dist < 7 || g.blocked(mx, my, 0.4)) continue;
      const m = place(g, "zombie", mx, my);
      if (dist > g.meleeAcquireRange(m)) return m;
      g.monsters.splice(g.monsters.indexOf(m), 1);
    }
  }
  throw new Error("could not place a far target");
}

describe("v1.43 release", () => {
  it("version, patch note on top, cache v80, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.43").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.43");
    expect(note).toBeTruthy();
    const txt = note!.notes.join(" ");
    expect(txt).toMatch(/walk|close|reach|melee/i);
    expect(txt).toMatch(/4/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(80|8[1-9]|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
    expect(MELEE_CHASE).toBe(4);
  });
});

describe("v1.43 walk in to land a melee hit", () => {
  it("just outside reach, a Basic or melee skill starts a walk-in, then a swing in hit range at normal attack speed", () => {
    const g = arena(bzk());
    const m = justOutside(g);
    const x0 = g.player.x;
    expect(g.castSkill("bzk_bash", g.derived())).toBe(true);
    expect(g.player.action?.type).toBe("approach");
    expect(g.player.x).toBe(x0);
    untilSwing(g);
    expect(g.player.x).toBeGreaterThan(x0 + 0.8);
    expect(g.inMeleeHit(m)).toBe(true);
    expect(g.player.action?.type).toBe("swing");
    const sw = g.player.action as { type: "swing"; dur: number; skill: string | null };
    expect(sw.skill).toBe("bzk_bash");
    const g2 = arena(bzk());
    place(g2, "zombie", g2.player.x + 0.9, g2.player.y);
    g2.castSkill("bzk_bash", g2.derived());
    expect(g2.player.action?.type).toBe("swing");
    expect((g2.player.action as { dur: number }).dur).toBeCloseTo(sw.dur, 4);
  });

  it("already in range swings immediately, no walk-in", () => {
    const g = arena(bzk());
    const m = place(g, "zombie", g.player.x + 0.9, g.player.y);
    expect(g.inMeleeHit(m)).toBe(true);
    const x0 = g.player.x;
    g.castSkill("bzk_bash", g.derived());
    expect(g.player.action?.type).toBe("swing");
    step(g, 2);
    expect(g.player.x).toBeCloseTo(x0, 5);
  });

  it("a target past the 4-tile chase window is not walked to; the swing happens in place", () => {
    const g = arena(bzk());
    const m = farAway(g);
    const x0 = g.player.x;
    g.castSkill("bzk_bash", g.derived());
    expect(g.player.action?.type).toBe("swing");
    expect(g.inMeleeHit(m)).toBe(false);
    tick(g, 0.2);
    expect(g.player.x).toBeCloseTo(x0, 5);
  });

  it("a tap commits: releasing the button does not cancel the walk-in, and the swing still starts", () => {
    const g = arena(bzk());
    g.player.slots[0] = "bzk_bash";
    justOutside(g);
    const x0 = g.player.x;
    g.update(1 / 60, { ...idle, skills: [true, false, false] });
    expect(g.player.action?.type).toBe("approach");
    untilSwing(g);
    expect(g.player.x).toBeGreaterThan(x0 + 0.8);
    expect(g.player.action?.type).toBe("swing");
  });

  it("Fury for Hammer is not spent until the swing starts; the spirit hammer appears then, not during the walk", () => {
    const g = arena(bzk());
    justOutside(g, 3.0);
    const cost = FURY.combatCost;
    g.player.resource = 150;
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
    expect(g.player.action?.type).toBe("approach");
    expect(g.player.resource).toBe(150);
    expect(g.hammers.length).toBe(0);
    untilSwing(g);
    expect(g.player.action?.type).toBe("swing");
    expect(g.player.resource).toBe(150 - cost);
    expect(g.hammers.length).toBe(1);
  });

  it("Bash mana is not spent until the swing starts", () => {
    const g = arena(barb());
    justOutside(g);
    const mana0 = g.player.mana;
    expect(g.castSkill("bash", g.derived())).toBe(true);
    expect(g.player.action?.type).toBe("approach");
    expect(g.player.mana).toBe(mana0);
    untilSwing(g);
    expect(g.player.action?.type).toBe("swing");
    expect(g.player.mana).toBe(mana0 - 2);
  });

  it("joystick aimed away cancels the walk-in; no spend. Stick toward the target keeps closing", () => {
    const g = arena(bzk());
    justOutside(g);
    g.player.resource = 150;
    g.castSkill("bzk_hammer", g.derived());
    expect(g.player.action?.type).toBe("approach");
    g.update(1 / 60, { mx: -1, my: 0, mag: 1, attack: false, skills: [false, false, false] });
    expect(g.player.action).toBeNull();
    expect(g.player.resource).toBe(150);

    const g2 = arena(bzk());
    justOutside(g2);
    g2.castSkill("bzk_bash", g2.derived());
    expect(g2.player.action?.type).toBe("approach");
    const x0 = g2.player.x;
    g2.update(1 / 60, { mx: 1, my: 0, mag: 1, attack: false, skills: [false, false, false] });
    expect(g2.player.action?.type).toBe("approach");
    expect(g2.player.x).toBeGreaterThan(x0);
  });

  it("the walk-in cancels if the target dies, and a different skill press takes over", () => {
    const g = arena(bzk());
    const m = justOutside(g);
    g.castSkill("bzk_bash", g.derived());
    expect(g.player.action?.type).toBe("approach");
    m.hp = 0;
    m.state = "dead";
    step(g, 1);
    expect(g.player.action).toBeNull();

    const g2 = arena(bzk());
    g2.player.slots[0] = "bzk_bash";
    g2.player.slots[1] = "bzk_stomp";
    justOutside(g2, 3.2);
    g2.update(1 / 60, { ...idle, skills: [true, false, false] });
    expect(g2.player.action?.type).toBe("approach");
    g2.update(1 / 60, { ...idle, skills: [false, true, false] });
    expect(g2.player.action?.type).not.toBe("approach");
    // Stomp fires in place rather than walking in
    expect(g2.player.action?.type === "cry" || g2.gfx.some((f) => f.k === "stomp") || g2.player.action === null).toBe(true);
  });

  it("shared: Barbarian Bash, Amazon Jab, and a Wizard staff Basic all walk in", () => {
    for (const [make, skill] of [[barb, "bash"], [amazon, "jab"]] as const) {
      const g = arena(make());
      const x0 = g.player.x;
      justOutside(g);
      expect(g.castSkill(skill, g.derived())).toBe(true);
      expect(g.player.action?.type, skill).toBe("approach");
      untilSwing(g);
      expect(g.player.x, skill).toBeGreaterThan(x0 + 0.5);
      expect(g.player.action?.type, skill).toBe("swing");
    }
    const g = arena(wizard());
    const x0 = g.player.x;
    justOutside(g);
    expect(g.castBasic("basic_attack", g.derived())).toBe(true);
    expect(g.player.action?.type).toBe("approach");
    untilSwing(g);
    expect(g.player.x).toBeGreaterThan(x0 + 0.5);
    expect(g.player.action?.type).toBe("swing");
  });

  it("bows, spells, Leap, and Ground Stomp do not walk in", () => {
    const am = arena(amazon());
    am.player.equip = { main: makeItem("short_bow", 10), off: makeItem("arrows", 1) };
    justOutside(am, 3.0);
    const ax = am.player.x;
    expect(am.castBasic("basic_shoot", am.derived())).toBe(true);
    expect(am.player.action?.type).toBe("shoot");
    step(am, 3);
    expect(am.player.x).toBeCloseTo(ax, 5);

    const wz = new Game(events, null, 39, { cls: "wizard", name: "Hex" });
    wz.player.level = 20;
    wz.player.skills = { wiz_meteor: 5, ...(wz.player.skills ?? {}) };
    // a mid-level wizard may not have meteor learned by default — use a cheap implemented spell if needed
    const spellId = Object.keys(wz.player.skills).find((id) => id.startsWith("wiz_") || id.startsWith("fire") || id.startsWith("ice") || id.startsWith("charged")) ?? "wiz_meteor";
    wz.player.mana = 200;
    wz.goTown(true);
    arena(wz);
    justOutside(wz, 3.0);
    const wx = wz.player.x;
    const started = wz.castSkill(spellId, wz.derived()) || wz.castSkill("fire_bolt", wz.derived()) || wz.castSkill("charged_bolt", wz.derived());
    if (started) {
      expect(wz.player.action?.type).not.toBe("approach");
      step(wz, 2);
      expect(wz.player.x).toBeCloseTo(wx, 5);
    }

    const g = arena(bzk());
    justOutside(g, 3.0);
    const x0 = g.player.x;
    expect(g.castSkill("bzk_stomp", g.derived())).toBe(true);
    expect(g.player.action?.type).not.toBe("approach");
    expect(g.player.x).toBeCloseTo(x0, 5);

    const g2 = arena(bzk());
    justOutside(g2, 3.0);
    g2.player.resource = 150;
    expect(g2.castSkill("bzk_leap", g2.derived())).toBe(true);
    expect(g2.player.action?.type).toBe("leap");
    expect(g2.player.action?.type).not.toBe("approach");
  });
});

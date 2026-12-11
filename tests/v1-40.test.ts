// v1.40: the recorded sound set is the default, Hammer of the Ancients' spirit hammer, and one shared attack-speed rule.
import { describe, expect, it } from "vitest";
import { makeItem } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SKILLS, WW_TICK, type HeroClass } from "../src/data/skills";
import * as BZ from "../src/data/berserker";
import { DUMMY_POS, Game, HAMMER_IMPACT_LIFE, SAVE_VERSION, atkTime, type GameEvents } from "../src/game";
import { resolveSfx } from "../src/audioV2";
import { SFX_GROUPS } from "../src/sfxV2Map";
import { hammerPhase } from "../src/spiritHammer";
import sprite from "../src/assets/sfx/sfx.json";
import swSrc from "../public/sw.js?raw";
import mainSrc from "../src/main.ts?raw";
import credits from "../src/assets/sfx/CREDITS.md?raw";
import mp3Inline from "../src/assets/sfx/sfx.mp3?inline";

const sounds: string[] = [];
const events: GameEvents = { sound(n) { sounds.push(n); }, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const step = (g: Game, n = 1) => { for (let i = 0; i < n; i++) g.update(1 / 60, idle); };
function withRandom<T>(v: number, f: () => T): T {
  const r = Math.random;
  Math.random = () => v;
  try { return f(); } finally { Math.random = r; }
}
type Gx = Game;
const hitOf = (g: Game) => g as unknown as { playerHit: (...a: unknown[]) => boolean };

/** a hero of this class at level 40 in camp, standing next to a training dummy, with gear the skill needs */
function hero(cls: HeroClass, skills: Record<string, number>, id = "") {
  const g: Gx = new Game(events, null, 39, { cls, name: "T" });
  const p = g.player;
  p.level = 40;
  p.base = { str: 150, dex: 150, vit: 80, ene: 80 };
  p.skills = { ...skills };
  p.equip = { main: makeItem(cls === "amazon" ? "spear" : "axe", 24), chest: makeItem("armor", 10) };
  if (/arrow|shot|strafe|basic_shoot/.test(id)) p.equip = { main: makeItem("long_bow", 24), off: makeItem("arrows", 1) };
  if (/javelin|lightning_bolt|lightning_fury/.test(id)) p.equip = { main: makeItem("javelin", 24) };
  if (id === "double_throw") p.equip = { main: makeItem("throwing_axe", 24), off: makeItem("throwing_axe", 24) };
  if (id === "basic_throw") p.equip = { main: makeItem("throwing_knife", 24) };
  p.mana = p.manaLeft = 9999;
  p.resource = 150;
  g.goTown(true);
  const d = g.monsters.filter((m) => m.dummy).sort((a, b) => Math.hypot(a.x - DUMMY_POS.x, a.y - DUMMY_POS.y) - Math.hypot(b.x - DUMMY_POS.x, b.y - DUMMY_POS.y))[0];
  p.x = d.x - 1.0;
  p.y = d.y;
  p.fx = 1;
  p.fy = 0;
  p.mana = 9999;
  p.resource = 150;
  return g;
}
/** add attack speed the same way gear / Frenzy do (Derived.ias), for every frame */
function boost(g: Gx, ias: number) {
  const o = g.derived.bind(g);
  g.derived = () => { const d = o(); d.ias += ias; return d; };
}
/** cast once: the action it starts, how long it lasts, and how many weapon hits it makes in the next 3 s */
function measure(cls: HeroClass, id: string, ias: number) {
  return withRandom(0.3, () => {
    const g = hero(cls, { [id]: 10 }, id);
    boost(g, ias);
    let hits = 0;
    const ph = hitOf(g).playerHit.bind(g);
    hitOf(g).playerHit = (...a: unknown[]) => { hits++; return ph(...a); };
    const ok = g.castSkill(id, g.derived());
    const a = g.player.action;
    const type = a?.type ?? "none";
    const dur = a?.dur ?? 0;
    step(g, 180);
    return { ok, type, dur, hits };
  });
}

describe("v1.40 release", () => {
  it("version, patch note, cache v77+, save version unchanged (7)", () => {
    expect(GAME_VERSION >= "1.40").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.40")!;
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/sound/i);
    expect(txt).toMatch(/Hammer of the Ancients/);
    expect(txt).toMatch(/attack speed/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(7[7-9]|[89][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.40 the recorded sound set is the default", () => {
  it("is on without any flag (the prototype's ?sfx=v2 opt-in is retired; ?sfx=classic keeps the old synth for comparing)", () => {
    expect(mainSrc).toMatch(/new SfxV2\(\)/);
    expect(mainSrc).not.toMatch(/=== "v2"/);
    expect(mainSrc).toMatch(/"classic"/);
  });
  it("one small bundled sprite (hashed by Vite, so the service worker caches it like any build file) with every clip the map needs", () => {
    const size = (mp3Inline.length - mp3Inline.indexOf(",") - 1) * 0.75;
    expect(size).toBeGreaterThan(500 * 1024);
    expect(size).toBeLessThan(2 * 1024 * 1024);
    const clips = (sprite as { clips: Record<string, number[]> }).clips;
    for (const [k, g] of Object.entries(SFX_GROUPS)) for (const v of g.v) expect(clips[v], `${k}:${v}`).toBeDefined();
    expect(credits).toMatch(/CC0/);
    expect(mainSrc).not.toMatch(/sfx\/v2\/sfx\.mp3/);
  });
  it("the service worker keeps only the newest sound sprite in its asset cache", () => {
    expect(swSrc).toMatch(/\\\.mp3\$/);
    expect(swSrc).toMatch(/keep only the newest/);
  });
  it("Hammer of the Ancients lands with the heavy hammer impact; hurt and death stay voice-free", () => {
    expect(resolveSfx("land", "bzk_hammer")).toBe("hammer");
    expect(resolveSfx("swing", "bzk_hammer|axe")).toBe("swing_heavy");
    expect(SFX_GROUPS.hurt).toBeDefined();
    expect(SFX_GROUPS.death).toBeDefined();
  });
});

describe("v1.40 Hammer of the Ancients: the spirit hammer", () => {
  it("appears over the target area at the cast, falls and lands exactly on the swing's hit, then plays its impact", () => {
    const g = hero("berserker", { bzk_hammer: 10 });
    sounds.length = 0;
    expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
    expect(g.hammers.length).toBe(1);
    const h = g.hammers[0];
    const a = g.player.action!;
    expect(h.fall).toBeCloseTo(a.dur * 0.6, 5);
    expect(h.hitT).toBe(-1);
    step(g, Math.floor((h.fall * 60) / 2));
    expect(hammerPhase(h).fall).toBeGreaterThan(0.3);
    expect(hammerPhase(h).impact).toBe(-1);
    step(g, Math.ceil((h.fall * 60) / 2) + 2);
    expect(h.hitT).toBeGreaterThan(0);
    expect(Math.abs(h.hitT - h.fall)).toBeLessThan(0.05);
    expect(sounds).toContain("land"); // → the "hammer" impact sound for bzk_hammer
    step(g, Math.ceil(HAMMER_IMPACT_LIFE * 60) + 2);
    expect(g.hammers.length).toBe(0);
  });
  it("damage and reach are unchanged (one hit per enemy in the same radius)", () => {
    expect(BZ.HAMMER_R).toBeGreaterThan(0);
    const r = measure("berserker", "bzk_hammer", 0);
    expect(r.hits).toBeGreaterThanOrEqual(1);
  });
});

describe("v1.40 attacks use the hero's current attack speed", () => {
  it("the rule", () => {
    expect(atkTime(1, 0)).toBe(1);
    expect(atkTime(1, 1)).toBe(0.5);
  });
  it("Frenzy, then Hammer: the slam and the spirit hammer are faster than Hammer without Frenzy", () => {
    const run = (frenzyFirst: boolean) => withRandom(0.1, () => {
      const g = hero("berserker", { bzk_frenzy: 10, bzk_hammer: 10 });
      if (frenzyFirst) {
        for (let i = 0; i < 4; i++) {
          g.player.action = null;
          g.castSkill("bzk_frenzy", g.derived());
          for (let k = 0; k < 120 && g.player.action; k++) step(g);
        }
        expect(g.player.frenzy.stacks).toBeGreaterThanOrEqual(3);
      }
      g.player.resource = 150;
      g.player.action = null;
      expect(g.castSkill("bzk_hammer", g.derived())).toBe(true);
      const dur = g.player.action!.dur;
      const fall = g.hammers[0].fall;
      let frames = 0;
      while (g.player.action && frames < 600) { step(g); frames++; }
      return { dur, fall, secs: frames / 60 };
    });
    const slow = run(false);
    const fast = run(true);
    expect(fast.dur).toBeLessThan(slow.dur * 0.8);
    expect(fast.fall).toBeLessThan(slow.fall * 0.8);
    expect(fast.secs).toBeLessThan(slow.secs * 0.8);
  });

  // every active skill of the classes that attack (and the Basics everyone has): with more attack speed, an attack
  // must either finish sooner or land more weapon hits in the same time. Buffs (no weapon hit) are left alone.
  const ATTACK_CLASSES: HeroClass[] = ["barbarian", "amazon", "berserker"];
  const ids = SKILLS.filter((s) => s.kind === "active" && s.implemented && (ATTACK_CLASSES.includes(s.cls as HeroClass) || s.id === "basic_attack" || s.id === "basic_throw" || s.id === "basic_shoot"));
  for (const s of ids) {
    const cls = (s.cls === "any" ? "barbarian" : s.cls) as HeroClass;
    it(`${cls} ${s.name} (${s.id})`, () => {
      const a = measure(cls, s.id, 0);
      const b = measure(cls, s.id, 0.8);
      expect(b.ok).toBe(a.ok);
      if (!a.ok || a.hits === 0) {
        // not an attack (a warcry, buff, decoy...): attack speed changes nothing
        expect(b.hits).toBe(0);
        return;
      }
      if (s.id === "bzk_quake" || s.id === "bzk_chains") {
        // v1.70: the two zone Ultimates ignore attack speed (Frenzy's stacks and Wrath made a zone pulse 2-3x as often)
        expect(b.hits, JSON.stringify({ a, b })).toBe(a.hits);
        return;
      }
      const faster = b.dur < a.dur * 0.9 || b.hits > a.hits;
      expect(faster, JSON.stringify({ a, b })).toBe(true);
    });
  }

  it("the skills that used to ignore it: Whirlwind hits, Leap Attack, Ground Stomp, Earthquake and Chain Blades", () => {
    const pair = (cls: HeroClass, id: string) => [measure(cls, id, 0), measure(cls, id, 0.8)];
    const [ww0, ww1] = pair("barbarian", "whirlwind");
    expect(ww1.hits).toBeGreaterThan(ww0.hits);
    const [la0, la1] = pair("barbarian", "leap_attack");
    expect(la1.dur).toBeLessThan(la0.dur);
    const [bw0, bw1] = pair("berserker", "bzk_whirlwind");
    expect(bw1.hits).toBeGreaterThan(bw0.hits);
    const [bl0, bl1] = pair("berserker", "bzk_leap");
    expect(bl1.dur).toBeLessThan(bl0.dur);
    const [st0, st1] = pair("berserker", "bzk_stomp");
    expect(st1.dur).toBeLessThan(st0.dur);
    const [q0, q1] = pair("berserker", "bzk_quake");
    expect(q1.hits).toBe(q0.hits); // v1.70: zone Ultimates ignore attack speed
    const [c0, c1] = pair("berserker", "bzk_chains");
    expect(c1.hits).toBe(c0.hits);
    expect(WW_TICK).toBe(0.22); // the base numbers themselves are unchanged
    expect(BZ.QUAKE_TICK).toBe(1);
    expect(BZ.CHAINS_HIT_CD).toBe(0.35);
    expect(BZ.CHAINS_SPIN).toBeCloseTo(Math.PI * 1.6);
    expect(BZ.CHAINS_BLADES).toBe(3);
  });
  it("plain Leap (a jump, not an attack) and spells keep their own timing: spells use cast speed", () => {
    expect(measure("barbarian", "leap", 0.8).dur).toBe(measure("barbarian", "leap", 0).dur);
    for (const [cls, id] of [["sorceress", "fire_bolt"], ["sorceress", "frost_nova"], ["wizard", "wiz_ember_bolt"]] as const) {
      const sp = SKILLS.find((s) => s.id === id);
      if (!sp) continue;
      const a = measure(cls, id, 0);
      const b = measure(cls, id, 0.8);
      expect(a.type).toBe("spell");
      expect(b.dur).toBe(a.dur);
    }
  });
});

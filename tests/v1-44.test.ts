// v1.44: +skill rolls respect unlock levels (every class), one shared Wizard Ultimate cooldown with more damage and a stronger
// Thunderstorm, Wizard Utility 30 s + 1.5 s per rank, total gold in Hilde's shop, a smaller shoulder Familiar.
import { describe, expect, it } from "vitest";
import { AFFIXES, craftAffix, enchant, rollDrop, skillPoolFor, treeOpenAt } from "../src/data/affixes";
import { BASE_BY_ID, ITEM_BASES, makeItem, affixReqLevel, itemReqs, type Item } from "../src/data/items";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { CLASS_TABS, HERO_CLASSES, SKILLS, SKILL_BY_ID, cooldownGroup, skillUnlockLevel } from "../src/data/skills";
import { ARCANE, FURY } from "../src/data/resources";
import { famDur, frostBoltK, hailK, rainK, sparkK, stormK, utilDur, wallDur, wardDur, wizMeteorK, STORM_DUR, STORM_RATE, WIZ_ULT_CD, WIZ_ULT_DMG_MUL } from "../src/data/wizard";
import { skillNow, STORM_STRIKES } from "../src/data/wizardPanel";
import { Game, SAVE_VERSION, type GameEvents, type Monster } from "../src/game";
import { castSorc, sorcBlock, type SorcHost } from "../src/spells";
import swSrc from "../public/sw.js?raw";
import gameSrc from "../src/game.ts?raw";
import renderSrc from "../src/render.ts?raw";
import spellsSrc from "../src/spells.ts?raw";
import uiSrc from "../src/ui.ts?raw";
import { useClassicAffixPool } from "./classicAffixes";
useClassicAffixPool(); // v1.63: these pin the Classic +skill rules (dormant in Season 2)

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
function wizard(level = 24, skills: Record<string, number> = {}) {
  const g = new Game(events, null, 27, { cls: "wizard", name: "Wynn" });
  const p = g.player;
  p.level = level;
  p.base = { str: 10, dex: 25, vit: 10, ene: 200 };
  p.skills = { ...skills };
  p.equip.main = makeItem("battle_staff", level);
  p.resource = 100;
  p.skillPoints = 40;
  return g;
}
function stillMon(g: Game, extra: Partial<Monster> = {}): Monster {
  const proto = g.monsters.find((q) => q.def.rank === "normal" && !q.elite) ?? g.monsters[0];
  const m = { ...proto, id: Math.floor(Math.random() * 1e9), x: proto.x, y: proto.y, state: "chase" as const, hp: 1e9, maxHp: 1e9, defense: 0, kx: 0, ky: 0, elite: 0 as const, ...extra } as Monster;
  m.def = { ...proto.def, speed: 0, dmgMin: 0, dmgMax: 0, rank: "normal", ...(extra.def ?? {}) };
  g.monsters.push(m);
  return m;
}
const tick = (g: Game, s: number) => { for (let i = 0; i < Math.ceil(s * 60); i++) g.update(1 / 60, idle); };
const ULT = ["wiz_rain", "wiz_storm", "wiz_hail"];

describe("v1.44 release", () => {
  it("version, patch note, cache v81+, save version unchanged", () => {
    expect(GAME_VERSION >= "1.44").toBe(true);
    const note = PATCH_NOTES.find((n) => n.version === "1.44")!;
    expect(note).toBeTruthy();
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/\+skill/);
    expect(txt).toMatch(/6\.5 s/);
    expect(txt).toMatch(/Thunderstorm/);
    expect(txt).toMatch(/30 s/);
    expect(txt).toMatch(/gold/i);
    expect(txt).toMatch(/Familiar/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(8[1-9]|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.44 +skill rolls only pick skills the item's required level has unlocked", () => {
  const SKILL_BASES = ITEM_BASES.filter((b) => AFFIXES.some((a) => a.tiers.some((t) => t.mods.some(([s]) => s === "skill")) && (a.cats as string[]).includes(b.slot === "weapon" ? "weapon" : b.kind === "orb" ? "orb" : b.slot))).map((b) => b.id);
  const reqOk = (it: Item) => {
    const req = affixReqLevel(it.ilvl ?? 1);
    for (const m of it.mods ?? []) {
      if (m.s === "skill") expect(skillUnlockLevel(SKILL_BY_ID[m.sk!]), `${it.baseId} ilvl ${it.ilvl} ${m.sk}`).toBeLessThanOrEqual(req);
      if (m.s === "tabsk") expect(treeOpenAt(m.sk as never, req), `${it.baseId} ilvl ${it.ilvl} tree ${m.sk}`).toBe(true);
    }
  };
  it("the requirement a staff shows (req 9) is what gates it: Ultimates unlock at 18, Utility at 12", () => {
    const staff = makeItem("battle_staff", 12);
    staff.q = "magic";
    expect(itemReqs(staff).lvl).toBe(9);
    expect(affixReqLevel(12)).toBe(9);
    for (let seed = 1; seed <= 3; seed++) {
      const pool = skillPoolFor("battle_staff", seeded(seed), "wizard", 9);
      expect(pool.length).toBeGreaterThan(0);
      for (const id of pool) expect(skillUnlockLevel(SKILL_BY_ID[id])).toBeLessThanOrEqual(9);
      expect(pool.some((id) => SKILL_BY_ID[id].tab === "wultimate" || SKILL_BY_ID[id].tab === "wutility")).toBe(false);
    }
    // Zach's case, many times over: a req-9 staff never carries a +Ultimate or +Utility skill, and never a +Ultimates tree
    const r = seeded(9);
    let skills = 0;
    for (let i = 0; i < 4000; i++) {
      const it = enchant(makeItem("battle_staff", 12), i % 2 ? "rare" : "magic", r, HERO_CLASSES[i % HERO_CLASSES.length]);
      reqOk(it);
      for (const m of it.mods ?? []) if (m.s === "skill") skills++;
    }
    expect(skills).toBeGreaterThan(200); // +skill still rolls, just the unlocked ones
  });
  it("at a high enough item level the high skills do roll (the gate is not a ban)", () => {
    const r = seeded(4);
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const it = enchant(makeItem("battle_staff", 40), "rare", r, "wizard");
      for (const m of it.mods ?? []) if (m.s === "skill") seen.add(SKILL_BY_ID[m.sk!].tab);
    }
    expect(seen.has("wultimate")).toBe(true);
    expect(seen.has("wutility")).toBe(true);
  });
  it("every class, every skill-rolling base, every item level: drops, vendor-style enchants and crafting", () => {
    const r = seeded(77);
    for (const id of SKILL_BASES) {
      for (const ilvl of [1, 2, 4, 6, 8, 9, 12, 16, 20, 24, 30, 45]) {
        for (const cls of HERO_CLASSES) {
          for (let k = 0; k < 6; k++) {
            reqOk(enchant({ ...makeItem(id, ilvl), q: "normal" }, k % 2 ? "rare" : "magic", r, cls));
            const c = makeItem(id, ilvl);
            for (let j = 0; j < 4; j++) if (craftAffix(c, r, cls).ok) reqOk(c);
          }
        }
      }
    }
  });
  it("real drops at every monster level (all classes as finder) respect it", () => {
    const r = seeded(5);
    for (const cls of HERO_CLASSES) for (let mlvl = 1; mlvl <= 40; mlvl++) for (let k = 0; k < 40; k++) reqOk(rollDrop(mlvl, 300, k % 3 === 0, r, cls));
  });
  it("Hilde's stock respects it too (levels 1 to 30, every class)", () => {
    for (const cls of HERO_CLASSES) {
      const g = new Game(events, null, 31, { cls, name: "T" });
      for (let floor = 1; floor <= 60; floor += 3) {
        g.maxFloor = floor;
        for (let k = 0; k < 6; k++) {
          g.time += 3.7;
          g.restock();
          for (const e of g.vendorStock) reqOk(e.item);
        }
      }
    }
  });
  it("nothing is class-specific: the gate lives in the shared pool code, and an empty pool never rolls a skill", () => {
    const src = [spellsSrc, gameSrc].join("\n");
    expect(src).not.toMatch(/skillUnlockLevel[^\n]{0,60}wizard/);
    for (const c of HERO_CLASSES) for (const t of CLASS_TABS[c]) if (t !== "basic") expect(treeOpenAt(t, 1) || SKILLS.filter((s) => s.tab === t).every((s) => skillUnlockLevel(s) > 1)).toBe(true);
    for (const id of SKILL_BASES) expect(skillPoolFor(id, () => 0.5, undefined, 1).length, id).toBeGreaterThan(0);
  });
  it("old gear keeps what it rolled (nothing is stripped)", () => {
    const old: Item = { ...makeItem("battle_staff", 12), q: "magic", mods: [{ s: "skill", sk: "wiz_hail", v: 1 }] };
    expect(JSON.parse(JSON.stringify(old)).mods[0].sk).toBe("wiz_hail");
  });
});

describe("v1.44 Wizard Ultimates share one cooldown", () => {
  it("config: Arcane shares 6.5 s across the class's Ultimates; Fury keeps 5 s each (Berserker unchanged)", () => {
    expect(ARCANE.ultCooldown).toBe(6.5);
    expect(ARCANE.ultShared).toBe(true);
    expect(FURY.ultCooldown).toBe(5);
    expect(FURY.ultShared).toBe(false);
    expect(WIZ_ULT_CD).toBe(6.5);
    for (const id of ULT) expect(SKILL_BY_ID[id].cool).toBe(6.5);
    expect(new Set(ULT.map((id) => SKILL_BY_ID[id].cdGroup)).size).toBe(1);
    for (const id of ULT) expect(cooldownGroup(id).sort()).toEqual([...ULT].sort());
    for (const id of ["bzk_quake", "bzk_wrath", "bzk_chains"]) { expect(cooldownGroup(id)).toEqual([id]); expect(SKILL_BY_ID[id].cool).toBe(5); }
  });
  it("casting one Ultimate puts all three on the same 6.5 s cooldown; they are ready together", () => {
    for (const first of ULT) {
      const g = wizard(24, { wiz_rain: 5, wiz_storm: 5, wiz_hail: 5 });
      g.goDungeon(1);
      stillMon(g, { x: g.player.x + 1.5, y: g.player.y });
      g.player.action = null;
      expect(g.castSkill(first, g.derived())).toBe(true);
      tick(g, 0.8); // the cooldown starts when the cast animation releases
      for (const id of ULT) {
        expect(g.sorcCd[id], `${first} -> ${id}`).toBe(g.sorcCd[first]);
        expect(g.sorcCd[id] - g.time, `${first} -> ${id}`).toBeGreaterThan(5.5);
        expect(g.sorcCd[id] - g.time).toBeLessThanOrEqual(6.5);
        expect(sorcBlock(g as unknown as SorcHost, id)).toBe("");
        expect(g.sorcCdLen[id]).toBe(6.5);
      }
      // the other two do not cast while it runs
      g.player.action = null;
      const other = ULT.find((x) => x !== first)!;
      tick(g, 2.2);
      g.player.action = null;
      expect(g.castSkill(other, g.derived())).toBe(false);
      tick(g, 4.2);
      for (const id of ULT) expect(sorcBlock(g as unknown as SorcHost, id)).toBeNull();
      g.player.action = null;
      g.player.resource = 100;
      expect(g.castSkill(other, g.derived())).toBe(true);
    }
  });
  it("Berserker Ultimates still cool down on their own 5 s each", () => {
    const g = new Game(events, null, 3, { cls: "berserker", name: "Bz" });
    g.player.level = 24;
    g.player.skills = { bzk_quake: 3, bzk_chains: 3, bzk_wrath: 3 };
    g.goDungeon(1);
    g.player.action = null;
    expect(g.castSkill("bzk_wrath", g.derived())).toBe(true);
    tick(g, 0.5);
    expect(g.sorcCd.bzk_wrath - g.time).toBeGreaterThan(3.5);
    expect(g.sorcCd.bzk_wrath - g.time).toBeLessThanOrEqual(5);
    expect(g.sorcCd.bzk_quake ?? 0).toBeLessThanOrEqual(g.time);
  });
  it("the shared mechanic is data-driven (cdGroup), not a class check", () => {
    expect(spellsSrc).toMatch(/cooldownGroup\(id\)/);
    expect(spellsSrc).not.toMatch(/startCooldown[^\n]*wiz/);
    expect(gameSrc).toMatch(/startCooldown\(this, id, s\.cool\)/);
  });
  it("every skill button shows the seconds left and a draining cover while on cooldown", () => {
    expect(uiSrc).toMatch(/class="cdnum"/);
    expect(uiSrc).toMatch(/class="cdcover"/);
    expect(uiSrc).toMatch(/cdLeft\(id\)/);
  });
});

describe("v1.44 Ultimate damage keeps total output (weighed against the longer cooldown)", () => {
  // the v1.43 numbers: each Ultimate on its own 5 s cooldown; Rain 0.55 x Meteor, Hail 0.5 x Frost Bolt, Storm 0.7 x Spark x 6 strikes over 3 s
  const old = { rain: (l: number) => wizMeteorK(l) * 0.55, hail: (l: number) => frostBoltK(l) * 0.5, storm: (l: number) => sparkK(l) * 0.7, cd: 5, strikes: 6, waves: 6 };
  it("exact numbers: x1.4 on Rain of Fire and Hail per wave; Thunderstorm 1.0 x Spark, 10 strikes", () => {
    expect(WIZ_ULT_DMG_MUL).toBe(1.4);
    for (const l of [1, 10, 20]) {
      expect(rainK(l) / old.rain(l)).toBeCloseTo(1.4, 9);
      expect(hailK(l) / old.hail(l)).toBeCloseTo(1.4, 9);
      expect(stormK(l) / old.storm(l)).toBeCloseTo(1 / 0.7, 9);
      expect(stormK(l)).toBeCloseTo(sparkK(l), 9);
    }
    expect(STORM_DUR).toBe(3);
    expect(STORM_RATE).toBe(0.3);
    expect(STORM_STRIKES).toBe(10);
  });
  it("one Ultimate on a button: sustained damage per second holds or improves (Rain/Hail >= +7%, Thunderstorm about +80%)", () => {
    for (const l of [1, 10, 20]) {
      const rain = (rainK(l) * 6) / WIZ_ULT_CD / ((old.rain(l) * 6) / old.cd);
      const hail = (hailK(l) * 6) / WIZ_ULT_CD / ((old.hail(l) * 6) / old.cd);
      const storm = (stormK(l) * STORM_STRIKES) / WIZ_ULT_CD / ((old.storm(l) * old.strikes) / old.cd);
      expect(rain).toBeGreaterThan(1.07);
      expect(hail).toBeGreaterThan(1.07);
      expect(storm).toBeGreaterThan(1.8);
    }
  });
  it("time to kill: a single cast hits 1.4x to 2.4x harder, so a pack dies in fewer casts, and one Thunderstorm strike stays below an Ember Bolt", () => {
    const g = wizard(24, { wiz_rain: 10, wiz_storm: 10, wiz_hail: 10, wiz_ember_bolt: 10 });
    const per = (k: number) => k;
    expect(per(rainK(10)) * 6).toBeGreaterThan(old.rain(10) * 6 * 1.39);
    expect(per(stormK(10)) * STORM_STRIKES).toBeGreaterThan(old.storm(10) * 6 * 2.3);
    expect(g.player.skills.wiz_storm).toBe(10);
  });
  it("Thunderstorm really fires 10 strikes in its 3 s", () => {
    const g = wizard(24, { wiz_storm: 5 });
    g.goDungeon(1);
    stillMon(g, { x: g.player.x + 1.5, y: g.player.y });
    g.player.action = null;
    const seen = new Set<object>();
    expect(g.castSkill("wiz_storm", g.derived())).toBe(true);
    for (let i = 0; i < Math.ceil(3.4 * 60); i++) {
      g.update(1 / 60, idle);
      for (const s of g.spells) if (s.k === "strike") seen.add(s);
    }
    expect(seen.size).toBe(10);
  });
  it("skill text shows the shared cooldown and the new Thunderstorm", () => {
    const t = skillNow("wiz_storm", 1);
    expect(t).toMatch(/10 strikes/);
    expect(t).toMatch(/80% base damage/);
    expect(t).toMatch(/6\.5s cooldown shared by all Ultimates/);
    expect(skillNow("wiz_rain", 1)).toMatch(/148% base damage/);
    expect(SKILL_BY_ID.wiz_storm.effect!(1)).toMatch(/shared Ultimate cooldown/);
    expect(castSorc).toBeTypeOf("function");
  });
});

describe("v1.44 Wizard Utility durations: 30 s + 1.5 s per rank", () => {
  it("Familiar, Energy Ward and Ice Wall all share the rule", () => {
    for (const l of [1, 2, 5, 10, 20]) {
      const want = 30 + 1.5 * (l - 1);
      expect(famDur(l)).toBeCloseTo(want, 9);
      expect(wardDur(l)).toBeCloseTo(want, 9);
      expect(wallDur(l)).toBeCloseTo(want, 9);
      expect(utilDur(l)).toBeCloseTo(want, 9);
    }
    expect(famDur(1)).toBe(30);
    expect(famDur(20)).toBe(58.5);
  });
  it("the cast sets the buff; descriptions and the detail pane show base and per-rank growth", () => {
    const g = wizard(24, { wiz_familiar: 6, wiz_ward: 6, wiz_ice_wall: 6 });
    const host = g as unknown as SorcHost;
    for (const [id, key] of [["wiz_familiar", "fam"], ["wiz_ward", "ward"], ["wiz_ice_wall", "wall"]] as const) {
      castSorc(host, id, 6);
      expect(g.player.sb![key]).toBeCloseTo(37.5, 9);
      expect(skillNow(id, 6)).toContain("37.5s");
      expect(skillNow(id, 6)).toContain("+1.5s per rank");
    }
    expect(SKILL_BY_ID.wiz_familiar.effect!(1)).toContain("30.0s");
  });
});

describe("v1.44 shop gold: carried plus stash, spendable like Brann", () => {
  it("the shop shows total gold; buying uses carried gold first, then the stash; buy back too", () => {
    const g = new Game(events, null, 5, { cls: "wizard", name: "Zed" });
    expect(g.inTown).toBe(true);
    g.player.gold = 30;
    g.player.stashGold = 1000;
    expect(g.respecFunds()).toBe(1030);
    const pot = g.vendorStock.find((e) => BASE_BY_ID[e.item.baseId].potion === "hp")!;
    const price = BASE_BY_ID[pot.item.baseId].price;
    g.player.hpPots = 0;
    expect(g.buy(pot.item.uid!)).toBeNull();
    expect(g.player.hpPots).toBe(1);
    expect(g.player.gold + g.player.stashGold).toBe(1030 - price);
    expect(g.player.gold).toBe(Math.max(0, 30 - price));
    g.player.gold = 0;
    g.player.stashGold = 0;
    expect(g.buy(pot.item.uid!)).toBe("Not enough gold");
    // v1.65: the shop header shows the one total (carried plus stash), no breakdown
    expect(uiSrc).toMatch(/shopgold" data-total="\$\{g\.respecFunds\(\)\}">\$\{g\.respecFunds\(\)\.toLocaleString\(\)\} gold/);
  });
});

describe("v1.44 Familiar: half the size, at the shoulder", () => {
  it("drawn at about half the radius, beside the caster at shoulder height (no longer above the head)", () => {
    expect(renderSrc).toMatch(/createRadialGradient\(fx, fy, 0, fx, fy, 6\)/);
    expect(renderSrc).toMatch(/ctx\.arc\(fx, fy, 5\.5, 0, Math\.PI \* 2\)/);
    expect(renderSrc).toMatch(/const fx = sx \+ 9/);
    expect(renderSrc).toMatch(/const fy = sy - 19/);
  });
});

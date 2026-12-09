// v1.63 Season 2: Classic (v1.62) frozen at /classic/, Season 2 save keys and the one-time copy, only the Wizard, Berserker and
// Wildlance, +tier skills instead of +skills (old lines inert), no bows, life leech retuned in src/balance.ts, season in telemetry.
import { beforeEach, describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore node types are not in tsconfig
import { readFileSync } from "node:fs";

class MemStorage {
  m = new Map<string, string>();
  limit = Infinity;
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) {
    const size = [...this.m.entries()].reduce((a, [kk, vv]) => a + (kk === k ? 0 : kk.length + vv.length), 0) + k.length + String(v).length;
    if (size > this.limit) throw new Error("QuotaExceededError");
    this.m.set(k, String(v));
  }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}
const mem = new MemStorage();
(globalThis as unknown as { localStorage: MemStorage }).localStorage = mem;

const save = await import("../src/save");
const { Game, LEECH_TIER_DRAIN, SAVE_VERSION } = await import("../src/game");
const { BAL } = await import("../src/balance");
const { makeItem, ITEM_BASES, rollBase, CLASS_DROP_WEIGHTS } = await import("../src/data/items");
const { AFFIXES, AFFIX_BY_ID, craftAffix, enchant, modInert, modText, rollDrop } = await import("../src/data/affixes");
const { SEASON, SEASON_CLASSES, SKILL_BY_ID, tierOfTab, SKILLS } = await import("../src/data/skills");
const { modLine } = await import("../src/tints");
const { Telemetry } = await import("../src/telemetry");
const { GAME_VERSION, PATCH_NOTES } = await import("../src/data/patchNotes");
const { patchClassicSw, patchClassicVite } = await import("../scripts/classic-patch.mjs");
const classicHeroesSrc = (await import("./fixtures/classic-v162-heroes.txt?raw")).default as string;
const classicCssSrc = readFileSync(new URL("./fixtures/classic-v162-styles.css", import.meta.url), "utf8");
const viteCssSrc = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const swSrc = (await import("../public/sw.js?raw")).default as string;
const viteSrc = (await import("../vite.config.ts?raw")).default as string;
const indexSrc = (await import("../index.html?raw")).default as string;
const heroesSrc = (await import("../src/heroes.ts?raw")).default as string;
const gameSrc = (await import("../src/game.ts?raw")).default as string;
const balSrc = (await import("../src/balance.ts?raw")).default as string;

const events = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const heroSave = (cls: string, level: number, name = "") => {
  const g = new Game(events, null, 5, { cls: cls as "wizard", name });
  g.player.level = level;
  return { ...g.toSave(), savedAt: 1000 + level };
};
const C = { KEY: "ember-crypt-save-v1", BAK1: "ember-crypt-save-bak1", BAD: "ember-crypt-save-damaged", SHARED: "ember-crypt-stash-shared-v8", LAST: "ember-crypt-last-slot" };
const slotK = (k: string, n: number) => (n === 1 ? k : `${k}#${n}`);

beforeEach(() => {
  mem.clear();
  mem.limit = Infinity;
  save.setSlot(1);
});

describe("v1.63 release", () => {
  it("version 1.63 or newer, its patch note in plain words, cache v100 or newer, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.63);
    const n = PATCH_NOTES.find((x) => x.version === "1.63")!;
    expect(n.version).toBe("1.63");
    const t = n.notes.join(" ");
    expect(t).toMatch(/Season 2/);
    expect(t).toMatch(/Classic/);
    expect(t).toMatch(/Wizard, the Berserker or the Wildlance/);
    expect(t).toMatch(/saves are safe/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{4}|[1-9]\d{2})/);
    expect(SAVE_VERSION).toBe(8);
    expect(SEASON).toBe(2);
  });
});

describe("Season 2 saves: own keys, a one-time copy that never moves anything", () => {
  const seedClassic = () => {
    mem.setItem(C.KEY, JSON.stringify(heroSave("barbarian", 40, "Conan")));
    mem.setItem(slotK(C.KEY, 2), JSON.stringify(heroSave("wizard", 22, "Merl")));
    mem.setItem(slotK(C.BAK1, 2), JSON.stringify(heroSave("wizard", 21, "Merl")));
    mem.setItem(slotK(C.KEY, 3), "{damaged");
    mem.setItem(slotK(C.BAK1, 3), JSON.stringify(heroSave("berserker", 30, "Bjorn")));
    mem.setItem(slotK(C.KEY, 4), JSON.stringify(heroSave("sorceress", 50, "Lyra")));
    mem.setItem(slotK(C.KEY, 5), JSON.stringify(heroSave("wildlance", 12, "Kaya")));
    mem.setItem(C.SHARED, JSON.stringify({ v: 8, at: 77, tabs: [[{ item: makeItem("ring", 3), x: 0, y: 0 }]], open: 4 }));
    mem.setItem(C.LAST, "5");
    mem.removeItem("ember-crypt-s2-last-slot"); // a first launch: no Season 2 key yet
  };
  const classicKeys = () => new Map([...mem.m.entries()].filter(([k]) => !k.startsWith("ember-crypt-s2-")));

  it("every Season 2 key starts with ember-crypt-s2- (Classic keeps the old names)", () => {
    expect(save.KEY).toBe("ember-crypt-s2-save-v1");
    save.saveGame(heroSave("wizard", 3) as never);
    save.saveSharedStash(5, [[]], 3);
    save.setSlot(2);
    expect([...mem.m.keys()].every((k) => k.startsWith("ember-crypt-s2-") || k === "ember-crypt-settings-v1")).toBe(true);
  });

  it("copies the Season 2 classes and the stash, leaves Classic heroes in Classic, and changes no Classic key", () => {
    seedClassic();
    const before = classicKeys();
    const r = save.seasonCopy()!;
    expect(r.copied.sort()).toEqual([2, 3, 5]);
    expect(r.classic.sort()).toEqual([1, 4]);
    expect(r.failed).toEqual([]);
    expect(r.stash).toBe(true);
    // Classic is byte-for-byte what it was
    expect(classicKeys()).toEqual(before);
    // Season 2 reads its copies
    expect(save.readSlot(2)?.player.name).toBe("Merl");
    expect(save.readSlot(3)?.player.name).toBe("Bjorn"); // damaged main: kept, and the readable backup came along
    expect(mem.getItem(slotK("ember-crypt-s2-save-v1", 3))).toBe("{damaged");
    expect(save.readSlot(5)?.player.cls).toBe("wildlance");
    expect(save.readSlot(1)).toBeNull();
    expect(save.readSlot(4)).toBeNull();
    expect(save.loadSharedStash()!.open).toBe(4);
    expect(save.lastSlot()).toBe(5);
    // the hidden Classic heroes are counted for the hint, and their slots are free in Season 2
    expect(save.classicOnlyHeroes().map((h) => h.name).sort()).toEqual(["Conan", "Lyra"]);
    expect(save.freeSlot()).toBe(1);
    // once only
    expect(save.seasonCopy()).toBeNull();
  });

  it("never overwrites a Season 2 slot, and playing Season 2 never writes a Classic key", () => {
    seedClassic();
    mem.setItem(slotK("ember-crypt-s2-save-v1", 2), JSON.stringify(heroSave("wizard", 60, "Mine")));
    save.seasonCopy();
    expect(save.readSlot(2)?.player.name).toBe("Mine");
    const before = classicKeys();
    save.setSlot(2);
    const d = save.readSlot(2)!;
    d.player.gold = 999;
    save.saveGame(d, { force: true });
    save.saveSharedStash(500, [[]], 5);
    save.deleteHero(5);
    expect(classicKeys()).toEqual(before);
  });

  it("storage full: what was written for that slot is removed, nothing Classic is touched, and it is tried again next launch", () => {
    seedClassic();
    const before = classicKeys();
    const used = [...mem.m.entries()].reduce((a, [k, v]) => a + k.length + v.length, 0);
    mem.limit = used + (mem.getItem(slotK(C.KEY, 2))!.length + 40); // room for slot 2 only
    const r = save.seasonCopy()!;
    expect(r.copied).toEqual([2]);
    expect(r.failed.length).toBeGreaterThan(0);
    expect(classicKeys()).toEqual(before);
    expect(mem.getItem(slotK("ember-crypt-s2-save-v1", 3))).toBeNull();
    mem.limit = Infinity;
    const again = save.seasonCopy()!;
    expect(again.copied.sort()).toEqual([3, 5]);
    expect(save.seasonCopy()).toBeNull();
  });

  it("a Files backup / save code still round-trips (Season 2 heroes)", () => {
    const d = heroSave("berserker", 33, "Ulf");
    const back = save.importCode(save.exportCode(d as never))!;
    expect(back.player.name).toBe("Ulf");
    expect(back.player.cls).toBe("berserker");
    expect(save.backupFileName(33, new Date(2026, 11, 7), "berserker")).toBe("ember-crypt-berserker-lv33-2026-12-07.embercrypt");
  });

  it("the boot shell, repair and first-launch check use the Season 2 keys and leave Classic's worker and caches alone", () => {
    expect(indexSrc).toMatch(/"ember-crypt-s2-save-v1"/);
    expect(indexSrc).toMatch(/classic/);
    expect(indexSrc).toMatch(/ember-crypt-classic-/);
  });
});

describe("New hero: only the Wizard, Berserker and Wildlance; Classic one tap away", () => {
  it("the class list and the Classic button", () => {
    expect(SEASON_CLASSES).toEqual(["wizard", "berserker", "wildlance"]);
    expect(heroesSrc).toMatch(/const cards = SEASON_CLASSES/);
    expect(heroesSrc).toMatch(/data-hact="classic">Classic <small>Season 1 ›<\/small>/);
    expect(heroesSrc).not.toMatch(/Barbarian, Amazon, Sorceress, Wizard/);
  });
});

describe("drops: no Classic +skills, no mana leech, no bows; +tier skills instead", () => {
  const RETIRED = new Set(["skill", "clsk", "tabsk", "ml"]);
  it("the retired affixes are marked and the tier affix is in the pool", () => {
    for (const id of RETIRED) expect(AFFIX_BY_ID[id].retired).toBe(true);
    expect(AFFIX_BY_ID.tiersk.retired).toBeFalsy();
    expect(AFFIXES.filter((a) => !a.retired).some((a) => a.id === "tiersk")).toBe(true);
  });
  it("15k drops, enchants and crafts for each Season 2 class: never a retired line; tier lines respect the item's level", () => {
    for (const cls of SEASON_CLASSES) {
      const r = rng(cls.length * 97);
      let tiers = 0;
      const seen = new Set<string>();
      for (let i = 0; i < 15000; i++) {
        const ml = 1 + Math.floor(r() * 90);
        const it = rollDrop(ml, 100, r() < 0.2, r, cls);
        if (it.baseId === "short_bow" || it.baseId === "long_bow" || it.baseId === "arrows") throw new Error(`bow dropped for ${cls}`);
        for (const m of it.mods ?? []) {
          expect(RETIRED.has(m.s), `${cls} ${m.s}`).toBe(false);
          if (m.s === "tiersk") {
            tiers++;
            seen.add(m.sk!);
          }
        }
      }
      expect(tiers, cls).toBeGreaterThan(100);
      expect([...seen].sort()).toEqual(["basic", "combat", "ultimate", "utility"]);
      for (let i = 0; i < 400; i++) {
        const it = makeItem("amulet", 40);
        for (let k = 0; k < 4; k++) craftAffix(it, r, cls);
        for (const m of it.mods ?? []) expect(RETIRED.has(m.s)).toBe(false);
      }
    }
  }, 60000);
  it("a low item never rolls a tier its wearer could not have opened (req-9 piece: Basic or Combat only)", () => {
    const r = rng(9);
    for (let i = 0; i < 4000; i++) {
      const it = enchant(makeItem("helm", 11), "rare", r, "wizard");
      for (const m of it.mods ?? []) if (m.s === "tiersk") expect(["basic", "combat"]).toContain(m.sk);
    }
  });
  it("bows and arrows have no weight for the Season 2 classes (rolled bases too)", () => {
    for (const c of SEASON_CLASSES) for (const id of ["short_bow", "long_bow", "arrows"]) expect(CLASS_DROP_WEIGHTS[c][id]).toBe(0);
    const r = rng(4);
    for (let i = 0; i < 20000; i++) expect(["short_bow", "long_bow", "arrows"]).not.toContain(rollBase(r, "berserker").id);
    void ITEM_BASES;
  });
  it("Hilde never sells a bow or arrows to a Season 2 hero", () => {
    for (const cls of SEASON_CLASSES) {
      const g = new Game(events, null, 3, { cls, name: "" });
      for (let i = 0; i < 6; i++) {
        g.restock();
        for (const e of g.vendorStock) expect(["short_bow", "long_bow", "arrows"], cls).not.toContain(e.item.baseId);
      }
    }
  });
});

describe("+tier skills, and old lines that do nothing", () => {
  it("+2 to Combat Skills raises a Wizard's and a Berserker's own Combat skills, not their other tiers", () => {
    for (const cls of ["wizard", "berserker", "wildlance"] as const) {
      const g = new Game(events, null, 3, { cls, name: "" });
      g.player.level = 30;
      const mine = SKILLS.filter((s) => s.cls === cls && s.implemented);
      const combat = mine.find((s) => tierOfTab(s.tab) === "combat")!;
      const basic = mine.find((s) => tierOfTab(s.tab) === "basic")!;
      g.player.skills = { ...g.player.skills, [combat.id]: 3, [basic.id]: 3 };
      const c0 = g.skillLevel(combat.id), b0 = g.skillLevel(basic.id);
      g.player.equip.amulet = { ...makeItem("amulet", 30), q: "magic", mods: [{ s: "tiersk", v: 2, sk: "combat" }] };
      expect(g.skillLevel(combat.id), cls).toBe(c0 + 2);
      expect(g.skillLevel(basic.id), cls).toBe(b0);
    }
  });
  it("tooltip text and compare row", () => {
    expect(modText({ s: "tiersk", v: 2, sk: "ultimate" })).toBe("+2 to Ultimate Skills");
    const g = new Game(events, null, 3, { cls: "wizard", name: "" });
    const it = { ...makeItem("amulet", 30), q: "magic" as const, mods: [{ s: "tiersk" as const, v: 1, sk: "utility" }] };
    const row = g.compare(it, "amulet").find((r) => r.id === "skill:tier:utility");
    expect(row?.label).toBe("to Utility Skills");
  });
  it("Classic +skill lines and mana leech are inert (greyed, '(no effect)'); Season 2 class lines keep working", () => {
    expect(modInert({ s: "clsk", v: 2, sk: "sorceress" })).toBe(true);
    expect(modInert({ s: "tabsk", v: 2, sk: "fire" })).toBe(true);
    expect(modInert({ s: "skill", v: 1, sk: "bash" })).toBe(true);
    expect(modInert({ s: "ml", v: 4 })).toBe(true);
    expect(modInert({ s: "tabsk", v: 2, sk: "wcombat" })).toBe(false);
    expect(modInert({ s: "clsk", v: 1, sk: "berserker" })).toBe(false);
    expect(modInert({ s: "ll", v: 5 })).toBe(false);
    expect(modLine({ s: "clsk", v: 2, sk: "sorceress" }, undefined, true)).toMatch(/class="mod inert".*\(no effect\)/);
    expect(modLine({ s: "tabsk", v: 2, sk: "wcombat" }, undefined, true)).not.toMatch(/inert/);
    // an old Wizard tree line still adds to the Wizard
    const g = new Game(events, null, 3, { cls: "wizard", name: "" });
    g.player.level = 30;
    const wc = SKILLS.find((s) => s.cls === "wizard" && s.tab === "wcombat" && s.implemented)!;
    g.player.skills = { ...g.player.skills, [wc.id]: 2 };
    const l0 = g.skillLevel(wc.id);
    g.player.equip.amulet = { ...makeItem("amulet", 30), q: "magic", mods: [{ s: "tabsk", v: 2, sk: "wcombat" }, { s: "clsk", v: 2, sk: "sorceress" }] };
    expect(g.skillLevel(wc.id)).toBe(l0 + 2);
    void SKILL_BY_ID;
  });
});

describe("life leech retune (src/balance.ts)", () => {
  it("elite drains lean harder; plain monsters, act drain and the spell share unchanged; no cap tied to life", () => {
    expect(BAL.leechTierDrain).toEqual({ normal: 1, champion: 0.3, unique: 0.25, boss: 0.15, final: 0.1 });
    expect(LEECH_TIER_DRAIN).toBe(BAL.leechTierDrain);
    expect(BAL.leechActDrain).toEqual([1, 0.75, 0.5, 1 / 3, 0.25]);
    expect(BAL.leechSpellPct).toBe(20);
    expect(AFFIX_BY_ID.ll.tiers.map((t) => t.mods[0].slice(1))).toEqual([[3, 4], [5, 7], [8, 9]]);
    expect(balSrc).toMatch(/no per-second cap and no cap tied to your life/);
    expect(gameSrc).not.toMatch(/leechCap|LEECH_CAP/);
  });
});

describe("season in telemetry and feedback (no database change: it rides in the event's d)", () => {
  it("every Season 2 event carries d.season = 2; a build without a season adds nothing", () => {
    const t = new Telemetry({ store: new MemStorage() as never, ver: "1.63", season: 2 });
    t.track("death", { cls: "wizard" }, { floor: 3 });
    const q = (t as unknown as { q: { type: string; d: Record<string, unknown> }[] }).q;
    expect(q.length).toBeGreaterThan(0);
    for (const e of q) expect(e.d.season).toBe(2);
    expect(q.find((e) => e.type === "death")!.d.floor).toBe(3);
    const t1 = new Telemetry({ store: new MemStorage() as never, ver: "1.62" });
    t1.track("death", {}, { floor: 1 });
    for (const e of (t1 as unknown as { q: { d: Record<string, unknown> }[] }).q) expect(e.d.season).toBeUndefined();
  });
  it("the feedback context has season", async () => {
    const { buildContext, ActionLog } = await import("../src/feedback");
    const g = new Game(events, null, 3, { cls: "wildlance", name: "" });
    const ctx = buildContext({ game: g, ver: "1.63", season: 2, log: new ActionLog() });
    expect(ctx.season).toBe(2);
  });
});

describe("service workers: Season 2 never touches /classic/, Classic never touches Season 2", () => {
  type Res = { url?: string };
  function fakeSw(src: string, scope: string) {
    const listeners: Record<string, (e: unknown) => void> = {};
    const store = new Map<string, Map<string, unknown>>();
    const key = (r: string | Res) => (typeof r === "string" ? r : r.url!);
    const cacheOf = (n: string) => {
      if (!store.has(n)) store.set(n, new Map());
      const m = store.get(n)!;
      return { match: async (r: string | Res) => m.get(key(r)), put: async (r: string | Res, v: unknown) => void m.set(key(r), v), keys: async () => [...m.keys()].map((u) => ({ url: u })), delete: async (r: string | Res) => m.delete(key(r)), add: async (u: string) => void m.set(u, new Response("x")), addAll: async (us: string[]) => us.forEach((u) => m.set(u, new Response("x"))) };
    };
    const caches = { keys: async () => [...store.keys()], open: async (n: string) => cacheOf(n), delete: async (n: string) => store.delete(n) };
    const origin = new URL(scope).origin;
    const self = { registration: { scope }, location: { origin }, addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f), skipWaiting: async () => {}, clients: { claim: async () => {} } };
    const fetchMock = async (u: string | Res) => new Response("<html></html>", { status: 200, headers: { "x-url": key(u) } });
    new Function("self", "caches", "fetch", src)(self, caches, fetchMock);
    const fire = async (type: string, ev: Record<string, unknown>) => {
      let p: Promise<unknown> = Promise.resolve();
      listeners[type]({ ...ev, waitUntil: (x: Promise<unknown>) => (p = x), respondWith: (x: Promise<unknown>) => (p = x) });
      await p;
    };
    return { listeners, store, fire, cacheOf };
  }
  const S = "https://x.test/ember-crypt/";
  it("Season 2 activate deletes only its own old caches, never Classic's", async () => {
    const sw = fakeSw(swSrc, S);
    for (const n of ["ember-crypt-shell-v99", "ember-crypt-assets", "ember-crypt-classic-shell-v1", "ember-crypt-classic-assets"]) sw.cacheOf(n);
    await sw.fire("activate", {});
    expect([...sw.store.keys()].sort()).toEqual(["ember-crypt-assets", "ember-crypt-classic-assets", "ember-crypt-classic-shell-v1"]);
  });
  it("Season 2 answers nothing under /classic/ (pages or files), but does answer its own", async () => {
    const sw = fakeSw(swSrc, S);
    const answered = (url: string, mode = "navigate") => {
      let did = false;
      sw.listeners.fetch({ request: { method: "GET", url, mode, destination: mode === "navigate" ? "document" : "script" }, respondWith: () => (did = true) });
      return did;
    };
    expect(answered(`${S}classic/`)).toBe(false);
    expect(answered(`${S}classic/index.html`)).toBe(false);
    expect(answered(`${S}classic/assets/index-abc.js`, "cors")).toBe(false);
    expect(answered(`${S}classic/assets/sfx-abc.mp3`, "no-cors")).toBe(false);
    expect(answered(`${S}`)).toBe(true);
    expect(answered(`${S}assets/index-def.js`, "cors")).toBe(true);
  });
  it("the sound-sprite prune keeps only Season 2's newest sprite and never a Classic one", async () => {
    const sw = fakeSw(swSrc, S);
    const a = sw.cacheOf("ember-crypt-assets");
    await a.put(`${S}assets/sfx-old.mp3`, new Response("o"));
    await a.put(`${S}classic/assets/sfx-c.mp3`, new Response("c"));
    await sw.fire("fetch", { request: { method: "GET", url: `${S}assets/sfx-new.mp3`, mode: "no-cors", destination: "audio" } });
    const urls = (await a.keys()).map((r) => r.url).sort();
    expect(urls).toEqual([`${S}assets/sfx-new.mp3`, `${S}classic/assets/sfx-c.mp3`]);
  });
  it("the Classic patch (applied to the v1.62 build) gives Classic its own caches and base path", async () => {
    const v162 = swSrc.replace(/const SHELL = "ember-crypt-shell-v\d+";/, 'const SHELL = "ember-crypt-shell-v99";');
    // the v1.62 worker had no Season 2 rules: rebuild its activate line as it was
    const old = v162.replace(/for \(const k of await caches\.keys\(\)\) if \(mine\(k\) && !KEEP\.includes\(k\)\) await caches\.delete\(k\);/, "for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);");
    const classic = patchClassicSw(old);
    expect(classic).toMatch(/ember-crypt-classic-shell-v(?:1|2)/);
    expect(classic).toMatch(/ember-crypt-classic-assets/);
    const sw = fakeSw(classic, `${S}classic/`);
    for (const n of ["ember-crypt-shell-v101", "ember-crypt-assets", "ember-crypt-classic-shell-v0"]) sw.cacheOf(n);
    await sw.fire("activate", {});
    expect([...sw.store.keys()].sort()).toEqual(["ember-crypt-assets", "ember-crypt-shell-v101"]);
    expect(patchClassicVite(viteSrc)).toMatch(/base: "\/ember-crypt\/classic\/"/);
  });
});

describe("Classic back-button (Dec 7): \"Season 2 ›\" on Classic's hero select", () => {
  it("Classic's cache is bumped to classic-shell-v2 so installed copies update", async () => {
    const { CLASSIC_SHELL } = await import("../scripts/classic-patch.mjs");
    expect(CLASSIC_SHELL).toBe("ember-crypt-classic-shell-v2");
  });
  it("the patch adds the button beside Dashboard (hero list and empty New hero screen), with Season 2's Classic-button look, and goes to Season 2 after a save", async () => {
    const { patchClassicHeroes, patchClassicCss } = await import("../scripts/classic-patch.mjs");
    const h = patchClassicHeroes(classicHeroesSrc);
    expect(h.match(/data-hact="season2">Season 2 <small>›<\/small><\/button>/g)?.length).toBe(1); // the one const
    expect(h.match(/\$\{SEASON2_BTN\}/g)?.length).toBe(2); // hero list + empty New hero screen
    expect(h).toMatch(/data-hact="dash">📊 Dashboard<\/button>\$\{SEASON2_BTN\}\$\{this\.closable/);
    expect(h).toMatch(/data-hact="dash">📊 Dashboard<\/button>\$\{SEASON2_BTN\}`\}/);
    expect(h).toMatch(/a === "season2"\) \{[\s\S]*window\.dispatchEvent\(new Event\("pagehide"\)\);[\s\S]*new URL\("\.\.\/", location\.origin \+ import\.meta\.env\.BASE_URL\)/);
    // v1.66: Season 2's own Classic button is gold (kit); the frozen Classic's back button keeps the blue-grey look it shipped with
    expect(viteCssSrc).toMatch(/\.sp-classicbtn \{[^}]*\}/);
    expect(patchClassicCss(classicCssSrc).match(/\.sp-s2btn \{([^}]*)\}/)![1]).toBe(" display: inline-flex; align-items: center; gap: 6px; color: #c9d6ec !important; border-color: #5a6a8a !important; ");
    expect(() => patchClassicHeroes(h)).toThrow(); // applied once only
  });
  it("Season 2 itself keeps its own cache name (v1.63 was v100; v1.64 is v101)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.63);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{4}|[1-9]\d{2})/);
  });
});

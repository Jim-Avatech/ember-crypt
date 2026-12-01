/**
 * v1.10 (debug only): made-up data for the dashboard, for screenshots and tests. Open the game with
 * ?debug&adminmock (or ?debug&adminmock=locked). Nothing is read from or sent to any server, and it carries no real
 * player data. A build visitor without ?debug never loads this chunk.
 */
import type { AdminApi } from "./admin";

const day = (back: number) => {
  const d = new Date(Date.now() - back * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const PL = [
  { player: "00000000-0000-4000-8000-000000000001", nickname: "Tess", play_total_s: 41200, play_today_s: 3300, sessions: 31, heroes: 2, last_seen: new Date(Date.now() - 6 * 60000).toISOString() },
  { player: "00000000-0000-4000-8000-000000000002", nickname: "Brom", play_total_s: 18900, play_today_s: 0, sessions: 14, heroes: 1, last_seen: new Date(Date.now() - 26 * 3600000).toISOString() },
  { player: "00000000-0000-4000-8000-000000000003", nickname: "Kaya", play_total_s: 9400, play_today_s: 1500, sessions: 9, heroes: 1, last_seen: new Date(Date.now() - 3 * 3600000).toISOString() },
];
const H = (i: number, hid: string, name: string, cls: string, level: number, max_floor: number, tower_best: number, play_total_s: number, play_today_s: number, deaths: number, bosses: number, crafts: number, gold_spent: number) => ({
  player: PL[i].player, nickname: PL[i].nickname, hid, name, cls, level, max_floor, tower_best, ver: "1.10", updated: new Date(Date.now() - (i + 1) * 900000).toISOString(),
  play_total_s, play_today_s, deaths, bosses, crafts, gold_spent,
});
const HEROES = [
  H(0, "h1", "Ragnar", "barbarian", 31, 17, 4, 28400, 3300, 22, 6, 14, 182000),
  H(0, "h2", "Isolde", "sorceress", 12, 7, 0, 12800, 0, 9, 2, 3, 18400),
  H(1, "h3", "Bramwell", "amazon", 24, 13, 1, 18900, 0, 15, 4, 7, 96000),
  H(2, "h4", "Zahra", "sorceress", 9, 5, 0, 9400, 1500, 11, 1, 1, 5200),
];
const rate = (f: number, c: number) => ({ entries: Math.round(40 + 120 / (1 + f * 0.25)), deaths: Math.round((1 + f * 0.9 + (c === 2 ? f * 0.8 : 0)) * (c === 0 ? 0.7 : 1)) });
const dbf: unknown[] = [];
for (let f = 1; f <= 14; f++) ["barbarian", "amazon", "sorceress"].forEach((cls, c) => dbf.push({ floor: f, cls, ...rate(f, c) }));
const SNAP = {
  name: "Ragnar", kills: 4120, gold: 38100, stash_gold: 220000, stat_points: 5, skill_points: 2, hp: 612, mana: 118, def: 840, ar: 1130, dmg: [88, 164], dps: 410,
  res: { fire: 28, cold: 31, light: 12, poison: 5 }, mf: 42, gf: 18, stats: { str: 140, dex: 65, vit: 120, ene: 20 },
  skills: { bash: 12, double_swing: 8, frenzy: 10, battle_cry: 6, iron_skin: 5, sword_mastery: 14 },
  equip: {
    main: { b: "sword", n: "Grim Edge", q: "rare", l: 30, m: [["edmg", 120], ["ias", 20], ["ll", 6]] },
    chest: { b: "armor", q: "magic", l: 28, m: [["life", 40], ["fres", 22]] },
    head: { b: "helm", q: "normal", l: 25 }, ring1: { b: "ring", q: "magic", l: 20, m: [["ml", 4], ["cres", 15]] }, amulet: { b: "amulet", q: "magic", l: 22, m: [["str", 9]] },
  },
  life: { deaths: 22, bossKills: 6, crafts: 14, goldSpent: 182000 },
};
const FB_CTX = {
  ver: "1.17", where: "dungeon", act: 2, level: 3, floor: 8, tower_floor: null, life: "212/540", mana: "40/120", hero: { cls: "sorceress", level: 24 },
  gear: { main: "Wand of Spite (rare, ilvl 22)", chest: "Plain Mail (normal, ilvl 14)" }, skills: ["Fire Bolt L9", "Frost Nova L5"],
  death: { cause: "monster", cause_name: "Cave Brute", boss: false, ago_s: 20 },
  recent: [{ s: 40, type: "kill", mon: "cave_brute" }, { s: 22, type: "hit_taken", dmg: 96 }, { s: 20, type: "death", cause_name: "Cave Brute" }],
  device: { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", w: 393, h: 852, vw: 852, vh: 393, dpr: 3 },
};
const FB_ITEMS = [
  { id: "00000000-0000-4000-8000-0000000000f1", created_at: new Date(Date.now() - 12 * 60000).toISOString(), category: "balance", message: "Cave Brutes hit way too hard on floor 8 for a level 24 sorceress.\nTwo hits and I'm gone.", status: "new", reply: null, nickname: "Tess", ver: "1.17", cls: "sorceress", lvl: 24, floor: 8, context: FB_CTX },
  { id: "00000000-0000-4000-8000-0000000000f2", created_at: new Date(Date.now() - 5 * 3600000).toISOString(), category: "bug", message: "Stash tab flickers when I sell.", status: "triaged", reply: "Looking at it, thanks!", nickname: "Brom", ver: "1.16", cls: "barbarian", lvl: 31, floor: 0, context: { ...FB_CTX, where: "town", floor: 0 } },
  { id: "00000000-0000-4000-8000-0000000000f4", created_at: new Date(Date.now() - 1 * 86400000).toISOString(), category: "balance", message: "Poison javelins feel weak next to lightning.", status: "fixed", reply: null, nickname: "pangolin", source: "chat", fixed_in: "v1.15", resolved_at: new Date(Date.now() - 0.5 * 86400000).toISOString(), ver: null, cls: null, lvl: null, floor: null, context: { backfilled: true } },
  { id: "00000000-0000-4000-8000-0000000000f3", created_at: new Date(Date.now() - 2 * 86400000).toISOString(), category: "idea", message: "Let me rename my hero.", status: "planned", reply: null, nickname: null, ver: "1.16", cls: "amazon", lvl: 12, floor: 3, context: FB_CTX },
];
const DATA: Record<string, any> = {
  admin_feedback: { ok: true, counts: { new: 1, triaged: 1, planned: 1, fixed: 1 }, items: FB_ITEMS },
  admin_feedback_set: { ok: true },
  admin_overview: {
    ok: true, players: 3, heroes: 4, active_7d: 3, sessions: 54, play_s: 69500, play_today_s: 4800, deaths: 57, kills: 18420, versions: ["1.10", "1.9.2"],
    days: Array.from({ length: 14 }, (_, i) => ({ day: day(13 - i), players: 1 + ((i * 7) % 3), play_s: 1200 + ((i * 2791) % 6000), deaths: (i * 5) % 9 })),
  },
  admin_players: { ok: true, players: PL, heroes: HEROES },
  admin_balance: {
    ok: true, versions: ["1.10", "1.9.2"], deaths_by_floor: dbf,
    clear_times: Array.from({ length: 14 }, (_, i) => ({ floor: i + 1, n: 30 - i, median_s: 70 + i * 14, p90_s: 120 + i * 30 })),
    kill_speed_floor: Array.from({ length: 14 }, (_, i) => ({ floor: i + 1, kills: 900 - i * 40, minutes: 40 + i, kpm: Math.round((22 - i * 0.6) * 100) / 100 })),
    kill_speed_level: Array.from({ length: 7 }, (_, i) => ({ band: i * 5, kills: 800 - i * 60, minutes: 30 + i * 3, kpm: Math.round((14 + i * 1.5) * 100) / 100 })),
    early_by_ver: [{ ver: "1.9.2", entries: 310, deaths: 44 }, { ver: "1.10", entries: 520, deaths: 49 }],
    early_by_day: Array.from({ length: 10 }, (_, i) => ({ day: day(9 - i), entries: 40 + i * 3, deaths: 8 - (i % 5) })),
    bosses: [{ boss: "Warden of Cinders", kills: 9, median_ttk_s: 38.5 }, { boss: "Bone Queen", kills: 5, median_ttk_s: 61 }, { boss: "Ashen Hound", kills: 3, median_ttk_s: null }],
  },
  admin_hero: {
    ok: true, nickname: "Tess", hero: { hid: "h1", name: "Ragnar", cls: "barbarian", level: 31, max_floor: 17, tower_best: 4, ver: "1.10", snapshot_at: new Date().toISOString() },
    snapshot: SNAP,
    play_by_day: [4, 3, 2, 1, 0].map((b) => ({ day: day(b), s: 1800 + b * 600 })),
    recent_deaths: [{ ts: Date.now() - 3600000, floor: 14, lvl: 30, cause: "Bone Archer", elem: "phys" }, { ts: Date.now() - 9000000, floor: 13, lvl: 30, cause: "Cinder Imp", elem: "fire" }],
  },
};

/** modes: "nojoin" (no nickname yet), "offline", "slow" (every answer takes 1.2 s), anything else = normal */
export function mockApi(mode: string): AdminApi {
  const DELAY = mode === "slow" ? 1200 : 0;
  return {
    who: () => ({ joined: mode !== "nojoin", nickname: "Tess", admin: mode !== "nonadmin" }),
    refresh: async () => (mode === "offline" ? { state: "offline" as const, detail: "offline" } : { state: "ok" as const, detail: "ok", admin: mode !== "nonadmin" }),
    call: async (fn) => {
      if (fn === "admin_feedback" && mode === "nonadmin") return { ok: false, error: "forbidden" };
      if (DELAY) await new Promise((r) => setTimeout(r, DELAY));
      return { ok: true, data: DATA[fn] };
    },
  };
}

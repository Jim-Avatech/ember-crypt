// v1.12: before/after table of the difficulty curve. Run: npx vite-node scripts/v112-curve-report.ts
import { mlvlOf } from "../src/data/acts";
import { makeItem } from "../src/data/items";
import type { HeroClass } from "../src/data/skills";
import { Game, type GameEvents, type Monster, bossEase, curveDmg, curveHp, eliteDmgMul } from "../src/game";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };
function stats(cls: HeroClass, L: number) {
  const n = L - 1;
  if (cls === "barbarian") return { str: 30 + 3 * n, dex: 20 + n, vit: 25 + n, ene: 10 };
  if (cls === "amazon") return { str: 20 + Math.round(1.5 * n), dex: 25 + 3 * n, vit: 20 + Math.round(0.5 * n), ene: 15 };
  return { str: 10 + n, dex: 25, vit: 10 + 2 * n, ene: 35 + 2 * n };
}
const heroLvl = (f: number) => Math.max(1, Math.round(1.1 * mlvlOf(f) + 1.5));
function life(cls: HeroClass, L: number) {
  const g = new Game(events, null, 3, { cls, name: "" });
  g.player.level = L;
  g.player.base = stats(cls, L);
  g.player.equip = { main: makeItem(cls === "barbarian" ? "axe" : cls === "amazon" ? "javelin" : "battle_staff", L) };
  return g.derived().maxHp;
}
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const rows: string[] = [];
for (const f of [1, 10, 20, 40, 60, 61, 80]) {
  let avg = 0, slam = 0, n = 0, mavg = 0, mn = 0;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    const g = new Game(events, null, seed, { cls: "barbarian", name: "" });
    g.goDungeon(f);
    const b = g.boss as Monster;
    avg += (b.dmgMin + b.dmgMax) / 2;
    slam = Math.max(slam, b.dmgMax * 1.6 + 1);
    n++;
    for (const m of g.monsters) if (m.def.rank === "normal" && !m.elite && !m.minion && m.state !== "dead") { mavg += (m.dmgMin + m.dmgMax) / 2; mn++; }
  }
  avg /= n; mavg /= mn;
  const L = (c: HeroClass) => life(c, heroLvl(f));
  rows.push(
    `F${f}: curveHp ${curveHp(f).toFixed(3)} curveDmg ${curveDmg(f).toFixed(3)} bossEase ${bossEase(f).toFixed(3)} | boss avg hit % life B/A/S ${pct(avg / L("barbarian"))}/${pct(avg / L("amazon"))}/${pct(avg / L("sorceress"))}; worst slam B/A/S ${pct(slam / L("barbarian"))}/${pct(slam / L("amazon"))}/${pct(slam / L("sorceress"))} | strong unique mul ${eliteDmgMul(2, true, f).toFixed(3)} | avg normal-monster hit ${mavg.toFixed(1)} (hero hp B ${L("barbarian")})`,
  );
}
console.log(rows.join("\n"));

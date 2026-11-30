// v1.15-v1.16: poison vs lightning javelin skills. Run: npx vite-node scripts/jav-report.ts
// env: HEROES=10,30,60 LVLS=1,5,10,20 PACKS=1,3,5 PIERCE=0 WALK=1 SKILLS=poison_javelin,... SECS=20
import { javSim, type JavSkill } from "../tests/javSim";
const skills = (process.env.SKILLS ?? "poison_javelin,plague_javelin,lightning_bolt,charged_strike,lightning_strike,lightning_fury").split(",") as JavSkill[];
const heroes = (process.env.HEROES ?? "10,30,60").split(",").map(Number);
const lvls = (process.env.LVLS ?? "1,5,10,20").split(",").map(Number);
const packs = (process.env.PACKS ?? "1,3,5").split(",").map(Number);
const secs = Number(process.env.SECS ?? 20);
console.log("skill, hero, skillLvl, pack: dps (per cast, casts/s)");
for (const h of heroes) for (const l of lvls) {
  for (const s of skills) {
    const row: string[] = [];
    let lv = 0;
    for (const k of packs) {
      const r = javSim(s, h, l, k, secs, 11, process.env.WALK === "1", Number(process.env.PIERCE ?? 0));
      lv = r.skillLevel;
      row.push(`pack${k} ${r.dps.toFixed(0)}dps/${r.perCast.toFixed(0)}cast`);
    }
    if (lv === 0) continue;
    console.log(`${s.padEnd(17)} H${h} want L${l} got L${lv}: ${row.join(" | ")}`);
  }
}


import { it } from "vitest";
import { Game } from "../src/game";
import { incoming, killTime, SWEEP, makeHero, events, buildMonsters, seeded } from "./ec17sim";
import { packLine } from "./furySim";
const SEEDS = [1, 2, 3, 4, 5, 6];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
// incoming/killTime don't know torments: patch Game.prototype.goDungeon to set the torment before the floor spawns
let TOR = 0;
const orig = Game.prototype.goDungeon;
Game.prototype.goDungeon = function (f: number, a?: "entrance" | "exit") { this.player.torment = TOR || undefined; return orig.call(this, f, a); };
it("torment table", () => {
  for (const fl of [20, 60, 100]) {
    for (let t = 0; t <= 8; t++) {
      TOR = t;
      const kt = (["trash5", "champ3", "unique", "boss"] as const).map((s) => avg(SEEDS.map((sd) => killTime(99, SWEEP, s, sd, 400, fl))));
      const inc = (["trash5", "unique", "boss"] as const).map((s) => SEEDS.map((sd) => incoming(99, s, sd, 20, false, fl)));
      const mh = inc.map((r) => avg(r.map((x) => x.maxHitPct)));
      const mx = inc.map((r) => Math.max(...r.map((x) => x.maxHitPct)));
      console.log("TOR floor " + fl + " T" + t + " TTK trash " + kt[0].toFixed(1) + " champ " + kt[1].toFixed(1) + " uniq " + kt[2].toFixed(1) + " boss " + kt[3].toFixed(1) + " | maxhit trash/uniq/boss " + mh.map((x) => x.toFixed(0)).join("/") + " | worst " + mx.map((x) => x.toFixed(0)).join("/"));
    }
  }
}, 700000);
void makeHero; void events; void buildMonsters; void seeded; void packLine;

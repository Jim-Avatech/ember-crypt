// sfx v2: cast every active skill of every class at the training dummies and record (sound, context) pairs.
// Run: npx vite-node sfx-tools/trace.ts  -> sfx-tools/trace.json
import { writeFileSync } from "node:fs";
import { makeItem } from "../src/data/items";
import { SKILLS } from "../src/data/skills";
import { DUMMY_PACK_POS, DUMMY_POS, Game, type GameEvents } from "../src/game";

let g!: Game;
const seen: Record<string, Record<string, number>> = {};
let cur = "";
const events: GameEvents = {
  sound(n) {
    const k = `${n}@${g ? g.sfxCtx : ""}`;
    (seen[cur] ??= {})[k] = (seen[cur][k] ?? 0) + 1;
  },
  toast() {}, changed() {}, died() {}, levelUp() {}, shake() {},
};
const idle = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
const classes = ["barbarian", "amazon", "sorceress", "wizard", "berserker"] as const;
const BOW = new Set(SKILLS.filter((s) => s.tab === "bow").map((s) => s.id));
const JAV = new Set(SKILLS.filter((s) => s.tab === "javelin").map((s) => s.id));
for (const cls of classes) {
  const list = SKILLS.filter((s) => s.cls === cls && s.kind === "active" && s.implemented);
  for (const s of list) {
    cur = `${cls}:${s.id}`;
    g = new Game(events, null, 77, { cls, name: "Trace" } as never);
    const p = g.player;
    p.level = 30;
    p.base = { str: 120, dex: 120, vit: 80, ene: 150 };
    p.skills = { [s.id]: 10 };
    for (const m of s.mods ?? []) (p as unknown as { mods?: Record<string, number> }).mods = { ...((p as unknown as { mods?: Record<string, number> }).mods ?? {}) };
    p.equip = {};
    if (BOW.has(s.id)) { p.equip.main = makeItem("short_bow", 30); p.equip.off = makeItem("arrows", 30); }
    else if (JAV.has(s.id)) p.equip.main = makeItem("javelin", 30);
    else if (cls === "sorceress" || cls === "wizard") p.equip.main = makeItem("battle_staff", 30);
    else p.equip.main = makeItem("great_sword", 30);
    g.goTown(true);
    const d0 = g.derived();
    p.hp = d0.maxHp; p.mana = d0.maxMana; p.resource = 150;
    const single = g.monsters.find((m) => m.dummy && Math.hypot(m.x - DUMMY_POS.x, m.y - DUMMY_POS.y) < 0.2)!;
    void DUMMY_PACK_POS;
    for (let k = 0; k < 3; k++) {
      p.x = single.x - [1.0, 2.5, 4][k]; p.y = single.y; p.fx = 1; p.fy = 0; p.action = null;
      (g as unknown as { sorcCd: Record<string, number> }).sorcCd = {};
      p.mana = d0.maxMana; p.resource = 150;
      const ok = g.castSkill(s.id, g.derived());
      if (!ok) (seen[cur] ??= {})["(cast failed)"] = 1;
      for (let t = 0; t < 240; t++) g.update(1 / 60, idle);
    }
  }
}
writeFileSync("sfx-tools/trace.json", JSON.stringify(seen, null, 1));
console.log(Object.keys(seen).length, "skills traced");
for (const [k, v] of Object.entries(seen)) console.log(k.padEnd(34), Object.keys(v).join("  "));

import { GRID_H, GRID_W, STASH_H, STASH_TAB_UNLOCK_LEVELS, STASH_TABS, STASH_TABS_START, STASH_W } from "./inventory";
/**
 * In-game wiki ("Guide" tab). Every table is generated from the game data, so it stays in sync
 * when classes, affixes, monsters or skills change.
 */
import { AFFIXES, type Cat, CRAFT_STEP, FADE_AFFIXES, FADE_FROM, FADE_TO, MAGIC_TWO, MAX_AFFIXES, RARE_COUNTS, craftCost, modText, qualityOdds } from "./data/affixes";
import {
  CLASS_USE, ITEM_BASES, REQ_STAT_FULL_ILVL, type ItemBase, type Mod, QUALITY_COLOR, baseDamage, baseDefense, beltSlotsOf, makeItem,
} from "./data/items";
import { ACTS, ARTIFACT_COLOR, LEVELS_PER_ACT, XP_RATE, firstFloorOf, mlvlOf } from "./data/acts";
import { ELEM_COLOR, ELEM_NAME, ELITE_MODS, MONSTERS, type MonsterDef, scaleDmg, scaleHp, scaleXp } from "./data/monsters";
import { artifactIcon } from "./sprites/artifacts";
import { CLASS_NAME, type HeroClass, MAX_SKILL_LVL, SKILLS, SKILL_BY_ID, TAB_NAMES } from "./data/skills";
import { itemIconUrl } from "./sprites/items";

export type GuideSec = "classes" | "levels" | "affixes" | "rarity" | "acts" | "monsters" | "skills";
export const GUIDE_SECS: [GuideSec, string][] = [
  ["classes", "Item classes"],
  ["levels", "Stats by level"],
  ["affixes", "Affixes"],
  ["rarity", "Rarity & drops"],
  ["acts", "Acts & artifacts"],
  ["monsters", "Monsters"],
  ["skills", "Skills"],
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const LEVELS = [1, 3, 5, 8, 10, 12, 15, 20, 25, 30];
const pct = (x: number) => `${Math.round(x * 100)}%`;
const reqText = (p: [number, number] | undefined, name: string) => (p ? `${name} ${p[0]} + ${p[1]}×L` : "");
const CAT_LABEL: Record<Cat, string> = {
  weapon: "Weapons", armor: "Armor", helm: "Helms", shield: "Shields", orb: "Orbs", gloves: "Gloves", boots: "Boots", belt: "Belts", ring: "Rings", amulet: "Amulets",
};

function classesHtml(): string {
  const rows = ITEM_BASES.map((b) => {
    const icon = `<img class="gicon" src="${itemIconUrl(b.id)}" alt="" style="width:${b.w * 14}px;height:${b.h * 14}px"/>`;
    const facts: string[] = [`${b.w}×${b.h} grid`];
    if (b.slot === "weapon") {
      facts.push(`${b.hands === 2 ? "Two-handed" : "One-handed"}`, `Speed ${b.speedLabel} (${b.speed!.toFixed(2)} s/swing)`);
      const [lo, hi] = b.spread!;
      facts.push(`Damage spread ${lo}–${hi}× average`, `Damage ×${b.dmgMul} vs base`);
      if (b.thrown) facts.push(`Throws: stack of ${b.thrown.max}, range ${b.thrown.range}`);
      if (b.kind === "bow") facts.push(`Shoots arrows (quiver in the off-hand), range ${b.range ?? 11}`, "Damage grows with Dexterity");
      if (b.slot === "weapon" && b.kind !== "bow" && b.reach) facts.push(`Reach ${b.reach.toFixed(2)} tiles`);
      const mast = b.thrown ? "Throwing Mastery" : ({ sword: "Sword", axe: "Axe", mace: "Mace", staff: "Pole Arm", spear: "Spear" } as Record<string, string>)[b.kind];
      if (mast) facts.push(b.thrown ? `${mast}${b.kind === "axe" ? " (Axe Mastery in melee)" : b.kind === "spear" ? " (Spear Mastery in melee)" : ""}` : `${mast} Mastery`);
    } else if (b.defMul) facts.push(`Defense ×${b.defMul}`);
    if (b.ammo) facts.push(`Quiver of ${b.ammo} arrows, refills in camp`, "Off-hand, with a bow");
    if (b.kind === "belt") facts.push("+1 to +4 potion slots");
    const req = [reqText(b.str, "Str"), reqText(b.dex, "Dex")].filter(Boolean).join(", ");
    if (!b.potion) facts.push(req ? `Needs ${req}` : "No stat requirement");
    if (b.potion) facts.push(`${b.price} gold`);
    return `<div class="gcard"><div class="gic">${icon}</div><div class="gtx"><b>${esc(b.name)}</b><small>${facts.map(esc).join(" · ")}</small><p>${esc(CLASS_USE[b.id] ?? "")}</p></div></div>`;
  }).join("");
  return `<p class="gnote">One base per class. The <b>class</b> sets damage spread, speed, size and requirements; <b>item level</b> sets the numbers; <b>rarity</b> sets the number of random affixes. Strength and Dexterity needs are a + b × L, where L is the item level — or ${REQ_STAT_FULL_ILVL} + half of anything past ${REQ_STAT_FULL_ILVL}. There is no extra markup. Magic and rare items also need character level ¾ × item level.</p><p class="gnote">Storage: your <b>backpack</b> is ${GRID_W}×${GRID_H} (${GRID_W * GRID_H} cells). The <b>stash</b> chest in Ember Camp has ${STASH_W}×${STASH_H} cells on every tab, and all your heroes share it (it's saved with each hero and included in save exports). You start with ${STASH_TABS_START} tabs; more open as your highest hero reaches level ${STASH_TAB_UNLOCK_LEVELS.slice(STASH_TABS_START).join(", ")}, up to ${STASH_TABS} tabs. Walk up to the chest (or tap it) to open it. <b>Sort</b> packs the open tab or your backpack: biggest items first, similar gear together, potions stacked. The "grid" size below is how many cells an item takes.</p><div class="gcards">${rows}</div>`;
}

function levelsHtml(): string {
  const weapons = ITEM_BASES.filter((b) => b.slot === "weapon");
  const armor = ITEM_BASES.filter((b) => !!b.defMul);
  const head = (bs: ItemBase[]) => `<tr><th>ilvl</th>${bs.map((b) => `<th>${esc(b.name)}</th>`).join("")}</tr>`;
  const wrows = LEVELS.map((L) => `<tr><td>${L}</td>${weapons.map((b) => { const [lo, hi] = baseDamage(b, L); return `<td>${lo}–${hi}</td>`; }).join("")}</tr>`).join("");
  const arows = LEVELS.map((L) => `<tr><td>${L}</td>${armor.map((b) => `<td>${baseDefense(b, L)}${b.kind === "belt" ? ` <small>+${beltSlotsOf(makeItem("belt", L))}♥</small>` : ""}</td>`).join("")}</tr>`).join("");
  return `<p class="gnote">Defense absorbs a share of the physical damage of every hit that lands. It never makes enemies miss you. It works on a curve: each extra point helps a little less, the share is higher against weaker (lower-level) enemies, and no amount of defense makes you immune (the most it can absorb is 75%). Fire, cold, lightning and poison are cut by resistances, not defense.</p>
  <p class="gnote">White (normal) item numbers. Enhanced Damage / Defense and +min/+max affixes add to these. Items drop at the monster's level (boss +2).</p>
    <h4>Weapon damage</h4><div class="gtable"><table>${head(weapons)}${wrows}</table></div>
    <h4>Defense</h4><div class="gtable"><table>${head(armor)}${arows}</table></div>`;
}

function affixesHtml(): string {
  const list = AFFIXES.map((a) => {
    const cats = a.cats.map((c) => CAT_LABEL[c]).join(", ") +
      // v1.54: say which weapons an affix is limited to
      (a.trait === "caster" && a.cats.includes("weapon") ? " (weapons: staves and wands only)" : a.trait === "attack" && a.cats.includes("weapon") ? " (not on staves, wands or orbs)" : "") +
      (FADE_AFFIXES.has(a.id) ? " · low tiers fade out on high-level items" : "");
    const tiers = a.tiers
      .map((t) => {
        const vals = t.mods.map(([s, lo, hi]) => modText({ s, v: (lo === hi ? `${lo}` : `${lo}–${hi}`) as unknown as number } as Mod)).join(", ");
        return `<tr><td>${esc(t.name)}</td><td>${t.lvl}</td><td>${esc(vals)}</td></tr>`;
      })
      .join("");
    return `<div class="gaff"><div class="gaffh">${cats}</div><div class="gtable"><table><tr><th>Name</th><th>Min ilvl</th><th>Value</th></tr>${tiers}</table></div></div>`;
  }).join("");
  return `<p class="gnote">One pool of affixes: any of them can roll in any of an item's affix slots (there are no prefix/suffix limits). The same stat never appears twice on one item, so Enhanced Damage and Enhanced Damage + Attack Rating, or +Attack Rating and Enhanced Damage + Attack Rating, never roll together. Higher tiers need a higher item level. <b>Low tiers fade out as the item level climbs:</b> for the flat numbers (Strength, Dexterity, Vitality, Energy, Life, Mana, Defense, Attack Rating and +min/+max damage) a tier is at full chance until the item is ${FADE_FROM} levels above its Min ilvl, then fades in a straight line and is gone ${FADE_TO} levels above it (the best tier an item can roll never fades). For example, +1–2 Strength (Min ilvl 1) can still show up on an item level 20 piece, but not on an item level 30 one, and an item level 112 piece rolls only +10–15. +skills, leech and the percent affixes do not fade. <b>Caster gear:</b> staves, wands and orbs never roll Strength or Dexterity; they roll Faster Cast Rate, +Mana (Arcane) and % Spell Damage instead. +skill affixes boost a skill you have learned. The names only make up a magic item's name.</p>
    <h4>Affixes</h4>${list}`;
}

function rarityHtml(): string {
  const counts = [...new Set(RARE_COUNTS)];
  const odds = (mlvl: number, mf: number, boss = false) => {
    const o = qualityOdds(mlvl, mf, boss);
    return `<td>${pct(1 - o.rare - o.magic)}</td><td style="color:${QUALITY_COLOR.magic}">${pct(o.magic)}</td><td style="color:${QUALITY_COLOR.rare}">${pct(o.rare)}</td>`;
  };
  const rows = [1, 3, 5, 10, 20].flatMap((m) => [0, 100].map((mf) => `<tr><td>${m}</td><td>${mf}%</td>${odds(m, mf)}</tr>`)).join("");
  return `
    <div class="grar"><b style="color:${QUALITY_COLOR.normal}">Normal (white)</b><span>No affixes. Plain class name.</span></div>
    <div class="grar"><b style="color:${QUALITY_COLOR.magic}">Magic (blue)</b><span>1–2 affixes (${pct(1 - MAGIC_TWO)} one, ${pct(MAGIC_TWO)} two), any from the pool. Named after its affixes, like “Jagged Axe of the Fox”.</span></div>
    <div class="grar"><b style="color:${QUALITY_COLOR.rare}">Rare (yellow)</b><span>${counts[0]}–${counts[counts.length - 1]} affixes, any from the pool. A random two-word name with the class name under it.</span></div>
    <p class="gnote">No item ever has the same stat twice, and ${MAX_AFFIXES} affixes is the most an item can hold. <b>Brann the Runesmith</b> in camp adds one random affix for gold: normal → magic (1) → magic (2) → rare (3) → rare (4). Cost for an item level 10 / 30 item: ${CRAFT_STEP.map((_, n) => `${n}→${n + 1}: ${craftCost(10, n).toLocaleString()} / ${craftCost(30, n).toLocaleString()}`).join(", ")} gold.</p>
    <p class="gnote"><b>Brann's full workshop</b> (v1.73): pick any worn or carried item at Brann to <b>Add Affix</b> (plain affixes up to 4), <b>Temper</b> (add a line from Offensive, Defensive or Utility; 2 per item, outside the 4-affix cap), <b>Enchant</b> (reroll any line you pick into any affix that fits the item across all categories, with keep-or-revert; 3 per item; the first enchant locks that row), or <b>Masterwork</b> (+4% to every number per rank, 5 ranks; ranks 3–5 can fail). Use <b>See possible rolls</b> to inspect every affix and value range that can roll on that item before you spend. Materials (Cinder Shards, Soulglass, Pyre Cores) drop as motes that fly to you and go straight into Brann's shared stores, safe on death.</p>
    <p class="gnote">Rings and amulets are never white. Hilde sells white gear and a few magic items. Nothing ever needs identifying.</p>
    <h4>Drop quality by monster level</h4>
    <div class="gtable"><table><tr><th>Monster lvl</th><th>Magic find</th><th>White</th><th>Magic</th><th>Rare</th></tr>${rows}
    <tr><td>Boss</td><td>0%</td>${odds(5, 0, true)}</tr></table></div>
    <p class="gnote">Magic find raises magic odds fully and rare odds with diminishing returns (like Diablo II).</p>`;
}

const BEHAVIOR: Record<string, string> = { melee: "Melee", ranged: "Ranged", charger: "Charger", exploder: "Exploder" };

function actsHtml(): string {
  const rows = ACTS.map((a) => {
    const f0 = firstFloorOf(a.n);
    const icon = a.artifact ? artifactIcon(a.artifact.id).toDataURL() : "";
    return `<tr><td><b>Act ${a.roman}</b><br/>${esc(a.area)}<br/><small>${esc(a.tagline)}</small></td>
      <td>${mlvlOf(f0)}–${mlvlOf(f0 + LEVELS_PER_ACT - 1)}</td>
      <td>${a.monsters.map((k) => esc(MONSTERS[k].name)).join(", ")}</td>
      <td>${a.bossNames.map(esc).join(", ")}<br/><b>${esc(MONSTERS[a.finalBoss].name)}</b> (level ${LEVELS_PER_ACT})</td>
      <td>${a.artifact ? `<img class="gicon" src="${icon}" alt="" style="width:28px;height:28px;image-rendering:pixelated"/> <span style="color:${ARTIFACT_COLOR}">${esc(a.artifact.name)}</span>` : "—"}</td></tr>`;
  }).join("");
  return `<p class="gnote">Five acts of ${LEVELS_PER_ACT} levels, all reached from Ember Camp. Every level ends with a boss guarding the stairs down, and has a pale ↩ staircase by its entrance that leads back up, to the spot you came down by; each level's boss is tougher than the last (monster level climbs, plus +4% life and +2% damage per level). Level ${LEVELS_PER_ACT} holds the act's final boss, with special attacks. In Acts I–IV it drops the act's artifact ✧ (kept in the Artifacts tab, not your bag) and opens the stairs to the next act, which then shows on the waypoint. Waypoints sit on level 1 and every 5th level of each act, and every 5 floors of the Endless Tower. Deeper acts give a little more XP per kill (Act II ×1.1, III ×1.2, IV ×1.3, V ×1.25 since it has more monsters) and +20% magic find per act (+1% per level within an act). Like Diablo II, monsters more than 3 levels below you give less XP (−15% per level, down to 5%). Act V is a step up: on top of its higher monster level, monsters have +15–35% life and +10–25% damage (bosses too). Expect about 2–5 minutes per level, an hour or more per act, and roughly 13–15 hero levels per act.</p>
    <div class="gtable"><table><tr><th>Act</th><th>Monster lvl</th><th>Monsters</th><th>Bosses</th><th>Artifact</th></tr>${rows}</table></div>`;
}

function monstersHtml(): string {
  const row = (m: MonsterDef, lv: number, rw: number) => {
    const el = m.elem === "phys" ? "—" : `<span style="color:${ELEM_COLOR[m.elem]}">${ELEM_NAME[m.elem]}</span>`;
    const tag = m.rank === "final" ? " <small>(final boss)</small>" : m.rank === "boss" ? " <small>(level boss)</small>" : "";
    return `<tr><td>${esc(m.name)}${tag}<br/><small>${esc(m.blurb)}</small></td><td>${BEHAVIOR[m.behavior]}</td><td>${el}</td><td>${lv}</td><td>${scaleHp(m.hp, lv)}</td><td>${scaleDmg(m.dmgMin, lv)}–${scaleDmg(m.dmgMax, lv)}</td><td>${Math.max(1, Math.round(scaleXp(m.xp, lv) * rw * XP_RATE))}</td><td>${m.speed}</td></tr>`;
  };
  return `<p class="gnote">Speed is tiles per second; you walk at 4.6. Stats shown at each monster's level on level 1 of its act (bosses get extra levels). Elemental damage is cut by your matching resist (max 75%); cold slows you for a moment and poison hurts over time. Rangers keep their distance; chargers rush you from a few tiles away; exploders burst when they reach you — kill them first or step back.</p>
    <p class="gnote"><b style="color:#7fa2ff">Champions</b> (blue ring) come in small packs with 2.5× life, +30% damage, one modifier and 3× XP. <b style="color:#ffc65a">Uniques</b> (gold ring, named) lead a pack from Act I level 3 on (two per level from level 10): 4× life, +50% damage, 1–3 modifiers (more in later acts), 5× XP and two magic-or-better drops. Modifiers: ${Object.values(ELITE_MODS).join(", ")}. Fire Enchanted monsters burst into flame when they die. Potions heal over 1.5 s and a second one of the same kind can't be drunk for 1.5 s.</p>
    ${ACTS.map((a) => {
      const lv = mlvlOf(firstFloorOf(a.n));
      const list = [...a.monsters.map((k) => row(MONSTERS[k], lv, a.reward)), row(MONSTERS[a.levelBoss], lv + 1, a.reward), row(MONSTERS[a.finalBoss], mlvlOf(firstFloorOf(a.n) + LEVELS_PER_ACT - 1) + 2, a.reward)].join("");
      return `<h4>Act ${a.roman} · ${esc(a.area)}</h4><div class="gtable"><table><tr><th>Monster</th><th>Type</th><th>Element</th><th>Lvl</th><th>Life</th><th>Damage</th><th>XP</th><th>Speed</th></tr>${list}</table></div>`;
    }).join("")}`;
}

function skillsHtml(): string {
  const tabs = [...new Set(SKILLS.map((s) => s.tab))];
  return `<p class="gnote">Each level gives 1 skill point. As in Diablo II, a skill's hard points are capped at 1 + (your level − the skill's level), up to ${MAX_SKILL_LVL}; +skills on gear go on top. Every Barbarian, Amazon and Sorceress skill is playable. The Wizard is a new class: Basic bolts, Combat spenders, Utility (Familiar, Energy Ward, Ice Wall) and Ultimates (Rain of Fire, Thunderstorm, Hail) are all playable. Each skill has three modifiers (fire, lightning and cold) — you pick one and level it with skill points. Utility costs no Arcane and lasts 30 s plus 1.5 s per rank; the three Ultimates share one 6.5 s cooldown. Wizard skills use an Arcane bar, not mana; gear +Mana feeds it (more max Arcane and a little passive Arcane regen; no base regen). The Berserker (v1.39) is a new melee class beside the Barbarian: Bash, Frenzy and Cleave build Fury when they hit, Hammer of the Ancients, Whirlwind and Leap Attack spend 40, Utility (War Shout, Iron Skin, Ground Stomp) is free, and Ultimates (Earthquake, Unbridled Wrath, Chain Blades) have a 5 s cooldown; his trees open like the Wizard's. The Wildlance (v1.58) is a new spear class beside the Amazon: Spear Jab, Sweeping Arc and Skewer Throw build Surge (the teal ring around her) when they hit; Spearfall, Resonant Nova and Splitting Lance spend 40, or ALL of it with a spend-all modifier (Skybreak, Mega Slam, Overcharge; 40 = ×1, 80 = ×2, 150 = ×3.75 damage, Surge past 150 counts half); Utility (Elemental Ward, Wild Tempo, Mark the Prey) is free; the Ultimates (Tempest of Spears, Skypiercer, Primal Convergence) share one 6.5 s cooldown. Tap the gem in the mana button's spot to switch her element: Fire burns, Lightning shocks (+8% damage taken) and arcs, Frost chills (her big hits freeze), Poison stacks. Lightning opens at 6, Frost at 12, Poison at 18. She has no mana. Put up to three on the skill buttons: open Skills, pick one, tap 1–3; the Basic tab puts Attack / Stab, Throw or Shoot on a button too, and picks what the main ⚔ button does. Passives work on their own. Barbarian synergies: each hard point in Howl, Taunt, Battle Cry or Battle Orders adds 6% War Cry damage; Shout and Battle Orders lengthen each other (+5 s per point). Amazon: fire, cold, lightning and poison damage scales with your weapon's damage; her skills have no synergies yet. Sorceress: spell damage comes from her character level and the skill's level (never her weapon), plus her Fire, Cold or Lightning Mastery; no synergies. Meteor, Blizzard, Fire Wall, Frozen Orb and Hydra have short cooldowns.</p>${tabs
    .map((t) => {
      const rows = SKILLS.filter((s) => s.tab === t)
        .sort((a, b) => a.reqLvl - b.reqLvl || a.row - b.row)
        .map((s) => `<tr><td>${s.glyph} ${esc(s.name)}${s.implemented ? "" : " <small>(soon)</small>"}</td><td>${s.reqLvl}</td><td>${s.prereq.map((q) => esc(SKILL_BY_ID[q].name)).join(", ") || "—"}</td><td>${esc(s.blurb)}</td></tr>`)
        .join("");
      const owner = t === "basic" ? "Everyone" : CLASS_NAME[SKILLS.find((s) => s.tab === t)!.cls as HeroClass];
      return `<h4>${esc(owner)} · ${esc(TAB_NAMES[t])}</h4><div class="gtable"><table><tr><th>Skill</th><th>Lvl</th><th>Needs</th><th>What it does</th></tr>${rows}</table></div>`;
    })
    .join("")}`;
}

export function guideHtml(sec: GuideSec): string {
  const nav = GUIDE_SECS.map(([id, n]) => `<button class="gsec ${id === sec ? "on" : ""}" data-act="gsec" data-sec="${id}">${n}</button>`).join("");
  const body = sec === "classes" ? classesHtml() : sec === "levels" ? levelsHtml() : sec === "affixes" ? affixesHtml() : sec === "rarity" ? rarityHtml() : sec === "monsters" ? monstersHtml() : sec === "acts" ? actsHtml() : skillsHtml();
  return `<div class="gnav">${nav}</div><div class="gbody" data-sec="${sec}">${body}</div>`;
}

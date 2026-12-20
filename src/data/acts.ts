import { PIT_STAGES } from "./difficulty";
/** The five acts (v1.8 adds Act V): a linear run of levels each, a theme, monsters, bosses and the artifact the final boss drops. */
import type { MonsterKind } from "./monsters";

/** v0.8 pacing: about 20 short levels (2-5 min each) per act, so an act takes an hour or more. */
export const LEVELS_PER_ACT = 20;
export const ACT_COUNT = 5;
export const MAX_FLOOR = LEVELS_PER_ACT * ACT_COUNT;

export interface Theme {
  /** 4 floor base colors */
  floor: [string, string, string, string];
  /** extra floor detail */
  feature: "slabs" | "sand" | "moss" | "lava" | "ice";
  wallTop: string;
  wallLeft: string;
  wallRight: string;
  /** torch flame, core and glow rgb */
  flame: string;
  core: string;
  glow: string;
  /** background outside the map */
  void: string;
  /** decal remap: bones/skull/blood/crack → theme decals */
  decals: Record<"bones" | "skull" | "blood" | "crack", string>;
  /** minimap floor color */
  mini: string;
}

export interface ArtifactDef {
  id: string;
  name: string;
  lore: string;
  act: number;
}

export interface ActDef {
  n: number;
  roman: string;
  area: string;
  tagline: string;
  theme: Theme;
  monsters: MonsterKind[];
  levelBoss: MonsterKind;
  /** level boss names; levels past the list reuse them with an epithet (see bossName) */
  bossNames: string[];
  finalBoss: MonsterKind;
  /** the artifact the final boss drops (Acts I-IV; v1.8: Act V has none, its boss guards the way to the four's altar) */
  artifact?: ArtifactDef;
  /** what the final boss's "summon" special calls up (default: imps; Act III flayers) */
  summon?: MonsterKind;
  /** monster level on level 1 of the act, and per level after */
  mlvl0: number;
  mlvlStep: number;
  /** XP and gold multiplier (keeps leveling steady as the XP curve steepens) */
  reward: number;
}

export const ACTS: ActDef[] = [
  {
    n: 1, roman: "I", area: "Ember Crypt", tagline: "Bones and embers beneath the camp",
    theme: {
      floor: ["#3d362e", "#3a332b", "#3f372e", "#383128"], feature: "slabs", wallTop: "#544a3e", wallLeft: "#2c2620", wallRight: "#40362c",
      flame: "#ff8a1a", core: "#ffe08a", glow: "255,150,60", void: "#070605", decals: { bones: "bones", skull: "skull", blood: "blood", crack: "crack" }, mini: "#6a5a48",
    },
    monsters: ["zombie", "fallen", "skeleton"], levelBoss: "boss", bossNames: ["Gravelord Morth", "Bonegnaw", "Cinderjaw", "Rotfang the Hollow", "Ashwight", "Old Marrow", "The Pale Warden"], finalBoss: "lich",
    artifact: { id: "ember_heart", name: "The Ember Heart", lore: "Still warm. The Lich kept it in a cage of ribs, and it beats when you hold it.", act: 1 },
    mlvl0: 1, mlvlStep: 0.6, reward: 1,
  },
  {
    n: 2, roman: "II", area: "Sunken Tombs", tagline: "Sand-choked halls of a buried dynasty",
    theme: {
      floor: ["#8a7048", "#846a44", "#8e744c", "#806640"], feature: "sand", wallTop: "#b09060", wallLeft: "#5e4a30", wallRight: "#7e6440",
      flame: "#ffb43a", core: "#fff0b0", glow: "255,190,90", void: "#0c0905", decals: { bones: "bones", skull: "urn", blood: "sand", crack: "crack" }, mini: "#a08860",
    },
    monsters: ["mummy", "raider", "priest"], levelBoss: "boss2", bossNames: ["Anhur the Embalmer", "Sandmaw", "Scarab Lord Teth", "Vizier Kaem", "Dune Stalker Rakh", "The Gilded Husk", "High Priest Sobek"], finalBoss: "sekhet",
    artifact: { id: "sun_scarab", name: "The Sun Scarab", lore: "Queen Sekhet's seal. Its gold never cools, even in the dark.", act: 2 },
    mlvl0: 13, mlvlStep: 0.6, reward: 1.1,
  },
  {
    n: 3, roman: "III", area: "Drowned Jungle", tagline: "Flooded ruins swallowed by the swamp",
    theme: {
      floor: ["#34402c", "#303c28", "#384430", "#2c3826"], feature: "moss", wallTop: "#56634a", wallLeft: "#26301e", wallRight: "#3a4630",
      flame: "#9aff6a", core: "#e8ffc0", glow: "140,230,120", void: "#040806", decals: { bones: "vine", skull: "skull", blood: "puddle", crack: "vine" }, mini: "#5a7a4a",
    },
    monsters: ["lurker", "flayer", "spitter", "bloater"], levelBoss: "boss3", bossNames: ["Gutrot", "The Drowned Thing", "Bramblehide", "Old Croak", "Mossjaw", "The Leech King", "Fenwitch Ulla"], finalBoss: "mire",
    artifact: { id: "mire_pearl", name: "The Mire Pearl", lore: "Black as bog water, cold as the deep. Something inside it swims.", act: 3 },
    mlvl0: 25, mlvlStep: 0.6, reward: 1.2,
  },
  {
    n: 4, roman: "IV", area: "Burning Hells", tagline: "Where the embers come from",
    theme: {
      floor: ["#3a1e18", "#361a14", "#3e221a", "#321812"], feature: "lava", wallTop: "#5a2a20", wallLeft: "#26100c", wallRight: "#401a14",
      flame: "#ff4a1a", core: "#ffc060", glow: "255,90,40", void: "#0a0302", decals: { bones: "bones", skull: "skull", blood: "lava", crack: "lava" }, mini: "#7a3a2a",
    },
    monsters: ["imp", "knight", "conjurer", "soul"], levelBoss: "boss4", bossNames: ["Grezzik the Flayed", "Ashmaw", "Infernus", "The Brimstone Duke", "Cinderfang", "Lady Scorch", "The Ember Tyrant"], finalBoss: "malakar",
    artifact: { id: "cinder_crown", name: "The Cinder Crown", lore: "Malakar's crown of black iron. The flames on it have burned since before the camp was built.", act: 4 },
    mlvl0: 37, mlvlStep: 0.65, reward: 1.3,
  },
  {
    n: 5, roman: "V", area: "Rimefrost Citadel", tagline: "A fortress of black ice beneath the hells",
    theme: {
      floor: ["#2a3440", "#27303b", "#2d3744", "#252e38"], feature: "ice", wallTop: "#5a6e84", wallLeft: "#1c2430", wallRight: "#34445a",
      flame: "#7ad8ff", core: "#e8f8ff", glow: "120,200,255", void: "#020408", decals: { bones: "bones", skull: "skull", blood: "crack", crack: "crack" }, mini: "#5a7088",
    },
    monsters: ["husk", "revenant", "rimecaller", "wraith"], levelBoss: "boss5", bossNames: ["Hrimgar the Pale", "Frostmaw", "The Glacier Knight", "Shiverbone", "Vaskr Icehand", "The Hollow Thane", "Rime Warden Ysolde"], finalBoss: "frostking", summon: "husk",
    mlvl0: 51, mlvlStep: 0.7, reward: 1.25,
  },
];

/** the four artifacts (Acts I-IV) */
export const ARTIFACTS: ArtifactDef[] = ACTS.flatMap((a) => (a.artifact ? [a.artifact] : []));
export const ARTIFACT_BY_ID: Record<string, ArtifactDef> = Object.fromEntries(ARTIFACTS.map((a) => [a.id, a]));
export const ARTIFACT_COLOR = "#ff9a2a";

/**
 * v1.8.1: past Act V. Floor 101 is the Sanctum of the Four (the altar for the four artifacts and the big boss), and
 * tower floor n of the Endless Tower is floor SANCTUM_FLOOR + n, without end. Both count as Act V for act-indexed
 * rules (leech drain, elite odds, magic find), but have their own look, monsters, labels and monster levels.
 */
export const SANCTUM_FLOOR = MAX_FLOOR + 1;
export const isSanctum = (floor: number) => floor === SANCTUM_FLOOR;
export const isTower = (floor: number) => floor > SANCTUM_FLOOR;
/**
 * v1.74: the Endless Tower became the Pit. Each pit level is one run of PIT_STAGES floors in a row:
 * pit level n, stage s is global floor SANCTUM_FLOOR + (n-1)*PIT_STAGES + s.
 * towerLevel() is the pit level (1, 2, 3 ...) of a global floor; 0 outside the Pit.
 */
export const towerLevel = (floor: number) => (isTower(floor) ? Math.floor((floor - SANCTUM_FLOOR - 1) / PIT_STAGES) + 1 : 0);
/** stage (1..PIT_STAGES) within the pit level; PIT_STAGES is the final stage with the run's boss */
export const pitStage = (floor: number) => (isTower(floor) ? ((floor - SANCTUM_FLOOR - 1) % PIT_STAGES) + 1 : 0);
export const isPitFinalStage = (floor: number) => isTower(floor) && pitStage(floor) === PIT_STAGES;
/** global floor of pit level n, stage s (default: its first stage) */
export const towerFloor = (n: number, s = 1) => SANCTUM_FLOOR + (Math.max(1, Math.floor(n)) - 1) * PIT_STAGES + Math.max(1, Math.min(PIT_STAGES, Math.floor(s)));
/** tower monster level: one past the Sanctum on tower floor 1, +1 every floor after */
export const TOWER_MLVL0 = 67;

export const SANCTUM_ACT: ActDef = {
  n: 5, roman: "V", area: "Sanctum of the Four", tagline: "An altar with four empty sockets",
  theme: {
    floor: ["#2e2620", "#2a221c", "#322a22", "#26201a"], feature: "slabs", wallTop: "#6a5a40", wallLeft: "#241c14", wallRight: "#3e3224",
    flame: "#ffd27a", core: "#fff6d8", glow: "255,210,120", void: "#050302", decals: { bones: "bones", skull: "skull", blood: "crack", crack: "crack" }, mini: "#8a7450",
  },
  monsters: [], levelBoss: "boss5", bossNames: ["Kharos"], finalBoss: "kharos", summon: "soul",
  mlvl0: 66, mlvlStep: 0, reward: 1.25,
};
/** the tower's look; its monsters cycle through the five acts' (tower floor 1 Act I's, floor 2 Act II's ...) */
const TOWER_THEME: Theme = {
  floor: ["#2a2236", "#261f31", "#2e263a", "#231c2d"], feature: "ice", wallTop: "#5c4a7a", wallLeft: "#1c1528", wallRight: "#3a2c52",
  flame: "#c890ff", core: "#f4e6ff", glow: "190,130,255", void: "#05030a", decals: { bones: "bones", skull: "skull", blood: "crack", crack: "crack" }, mini: "#6a5a8a",
};
export const TOWER_ACTS: ActDef[] = ACTS.map((a) => ({
  ...a, n: 5, area: "The Pit", tagline: "Three floors down, and a boss at the bottom", theme: TOWER_THEME, artifact: undefined,
  mlvl0: TOWER_MLVL0, mlvlStep: 1, reward: 1.25,
}));

/** Act number (1..5) of a global floor (1..100, the Sanctum and tower count as 5); 0 in town. */
export const actOf = (floor: number) => (floor <= 0 ? 0 : Math.min(ACT_COUNT, Math.ceil(floor / LEVELS_PER_ACT)));
/** Level within the act (1..20). The Sanctum is a final level (20); the tower cycles 1..19 (never a final level). */
export const levelInAct = (floor: number) =>
  isSanctum(floor) ? LEVELS_PER_ACT : isTower(floor) ? ((towerLevel(floor) - 1) % (LEVELS_PER_ACT - 1)) + 1 : ((Math.max(1, floor) - 1) % LEVELS_PER_ACT) + 1;
export const actDef = (floor: number): ActDef =>
  isSanctum(floor) ? SANCTUM_ACT : isTower(floor) ? TOWER_ACTS[(towerLevel(floor) - 1) % TOWER_ACTS.length] : ACTS[Math.max(1, actOf(floor)) - 1];
export const isFinalLevel = (floor: number) => !isTower(floor) && levelInAct(floor) === LEVELS_PER_ACT;
export const firstFloorOf = (act: number) => (act - 1) * LEVELS_PER_ACT + 1;
/** Monster level for normal monsters on a floor. */
export const mlvlOf = (floor: number) => {
  if (isTower(floor)) return TOWER_MLVL0 + towerLevel(floor) - 1;
  const a = actDef(floor);
  return Math.round(a.mlvl0 + (levelInAct(floor) - 1) * a.mlvlStep);
};
/** "Sunken Tombs — Level 2" */
export const floorName = (floor: number) =>
  floor <= 0 ? "Ember Camp" : isSanctum(floor) ? "the Sanctum of the Four" : isTower(floor) ? `the Pit — Level ${towerLevel(floor)} (${pitStage(floor)}/${PIT_STAGES})` : `${actDef(floor).area} — Level ${levelInAct(floor)}`;
/**
 * v1.5: the act and level above the minimap. v1.5.1: the level within the act, 1-20 ("Act 4 · Level 7"), like every
 * level number the player sees; floors stay 1-80 inside the game.
 */
export const whereLabel = (floor: number) =>
  floor <= 0 ? "Ember Camp" : isSanctum(floor) ? "Sanctum of the Four" : isTower(floor) ? `Pit ${towerLevel(floor)} · ${pitStage(floor)}/${PIT_STAGES}` : `Act ${actOf(floor)} · Level ${levelInAct(floor)}`;
export const shortFloorName = (floor: number) =>
  floor <= 0 ? "Camp" : isSanctum(floor) ? "Sanctum" : isTower(floor) ? `Pit ${towerLevel(floor)}` : `Act ${actDef(floor).roman} · ${levelInAct(floor)}/${LEVELS_PER_ACT}`;

/**
 * XP multiplier when the hero is above the monster (like Diablo II): full XP up to 3 levels
 * above, then 15% less per extra level, down to 5%. Keeps leveling steady as the acts get harder.
 */
export const xpPenalty = (plevel: number, mlvl: number) => {
  const diff = plevel - mlvl;
  return diff <= 3 ? 1 : Math.max(0.05, 1 - 0.2 * (diff - 3));
};

/** Global XP per kill (v0.8 pacing: about 10-15 hero levels per act, not 20 an hour). */
export const XP_RATE = 0.24;

const EPITHETS = ["Risen", "Elder", "Undying"];
/** Name of the level boss on level `l` (1..19) of an act. */
export const bossName = (a: ActDef, l: number) => {
  const n = a.bossNames.length;
  const i = l - 1;
  return i < n ? a.bossNames[i] : `${EPITHETS[Math.floor(i / n) - 1] ?? "Last"} ${a.bossNames[i % n].replace(/^The /, "")}`;
};

/** Waypoints sit on level 1, every 5th level and the final level of each act (none in the Sanctum or the tower). */
/** v1.74: the Pit has no waypoints (it is entered from its own gate in camp, one level at a time). The Sanctum has none (it has its own camp row). */
export const hasWaypoint = (floor: number) => {
  if (isTower(floor)) return false;
  if (floor > MAX_FLOOR) return false;
  const l = levelInAct(floor);
  return l === 1 || l % 5 === 0;
};

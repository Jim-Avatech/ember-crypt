import { GAME_VERSION, PATCH_NOTES } from "./data/patchNotes";
import { MAX_AFFIXES, affixCount, modText, type CubeCat } from "./data/affixes";
import * as CUBE from "./data/cube";
import type { Mod } from "./data/items";
import { RES_LABEL, RES_ORDER, modLine } from "./tints";
import {
  BASE_BY_ID, EQUIP_LABEL, type EquipSlot, type Item, QUALITY_LABEL, SLOT_LABEL, baseDamage, baseDefense, beltSlotsOf, ilvlOf,
  isBow, isThrowing, offBlocked, itemDamage, itemDefense, itemName, itemPrice, itemReqs, qualityOf, sellPrice,
} from "./data/items";
import type { SaveData } from "./game";
import { CLASS_NAME, CLASS_SKILL_GATES, CLASS_TABS, MAX_SKILL_LVL, SKILLS, SKILL_BY_ID, isSeasonClass, skillUnlockLevel, modUnlockLevel, treeUnlockLevel, SKILL_SLOTS, type Tab, TAB_NAMES, isBasic, CLASS_STANCES, openStances, skillBtnName } from "./data/skills";
import { NO_DUAL_MSG, AMAZON_SPEED, BUYBACK_MAX, CLASS_DEF, fmtDps, RESPEC_FREE, respecCost, resourceRegenPerSec, SPELL_LEECH_PCT, type Game, type Stats, VENDOR_H, VENDOR_W, xpForLevel } from "./game";
import { Input } from "./input";
import { GRID_H, GRID_W, POT_STACK, STASH_H, STASH_TABS, STASH_W, overlapping, potQty, sizeOf, stashTabUnlockLevel } from "./inventory";
import type { Settings } from "./save";
import { type GuideSec, guideHtml } from "./guide";
import { itemIconUrl } from "./sprites/items";
import { artifactIcon } from "./sprites/artifacts";
import { ACTS, ARTIFACTS, LEVELS_PER_ACT, SANCTUM_FLOOR, actDef, actOf, firstFloorOf, hasWaypoint, isFinalLevel, isSanctum, isTower, levelInAct, towerLevel, whereLabel, pitStage } from "./data/acts";
import * as DIFF from "./data/difficulty";
import * as GEMS from "./data/gems";
import { MONSTERS } from "./data/monsters";
import { SPELL_ELEM, SORC_IDS, casterSpellDmg } from "./data/sorc";
import { SPELL_K, type SorcHost, masteryPct, spellDamageText } from "./spells";
import { gAcc, gDanger, gFrame, gPatchBar, gStepper, gToggle } from "./gameui";
import { ELEM_ICON, ELEM_WORD, RAGE_ICON, modsInUnlockOrder, modNext, modNow, skillNext, skillNow } from "./data/wizardPanel";

const artUrl = new Map<string, string>();
/** data: URL of an artifact icon (cached). */
const artifactUrl = (id: string, sil = false) => {
  const k = `${id}|${sil}`;
  let u = artUrl.get(k);
  if (!u) {
    u = artifactIcon(id, sil).toDataURL();
    artUrl.set(k, u);
  }
  return u;
};
/** "Ember Crypt · Level 3" */
const floorLabel = (f: number) =>
  f <= 0 ? "Ember Camp" : isSanctum(f) ? "Sanctum of the Four" : isTower(f) ? `Pit ${towerLevel(f)} · ${pitStage(f)}/${DIFF.PIT_STAGES}` : `${actDef(f).area} · Level ${levelInAct(f)}/${LEVELS_PER_ACT}`;
/** v1.8.1: m:ss */
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export type PanelTab = "char" | "inv" | "skills" | "arts" | "guide" | "settings" | "shop" | "wp" | "stash" | "craft" | "pit" | "diff";

const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type SuTab = "game" | "sound" | "saves" | "season" | "stats" | "about" | "danger";
const SU_TABS: [SuTab, string, string][] = [
  ["game", "⚔", "Game"],
  ["sound", "🔊", "Sound & Screen"],
  ["saves", "📁", "Saves"],
  ["season", "👥", "Heroes & Season"],
  ["stats", "📊", "Play Stats"],
  ["about", "📜", "About"],
  ["danger", "☠", "Danger Zone"],
];
/** How to play (Season 2: Wizard, Berserker, Wildlance), split into short topics */
const HOW_TO: [string, string, string[]][] = [
  ["move", "Moving & fighting", [
    "Left side: put your thumb down anywhere and drag to move. Lift to stop.",
    "Right side: tap or hold ⚔ to attack. The three small buttons use skills you learn: in Skills, pick a skill and tap 1–3 to put it on a button. ⌂ Town (top right) takes you back to camp.",
    "Kill monsters for experience. Each level gives 1 skill point and 5 stat points.",
  ]],
  ["class", "Your class & skills", [
    "Wizard: no mana. Basic spells build Arcane on each hit; Combat spells spend 50 Arcane. Berserker: Basic attacks build Fury on each hit; Combat skills spend 40 Fury. Wildlance: spear hits and throws build Surge; Combat skills spend 40 Surge. Tap the gem on the Surge bar to imbue your skills with fire, lightning or frost (poison joins at level 18).",
    "Skills come in four tiers: Basic from level 1, Combat from level 6, Utility from level 12 and Ultimate from level 18. Each skill has three modifiers that open 6, 12 and 18 levels after it. Pick the modifier you like in the skill's page and put points in it.",
    "+Basic, +Combat, +Utility and +Ultimate Skills on gear raise your skills of that tier.",
  ]],
  ["loot", "Loot & gear", [
    "Tap an item's name on the ground to pick it up. In the Bag, drag items around the grid or onto a slot to equip. Brann the Runesmith (northwest of the campfire) adds a random affix to an item you tap, for gold, up to 4 affixes. A Berserker can put a one-handed weapon in the off-hand to dual wield; a Wizard can't: the Wizard's off-hand takes a shield or an orb. A two-handed weapon takes both hands.",
  ]],
  ["crypt", "The crypt & waypoints", [
    "Kill the boss to open the stairs to the next level; the pale ↩ stairs by the entrance take you back up, to the spot you came down by. Each act has 20 levels; the 20th holds the act's final boss, who drops an artifact ✧ and opens the way to the next act. In camp, sell loot to Hilde and buy potions. The waypoint ✦ in camp takes you to any waypoint level you’ve reached: level 1 and every 5th level of each act, and every 5 floors of the Endless Tower (once it is open). Only those levels have a waypoint stone, so that’s where your progress is kept. Your best tower floor is saved with your hero, so you can return to a tower waypoint after a later visit.",
  ]],
  ["res", "Resists & town", [
    "Some monsters hit with fire, cold, lightning or poison. Resist gear cuts that damage (up to 75%). Cold slows you, poison hurts over time.",
    "Tap ⌂ Town (top right) any time in the crypt to return to camp. Stand still for a moment; monsters can’t interrupt it, walking cancels it. A blue portal ◎ in camp takes you back to the exact spot. Items never need identifying.",
  ]],
];


/** Paper-doll layout in doll units: [x, y] of each slot's top-left; sizes come from EQUIP_SIZE. */
const DOLL: Record<EquipSlot, [number, number, number, number]> = {
  head: [2.25, 0, 2, 2],
  amulet: [4.6, 0.5, 1, 1],
  main: [0, 1.5, 2, 4],
  chest: [2.25, 2.25, 2, 3],
  off: [4.5, 1.5, 2, 4],
  gloves: [0, 5.75, 2, 2],
  belt: [2.25, 5.5, 2, 1],
  ring1: [2.25, 6.75, 1, 1],
  ring2: [3.25, 6.75, 1, 1],
  boots: [4.5, 5.75, 2, 2],
};
const DOLL_W = 6.5;
const DOLL_H = 7.75;
/** On touch, the dragged item floats this far above the finger so it stays visible. */
export const DRAG_LIFT = 26;

type Src = "bag" | "eq" | "vendor" | "stash" | "buyback";
type GridName = "bag" | "stash";
interface Sel {
  src: Src;
  uid?: number;
  slot?: EquipSlot;
}
type Target =
  | { kind: "grid"; grid: GridName; x: number; y: number; ok: "ok" | "swap" | "bad" }
  | { kind: "grid"; grid: "vendor"; ok: "ok" | "bad" }
  | { kind: "slot"; slot: EquipSlot; ok: "ok" | "bad" }
  | { kind: "ground"; ok: "ok" | "bad" }
  | null;

interface Press {
  pid: number;
  x: number;
  y: number;
  sel: Sel | null;
  grid?: "bag" | "vendor" | "stash";
  slot?: EquipSlot;
  moved: boolean;
  touch: boolean;
  ghost?: HTMLElement;
  target?: Target;
}

export interface SaveTools {
  lastSaved(): number;
  canSave(): boolean;
  exportCode(): string;
  exportJson(): string;
  importCode(text: string): SaveData | null;
  /** v1.63: why the last importCode() returned nothing ("" = not a save at all) */
  whyNot?(): string;
  backups(): { key: string; level: number; savedAt: number }[];
  lastFileBackup(): number;
  /** v0.9 cloud save (only present when the build has a Supabase project and the flag is on) */
  cloud?: {
    signedIn(): boolean;
    email(): string;
    status(): string;
    sendCode(email: string): Promise<string | null>;
    verify(email: string, code: string): Promise<string | null>;
    syncNow(): Promise<string>;
    signOut(): void;
  };
  markFileBackup(): void;
  fileName(): string;
  loadBackup(key: string): SaveData | null;
  replace(d: SaveData): void;
}

export interface UiHooks {
  settingsChanged(): void;
  /** v1.17: open the Report / Feedback form (absent when this build has no server to send to) */
  report?(): void;
  newGame(): void;
  /** v1.0: open the hero select (change hero / new hero) */
  heroes(): void;
  /** v1.63: open Classic (Season 1), and how many Classic-only heroes this device has (Settings → Heroes & Season) */
  classic?(): void;
  classicHeroes?(): number;
  click(): void;
  /** plays a chime (inside the tap) and returns the audio state */
  testSound(): string;
  soundState(): string;
  save: SaveTools;
  /** Open the player stats dashboard (#/admin). Always present, even if this build has no stats server. */
  dashboard(): void;
  /** v1.9.2: play stats; v1.11: shared with the developer automatically under a nickname (the toggle is the only choice) */
  stats?: {
    enabled(): boolean;
    set(on: boolean): void;
    info(): string;
    clear(): void;
    /** absent when this build has no stats server (the Dashboard button still works via hooks.dashboard) */
    share?: {
      state(): { joined: boolean; nickname: string };
      /** choose (first time) or change the nickname; null = done, otherwise a message to show */
      setNickname(nickname: string): Promise<string | null>;
      deleteMine(): Promise<string | null>;
      dashboard(): void;
    };
  };
}

/**
 * v1.5: resistances and leech in their colours everywhere (Character screen, item cards, shop, compare): green poison,
 * yellow lightning, red fire, blue cold; life leech red, mana leech blue. Order on the Character row: poison,
 * lightning, fire, cold.
 */

export class Ui {
  root: HTMLElement;
  panel: HTMLElement;
  openTab: PanelTab | null = null;
  private skillTab: Tab = "combat";
  private selSkill: string | null = "bash";
  /** v1.33: selected Wizard modifier in the detail pane (display only; does not pick it). */
  private selMod: string | null = null;
  private sel: Sel | null = null;
  private lastHud = "";
  private toastT = 0;
  private openedAt = 0;
  private guideSec: GuideSec = "classes";
  private saveMsg = "";
  private exportShown = "";
  private importOpen = false;
  private importText = "";
  private importPending: SaveData | null = null;
  private btnTap: { id: number; x: number; y: number } | null = null;
  private lastPanelDown = 0;
  private press: Press | null = null;
  /** a click synthesized right where a drag ended is ignored */
  private suppress = { x: 0, y: 0, t: 0 };
  /** bag cell size and doll unit for the current layout (CSS px) */
  C = 30;
  U = 27;
  VC = 24;
  joy!: HTMLElement;
  minimap!: HTMLCanvasElement;

  constructor(
    root: HTMLElement,
    private game: () => Game,
    private input: Input,
    private settings: Settings,
    private hooks: UiHooks,
  ) {
    this.root = root;
    root.insertAdjacentHTML(
      "beforeend",
      `
      <div id="joy" aria-hidden="true"><div class="joy-knob"></div></div>
      <div id="hud">
        <div class="hud-tl">
          <div id="buffs"></div>
          <div id="where" aria-live="polite"></div>
          <button type="button" id="btn-diff" class="diffbtn" hidden>Normal</button>
          <canvas id="minimap" width="150" height="90"></canvas>
        </div>
        <div class="hud-tr">
          <button class="mbtn town" id="btn-town" aria-label="Return to Town" hidden><span class="ti">⌂</span> Town<i class="rfill"></i></button>
          <button class="mbtn" data-tab="char" aria-label="Character">Char<i class="dot" id="dot-char"></i></button>
          <button class="mbtn" data-tab="inv" aria-label="Inventory">Bag</button>
          <button class="mbtn" data-tab="skills" aria-label="Skills">Skills<i class="dot" id="dot-skills"></i></button>
          <button class="mbtn" data-tab="settings" aria-label="Settings">⚙</button>
        </div>
        <div class="globe life" aria-label="Life"><div class="fill"></div><span></span></div>
        <div class="globe mana" aria-label="Mana"><div class="fill"></div><span></span></div>
        <div id="xpbar"><div class="fill"></div></div>
        <button id="btn-attack" class="abtn" aria-label="Attack"><span>⚔</span><b class="ammo"></b></button>
        <button id="btn-s0" class="sbtn" data-slot="0"></button>
        <button id="btn-s1" class="sbtn" data-slot="1"></button>
        <button id="btn-s2" class="sbtn" data-slot="2"></button>
        <button id="btn-swap" class="pbtn swap" aria-label="Swap weapons (W)"><span>⇄</span><b>I</b></button>
        <button id="btn-hp" class="pbtn hp" aria-label="Healing potion"><b></b></button>
        <button id="btn-mp" class="pbtn mp" aria-label="Mana potion"><b></b></button>
        <button id="btn-elem" class="ebtn" hidden aria-label="Swap element"><span class="egem"></span><b>Fire</b></button>
        <button id="btn-ctx" hidden></button>
        <div id="tutorial" hidden>
          <div class="tut-left">Put your thumb anywhere here<br/>and drag to move</div>
          <div class="tut-right">Tap or hold ⚔ to attack →</div>
        </div>
      </div>
      <div id="toast"></div>
      <div id="panel" hidden></div>
      <div id="death" hidden>
        <div class="death-box">
        <div class="death-title">You have died</div>
        <button id="btn-respawn" class="gbtn">Wake in camp</button>
        <div class="death-sub">You'll return to Ember Camp. You lose 10% of your gold.</div>
        </div>
      </div>
      <div id="rotate"><div class="phone"></div><div>Turn your phone sideways to play</div></div>
    `,
    );
    this.panel = $(root, "#panel");
    this.joy = $(root, "#joy");
    this.minimap = $(root, "#minimap");

    Input.holdButton($(root, "#btn-attack"), (v) => {
      input.attack = v;
      if (v) input.pressedAttack = true;
    });
    for (let i = 0; i < SKILL_SLOTS; i++) {
      const el = $(root, `#btn-s${i}`);
      Input.holdButton(
        el,
        (v) => {
          input.skills[i] = v && !!this.game().player.slots[i];
          if (input.skills[i]) input.pressedSkills[i] = true;
        },
        () => {
          if (!this.game().player.slots[i]) {
            this.selSkill = null;
            this.open("skills");
          }
        },
      );
    }
    Input.tapButton($(root, "#btn-swap"), () => this.swapTap());
    Input.tapButton($(root, "#btn-hp"), () => this.game().usePotion("hp"));
    Input.tapButton($(root, "#btn-mp"), () => this.game().usePotion("mp"));
    // v1.58: the stance gem (in the mana button's spot; classes with stances have no mana)
    Input.tapButton($(root, "#btn-elem"), () => {
      this.game().cycleStance();
      this.refresh();
    });
    Input.tapButton($(root, "#btn-ctx"), () => this.contextTap());
    Input.tapButton($(root, "#btn-town"), () => this.recallTap());
    Input.tapButton($(root, "#btn-respawn"), () => {
      this.game().respawn();
      $(root, "#death").hidden = true;
    });
    Input.tapButton(root.querySelector<HTMLElement>("#btn-diff")!, () => this.open("diff"));
    root.querySelectorAll<HTMLElement>(".mbtn[data-tab]").forEach((b) => Input.tapButton(b, () => this.open(b.dataset.tab as PanelTab)));
    this.panel.addEventListener("pointerdown", (e) => {
      this.lastPanelDown = performance.now();
      // buttons: our own tap tracking (fires on pointerup), so iOS's click rules can't drop taps
      if (!(e.target as HTMLElement).closest(".dnd")) this.btnTap = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.onDown(e);
    });
    this.panel.addEventListener("pointermove", (e) => this.onMove(e));
    this.panel.addEventListener(
      "scroll",
      (e) => {
        const t = e.target as HTMLElement;
        if (t.classList?.contains("ccard")) Ui.markMore(t);
      },
      true,
    );
    this.panel.addEventListener("pointerup", (e) => {
      const bt = this.btnTap;
      if (bt && bt.id === e.pointerId) {
        this.btnTap = null;
        if (Math.hypot(e.clientX - bt.x, e.clientY - bt.y) < 24 && !(e.target as HTMLElement).closest(".dnd")) {
          e.preventDefault();
          this.onPanelTap(e.target as HTMLElement, e.clientX, e.clientY);
          return;
        }
      }
      this.onUp(e);
    });
    this.panel.addEventListener("pointercancel", () => {
      this.btnTap = null;
      this.cancelDrag();
    });
    // synthesized clicks are ignored: every panel action runs from pointerup above
    // (except form controls: the file picker needs its real click)
    this.panel.addEventListener("click", (e) => {
      if (!(e.target as HTMLElement).closest("label, input, textarea")) e.preventDefault();
    });
    this.panel.addEventListener("input", (e) => {
      const t = e.target as HTMLTextAreaElement;
      if (t.id === "impcode") this.importText = t.value;
    });
    this.panel.addEventListener("change", (e) => {
      const t = e.target as HTMLInputElement;
      if (t.id === "impfile" && t.files?.[0]) void this.importFile(t.files[0]);
    });
  }

  /** v1.9: the swap button and the W key */
  swapTap() {
    if (this.openTab) return;
    const why = this.game().swapWeapons();
    if (why && why !== "Swapping…") this.toast(why);
  }

  /** Town button: start (or cancel) Return to Town. */
  recallTap() {
    const g = this.game();
    if (g.inTown) return;
    if (g.recall) {
      g.recall = null;
      this.toast("Return to Town cancelled");
    } else if (g.startRecall()) this.toast("Returning to Ember Camp… (walk to cancel)");
  }

  /** The button above the controls: descend, trade or use the waypoint. */
  contextTap() {
    const g = this.game();
    const a = g.contextAction();
    if (a === "descend") g.descend();
    else if (a === "ascend") g.ascend();
    else if (a === "trade") this.open("shop");
    else if (a === "craft") this.open("craft");
        else if (a === "stash") this.open("stash");
    else if (a === "waypoint") this.open("wp");
    else if (a === "portal") g.usePortal();
    else if (a === "tower") { this.pitSel = g.pitUnlocked(); this.open("pit"); }
    else if (a === "pitexit") g.leavePit();
    else if (a === "altar") g.useAltar();
  }

  // ------------------------------------------------------------ HUD
  updateHud() {
    const g = this.game();
    const p = g.player;
    const d = g.derived();
    const hpPct = Math.max(0, p.hp / d.maxHp);
    const useRes = g.hasResourceBar();
    const mpPct = useRes ? Math.max(0, (p.resource ?? 0) / Math.max(1, g.resourceMax())) : Math.max(0, p.mana / d.maxMana);
    const canPay = (id: string | null | undefined) => {
      if (!id) return true;
      const s = SKILL_BY_ID[id];
      if (!s) return true;
      const lvl = g.skillLevel(id);
      return (s.mana?.(lvl) ?? 0) <= p.mana && (s.resCost?.(lvl) ?? 0) <= (p.resource ?? 0);
    };
    const prev = xpForLevel(p.level);
    const next = xpForLevel(p.level + 1);
    const xpPct = (p.xp - prev) / Math.max(1, next - prev);
    // v1.6: a Sorceress spell on cooldown dims its button like a lack of mana does
    const cool = (id: string | null | undefined) => !!id && (g.sorcCd[id] ?? 0) > g.time;
    // v1.44: a skill on cooldown shows the seconds left and a draining cover on its button (all three Wizard Ultimates share one clock)
    const cdLeft = (id: string | null | undefined) => (id && cool(id) ? Math.max(0, g.sorcCd[id] - g.time) : 0);
    const cdTick = (id: string | null | undefined) => Math.ceil(cdLeft(id) * 4);
    const slots = p.slots.map((s) => (s ? `${s}:${canPay(s) && !cool(s) ? 1 : 0}:${cdTick(s)}` : "-")).join(",");
    const ctx = g.contextAction();
    const tbuffs = g.timedBuffs();
    const key = [
      Math.round(hpPct * 200), Math.round(mpPct * 200), Math.round(xpPct * 300), Math.ceil(p.hp), Math.ceil(useRes ? p.resource : p.mana),
      p.hpPots, p.mpPots, slots, p.statPoints, p.skillPoints, g.floor, g.inTown, p.level, ctx,
      tbuffs.map((b) => `${b.id}${Math.ceil(b.left)}/${b.full ? Math.round((b.left / b.full) * 24) : 0}x${b.stacks ?? 0}`).join(), g.maxFloor,
      g.recall ? Math.round((g.recall.t / g.recall.dur) * 40) : -1, g.portal?.floor ?? 0, Math.ceil(g.portalLeft() ?? -1), p.towerBest ?? 0, !!g.altar?.used, p.chillT > 0, p.poison.t > 0, p.artifacts.length, g.victory,
      p.equip.main?.qty ?? -1, p.equip.off?.qty ?? -1, p.equip.main?.baseId, p.equip.off?.baseId, p.mainAtk, p.cls, cool(g.mainSkill()), cdTick(g.mainSkill()),
      g.mainSkill() ? canPay(g.mainSkill()) : -1, g.potionWait("hp") > 0, g.potionWait("mp") > 0, p.weaponSet ?? 0, g.swapWait() > 0, g.hasAltSet(),
    ].join("|");
    if (key === this.lastHud) return;
    this.lastHud = key;
    const r = this.root;
    $(r, ".globe.life .fill").style.transform = `translateY(${(1 - hpPct) * 100}%)`;
    $(r, ".globe.mana .fill").style.transform = `translateY(${(1 - mpPct) * 100}%)`;
    $(r, ".globe.life span").textContent = `${Math.ceil(p.hp)}`;
    $(r, ".globe.mana span").textContent = `${Math.ceil(useRes ? p.resource : p.mana)}`;
    $(r, ".globe.mana").classList.toggle("resource", useRes);
    $(r, ".globe.mana").style.setProperty("--res-color", useRes ? g.resourceColor() : "");
    $(r, ".globe.mana").setAttribute("aria-label", useRes ? g.resourceName() : "Mana");
    $(r, "#xpbar .fill").style.width = `${Math.min(100, xpPct * 100)}%`;
    // throwing: the attack button shows a throw icon and how many are left
    const thr = BASE_BY_ID[p.equip.main?.baseId ?? ""]?.thrown ? p.equip.main! : null;
    const ab = $(r, "#btn-attack");
    const mb = g.mainBasic();
    const bowArrows = BASE_BY_ID[p.equip.main?.baseId ?? ""]?.kind === "bow" ? (BASE_BY_ID[p.equip.off?.baseId ?? ""]?.kind === "quiver" ? p.equip.off!.qty ?? 0 : 0) : -1;
    const throwing = !!thr && (thr.qty ?? 0) > 0 && (mb === "basic_throw" || (!p.mainAtk && mb === "basic_attack"));
    ab.classList.toggle("throw", throwing || (mb === "basic_shoot" && bowArrows > 0));
    // v1.2: a skill on ⚔ shows its glyph (same button, same size), dimmed while you lack the mana
    const msk = g.mainSkill();
    const mskDef = msk ? SKILL_BY_ID[msk] : null;
    ab.classList.toggle("skill", !!mskDef);
    ab.classList.toggle("nomana", !!mskDef && (!canPay(msk) || cool(msk)));
    ab.dataset.cd = cdLeft(msk) > 0 ? cdLeft(msk).toFixed(1) : "";
    $(ab, "span").textContent = mskDef ? mskDef.glyph : mb === "basic_shoot" ? "↟" : throwing ? "➶" : "⚔";
    $(ab, ".ammo").textContent = mb === "basic_shoot" && bowArrows >= 0 ? `${bowArrows}` : thr && mb !== "basic_attack" ? `${(thr.qty ?? 0) + (BASE_BY_ID[p.equip.off?.baseId ?? ""]?.thrown ? p.equip.off!.qty ?? 0 : 0)}` : thr && !p.mainAtk ? `${(thr.qty ?? 0) + (BASE_BY_ID[p.equip.off?.baseId ?? ""]?.thrown ? p.equip.off!.qty ?? 0 : 0)}` : "";
    $(r, "#btn-hp b").textContent = `${p.hpPots}`;
    $(r, "#btn-mp b").textContent = `${p.mpPots}`;
    $(r, "#btn-hp").classList.toggle("empty", p.hpPots === 0);
    $(r, "#btn-mp").classList.toggle("empty", p.mpPots === 0);
    $(r, "#btn-mp").classList.toggle("hidden", !g.usesMana());
    $(r, "#btn-mp").style.display = g.usesMana() ? "" : "none";
    {
      const st = g.stance();
      const eb = $(r, "#btn-elem") as HTMLButtonElement;
      eb.hidden = !st;
      if (st) {
        const def = CLASS_STANCES[p.cls]?.find((s) => s.elem === st);
        const open = openStances(p.cls, p.level).length;
        eb.style.setProperty("--elem-color", def?.color ?? "#ff6a18");
        const lab = eb.querySelector("b");
        if (lab && lab.textContent !== def?.name) lab.textContent = def?.name ?? "";
        eb.setAttribute("aria-label", `Element: ${def?.name ?? ""}${open > 1 ? " (tap to switch)" : ""}`);
        eb.classList.toggle("locked", open <= 1);
      }
    }
    $(r, "#btn-swap b").textContent = p.weaponSet === 1 ? "II" : "I";
    $(r, "#btn-swap").classList.toggle("cool", g.swapWait() > 0);
    $(r, "#btn-swap").classList.toggle("empty", !g.hasAltSet());
    $(r, "#btn-hp").classList.toggle("cool", g.potionWait("hp") > 0);
    $(r, "#btn-mp").classList.toggle("cool", g.potionWait("mp") > 0);
    // v0.9.2: no top-left text (floor and portal info come as toasts; ⌂ Town is top right). The same line is kept
    // off-screen as the HUD's accessible name (screen readers, tests).
    $(r, "#hud").setAttribute("aria-label", `${g.inTown ? "Ember Camp" : g.floor > SANCTUM_FLOOR - 1 ? floorLabel(g.floor) : `Act ${actDef(g.floor).roman} · ${floorLabel(g.floor)}`}   ·   Lv ${p.level} ${CLASS_NAME[p.cls]}`);
    $(r, "#dot-char").textContent = p.statPoints ? `${p.statPoints}` : "";
    $(r, "#dot-skills").textContent = p.skillPoints ? `${p.skillPoints}` : "";
    for (let i = 0; i < SKILL_SLOTS; i++) {
      const el = $(r, `#btn-s${i}`);
      const id = p.slots[i];
      if (!id) {
        el.innerHTML = `<span class="plus">+</span>`;
        el.removeAttribute("aria-label");
        el.classList.add("empty");
        el.classList.remove("nomana");
      } else {
        const s = SKILL_BY_ID[id];
        const left = cdLeft(id);
        const total = g.sorcCdLen[id] || s.cool || left || 1;
        el.innerHTML = `<span class="g">${s.glyph}</span><span class="n">${esc(skillBtnName(s))}</span>${left > 0 ? `<i class="cdcover" style="height:${Math.min(100, (left / total) * 100).toFixed(0)}%"></i><b class="cdnum">${left < 10 ? left.toFixed(1) : Math.ceil(left)}</b>` : ""}`;
        el.setAttribute("aria-label", s.name);
        el.dataset.cd = left > 0 ? left.toFixed(1) : "";
        el.classList.remove("empty");
        el.classList.toggle("nomana", !canPay(id) || cool(id));
      }
    }
    const tb = $(r, "#btn-town");
    tb.hidden = g.inTown || p.dead;
    tb.classList.toggle("channel", !!g.recall);
    ($(r, "#btn-town .rfill") as HTMLElement).style.width = g.recall ? `${Math.min(100, (g.recall.t / g.recall.dur) * 100)}%` : "0";
    const btn = $(r, "#btn-ctx");
    btn.hidden = !ctx;
    btn.dataset.kind = ctx ?? "";
    const nx = g.floor + 1;
    const left = g.portalLeft();
    btn.textContent = ctx === "tower" ? `⟁ The Pit · pick a level${g.pitCleared() ? ` (cleared ${g.pitCleared()})` : ""}`
      : ctx === "pitexit" ? "◎ Return to Ember Camp · pit cleared"
      : ctx === "altar" ? (g.missingArtifacts().length ? `✧ Altar of the Four · ${4 - g.missingArtifacts().length}/4 artifacts` : "✧ Place the four artifacts")
      : ctx === "portal" && left !== null ? `◎ Portal back to ${floorLabel(g.portal?.floor ?? 1)} · ${mmss(left)}`
      : ctx === "ascend" ? (g.floor === 1 ? "↩ Back to Ember Camp" : isTower(g.floor) ? `↩ Back up to floor ${pitStage(g.floor - 1)} of ${DIFF.PIT_STAGES}` : isSanctum(g.floor) ? `↩ Back to ${floorLabel(g.floor - 1)}` : levelInAct(g.floor) === 1 ? `↩ Back to Act ${actDef(g.floor - 1).roman}, Level ${levelInAct(g.floor - 1)}` : `↩ Back to Level ${levelInAct(g.floor - 1)}`)
      : ctx === "descend" ? (isSanctum(nx) ? "▼ Enter the Sanctum of the Four" : isTower(nx) ? `▼ Down to floor ${pitStage(nx)} of ${DIFF.PIT_STAGES} (Pit level ${towerLevel(nx)})` : levelInAct(nx) === 1 ? `▼ Enter Act ${actDef(nx).roman}: ${actDef(nx).area}` : `▼ Descend to Level ${levelInAct(nx)}`) : ctx === "trade" ? "⚖ Trade with Hilde" : ctx === "craft" ? "⚒ Craft with Brann" : ctx === "stash" ? "▣ Open stash" : ctx === "waypoint" ? "✦ Waypoint" : ctx === "portal" ? `◎ Portal back to ${floorLabel(g.portal?.floor ?? 1)}` : "";
    // v1.5: where you are, right above the minimap; v1.5.1: the level within the act ("Act 4 · Level 7")
    let where = whereLabel(g.inTown ? 0 : g.floor);
    if (!g.inTown && !isTower(g.floor) && g.tormentSel() > 0) where += " · " + DIFF.tormentName(g.tormentSel());
    const wEl = $(r, "#where");
    if (wEl.textContent !== where) wEl.textContent = where;
    const db = $(r, "#btn-diff") as HTMLButtonElement;
    db.hidden = !g.inTown;
    const dl = DIFF.tormentName(g.tormentSel());
    if (db.textContent !== dl) db.textContent = dl;
    db.classList.toggle("t" + g.tormentSel(), true);
    for (let k = 0; k <= DIFF.TORMENT_MAX; k++) if (k !== g.tormentSel()) db.classList.remove("t" + k);
    // v1.3: one buff bar for everything timed, both classes: icon, seconds left and a draining bar (no rings on the
    // skill buttons: thumbs cover them)
    $(r, "#buffs").innerHTML = tbuffs
      .map((b) => {
        const secs = b.full > 0 ? `${Math.ceil(b.left)}s` : "";
        const pct = b.full > 0 ? Math.max(0, Math.min(100, (b.left / b.full) * 100)) : 100;
        return `<span class="buff tbuff k-${b.kind} b-${b.id}" data-id="${b.id}" title="${esc(b.label)}" aria-label="${esc(b.label)}${secs ? `, ${secs} left` : ""}">
          <i class="tg">${b.glyph}</i>${b.lvl ? `<i class="tl">L${b.lvl}</i>` : ""}${b.stacks ? `<i class="tx">×${b.stacks}</i>` : ""}<b class="ts">${secs}</b><i class="tbar" style="width:${pct.toFixed(1)}%"></i></span>`;
      })
      .join("");
  }

  updateJoystick() {
    const show = this.settings.showJoystick && this.input.joyId !== null;
    this.joy.classList.toggle("on", show);
    if (!show) return;
    this.joy.style.transform = `translate(${this.input.ox}px, ${this.input.oy}px)`;
    const k = $(this.joy, ".joy-knob");
    k.style.transform = `translate(${this.input.jx - this.input.ox}px, ${this.input.jy - this.input.oy}px)`;
  }

  private soundText(st: string): string {
    if (st === "running") return this.settings.sound ? "Audio is on. You should hear a chime." : "Audio works, but the Sound switch above is off.";
    if (st === "not started") return "Tap Test sound to start audio.";
    return `Audio is ${st}. Tap Test sound again; if it stays silent, check the volume buttons while the game is open.`;
  }

  toast(text: string, ms = 2600) {
    const t = $(this.root, "#toast");
    t.textContent = text;
    t.classList.add("on");
    this.toastT = ms / 1000;
  }

  tick(dt: number) {
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) $(this.root, "#toast").classList.remove("on");
    }
  }

  showDeath() {
    $(this.root, "#death").hidden = false;
  }

  showTutorial(on: boolean) {
    $(this.root, "#tutorial").hidden = !on;
  }

  // ------------------------------------------------------------ panel
  open(tab: PanelTab) {
    if (tab === "stash" && !this.game().inTown) {
      this.toast("The stash is in Ember Camp");
      return;
    }
    if (tab === "craft" && !this.game().inTown) {
      this.toast("Brann the Runesmith works in Ember Camp");
      return;
    }
    this.craftAt = null;
    this.craftView = "pick";
    this.craftCat = "off";
    this.craftLine = null;
    this.craftMsg = "";
    this.hooks.click();
    this.viewAlt = false;
    if (tab === "shop") this.game().ensureVendorStock();
    this.openTab = tab;
    this.suConfirm = "";
    this.suPatch = PATCH_NOTES[0].version; // Settings → About always opens with the newest patch note expanded
    this.sel = null;
    this.input.reset();
    this.input.enabled = false; // the game ignores touches while a panel is open
    this.openedAt = performance.now();
    this.panel.hidden = false;
    this.renderPanel();
  }

  close() {
    this.viewAlt = false;
    this.cancelDrag();
    this.openTab = null;
    this.input.enabled = true;
    this.panel.hidden = true;
    this.sel = null;
  }

  refresh() {
    this.lastHud = "";
    if (this.openTab && !this.press?.moved) this.renderPanel();
  }

  private layout() {
    const sa = (n: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;
    const W = Math.min(820, window.innerWidth - 16 - Math.max(sa("--sal"), 0) - Math.max(sa("--sar"), 0)) - 28;
    const H = window.innerHeight - 70;
    if (this.openTab === "stash") {
      // stash 10×10 and backpack 10×8 side by side, same cell size so items drag 1:1
      // the tab rail (v1.52) sits left of the stash grid and takes 38px of width; cells keep their size
      this.C = Math.max(16, Math.min(30, Math.floor((W - 170 - 24 - 38) / (STASH_W + GRID_W)), Math.floor((H - 52) / STASH_H)));
    } else if (this.openTab === "shop") {
      this.C = Math.max(16, Math.min(30, Math.floor((W - 190 - 30) / 18.6), Math.floor((H - 60) / GRID_H)));
      this.VC = Math.max(14, Math.min(26, Math.floor(this.C * 0.86), Math.floor((H - 24) / VENDOR_H)));
      // v1.65: the gold-trimmed frames and the shop rail add ~30px of chrome; take it from the cells, not from the side column
      this.VC = Math.max(14, this.VC - 2);
    } else {
      // v1.65 (inventory / Brann): the spanning frame header takes ~26px of height; shrink the cells so the belt line stays inside
      const kitH = this.itemsTab() ? 26 : 0;
      this.C = Math.max(18, Math.min(34, Math.floor((W - 200 - 28) / (10 + DOLL_W * 0.9)), Math.floor((H - 6 - kitH) / (DOLL_H * 0.9)), Math.floor((H - 60 - kitH) / GRID_H)));
      // Brann's opening screen (pick an item): its right column is a fixed 282px, wider than the ~200px the
      // Inventory formula above reserves, so on tall or narrow phones the backpack ran under the right panel.
      // Shrink the cells until the paperdoll + backpack fit the column that is actually left.
      if (this.brPickScreen()) {
        const pbody = W + 26; // layout()'s W is the panel width minus 28, and .pbody is inset by a 1px border each side
        const leftCol = pbody - 8 - 8 - 9 - 282; // .pbody-craft padding, column gap, right column
        const avail = leftCol - 2 - 10 - 8 - 2; // column borders, .kititems padding, .kitrow gap, grid border
        while (this.C > 12 && DOLL_W * Math.round(this.C * 0.9) + GRID_W * this.C > avail) this.C--;
      }
      this.U = Math.round(this.C * 0.9);
    }
  }

  /** Brann's opening screen: paperdoll + backpack on the left, the fixed-width "Selected item" column on the right */
  private brPickScreen() {
    if (this.openTab !== "craft") return false;
    if (this.craftView === "gems" && this.gemsFromPick) return false;
    const it = this.brItem();
    return this.craftView === "pick" || !it || !!CUBE.cubeBlock(it);
  }

  /** v1.9: which weapon set the bag shows: false = the active one, true = the other (the I / II tabs) */
  private viewAlt = false;
  private deferRender = false;
  /** v1.14: the two pages that show your gear and backpack (and so the weapon set tabs): Inventory and Brann's Craft */
  private itemsTab() {
    return this.openTab === "inv" || this.openTab === "craft";
  }
  /** run bag code with the other weapon set in the hands while its tab is open (equip, drag, tooltips all just work) */
  private inView(fn: () => void) {
    const g = this.game();
    if (this.viewAlt && this.itemsTab() && !g.viewing) g.withAlt(fn);
    else fn();
    if (this.deferRender) {
      this.deferRender = false;
      this.renderPanel();
    }
  }
  private renderPanel() {
    const g = this.game();
    const want = this.viewAlt && this.itemsTab();
    if (want === g.viewing) return this.renderPanel0();
    if (g.viewing) {
      this.deferRender = true; // leaving the other set from inside a bag action: redraw once the hands are back
      return;
    }
    g.withAlt(() => this.renderPanel0());
  }
  private renderPanel0() {
    const tab = this.openTab!;
    this.layout();
    const tabs: [PanelTab, string][] = [
      ["char", "Character"],
      ["inv", "Inventory"],
      ["skills", "Skills"],
      ["arts", "Artifacts"],
      ["guide", "Guide"],
      ["settings", "Settings"],
    ];
    if (tab === "shop") tabs.unshift(["shop", "Trade"]);
    if (tab === "wp") tabs.unshift(["wp", "Waypoint"]);
    if (tab === "stash") tabs.unshift(["stash", "Stash"]);
    if (tab === "craft") tabs.unshift(["craft", "Craft"]);
    if (tab === "pit") tabs.unshift(["pit", "The Pit"]);
    if (tab === "diff") tabs.unshift(["diff", "Difficulty"]);
    let body = "";
    if (tab === "char") body = this.charHtml();
    else if (tab === "inv") body = this.invHtml();
    else if (tab === "skills") body = this.skillsHtml();
    else if (tab === "shop") body = this.shopHtml();
    else if (tab === "stash") body = this.stashHtml();
    else if (tab === "craft") body = this.craftHtml();
    else if (tab === "wp") body = this.wpHtml();
    else if (tab === "pit") body = this.pitHtml();
    else if (tab === "diff") body = this.diffHtml();
    else if (tab === "arts") body = this.artsHtml();
    else if (tab === "guide") body = guideHtml(this.guideSec);
    else body = this.settingsHtml();
    // Settings keeps its scroll position when a switch is tapped (the panel is redrawn on every tap)
    const keep = tab === "settings" ? [...this.panel.querySelectorAll<HTMLElement>(".pbody-settings, #gu-pane")].map((e) => e.scrollTop) : null;
    this.panel.innerHTML = `
      <div class="pbox">
        <div class="ptabs">
          ${tabs.map(([t, n]) => `<button class="ptab ${t === tab ? "on" : ""}" data-act="tab" data-tab="${t}">${n}</button>`).join("")}
          ${this.hooks.report ? `<button class="prep" data-act="report" aria-label="Report or feedback" title="Report / Feedback">✉</button>` : ""}
          <button class="pclose" data-act="close" aria-label="Close">✕</button>
        </div>
        <div class="pbody pbody-${tab}${tab === "settings" ? " sui" : ""}${["shop", "stash", "inv", "craft", "pit", "diff"].includes(tab) ? " kit" : ""}">${body}</div>
        ${this.sheetHtml()}
      </div>`;
    this.panel.querySelectorAll<HTMLElement>(".ccard").forEach((c) => Ui.markMore(c));
    if (keep) {
      const now = [...this.panel.querySelectorAll<HTMLElement>(".pbody-settings, #gu-pane")];
      if (keep.length === now.length) now.forEach((e, i) => (e.scrollTop = keep[i]));
    }
  }

  /** v0.8.2: show the "▾ more" fade on a compare card while there's more to scroll to. */
  static markMore(c: HTMLElement) {
    c.classList.toggle("more", c.scrollHeight - c.clientHeight - c.scrollTop > 4);
  }

  /** Nearest panel button within `r` px of a point (for taps that land just outside a button). */
  private nearButton(x: number, y: number, r: number): HTMLElement | null {
    let best: HTMLElement | null = null;
    let bd = r;
    // v1.14: while the craft confirm is open, only its own buttons count
    const scope = this.panel.querySelector<HTMLElement>(".rsp") ?? this.panel;
    for (const el of scope.querySelectorAll<HTMLElement>("[data-act]")) {
      const b = el.getBoundingClientRect();
      if (!b.width) continue;
      const d = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
      if (d < bd) {
        bd = d;
        best = el;
      }
    }
    return best;
  }

  private onPanelTap(t: HTMLElement, x: number, y: number) {
    this.inView(() => this.onPanelTap0(t, x, y));
  }
  private onPanelTap0(t: HTMLElement, x: number, y: number) {
    // a tap must start and end inside the open panel (the finger that opened it doesn't count)
    if (this.lastPanelDown < this.openedAt) return;
    if (performance.now() < this.suppress.t && Math.hypot(x - this.suppress.x, y - this.suppress.y) < 40) return;
    let el = t.closest<HTMLElement>("[data-act]");
    if (!el && (t === this.panel || t.classList.contains("ptabs"))) {
      // just missed a button (e.g. above a tab or beside the X): take the nearest one
      el = this.nearButton(x, y, 28);
      if (!el) {
        if (t === this.panel) this.close();
        return;
      }
    }
    if (!el) return;
    const g = this.game();
    const act = el.dataset.act!;
    this.hooks.click();
    const selItem = this.selItem();
    if ((act.startsWith("pit-") && this.openTab === "pit") || (act === "tor-set" && this.openTab === "diff")) {
      if ((el as HTMLButtonElement).disabled) return;
      this.pitDiffAct(act, el);
      return;
    }
    if (act.startsWith("br-") && this.openTab === "craft") {
      if ((el as HTMLButtonElement).disabled || el.classList.contains("dis")) return;
      this.craftAct(act, el);
      this.renderPanel();
      return;
    }
    switch (act) {
      case "cmp-close":
        this.sel = null;
        break;
      case "close":
        this.close();
        return;
      case "report":
        this.hooks.report?.();
        return;
      case "wset": {
        const k = Number(el.dataset.set) === 1 ? 1 : 0;
        this.viewAlt = k !== (g.player.weaponSet === 1 ? 1 : 0);
        this.sel = null;
        this.craftAt = null;
        this.craftView = "pick";
        this.craftMsg = "";
        this.renderPanel();
        return;
      }
      case "exp-copy":
      case "exp-file":
      case "exp-share":
      case "imp-open":
      case "imp-go":
      case "imp-paste":
      case "imp-yes":
      case "imp-no":
      case "bak":
        void this.saveAction(act, el);
        return;
      case "cloud-send":
      case "cloud-verify":
      case "cloud-sync":
      case "cloud-out":
      case "cloud-back":
        void this.cloudAction(act);
        return;
      case "stats-toggle":
        this.hooks.stats?.set(!this.hooks.stats.enabled());
        this.renderPanel();
        return;
      case "stats-clear":
        this.hooks.stats?.clear();
        this.renderPanel();
        return;
      case "mx-open":
      case "mx-cancel":
      case "mx-save":
      case "mx-del":
      case "mx-dash":
        void this.shareAction(act, el);
        return;
      case "testsnd": {
        this.hooks.testSound();
        const show = () => {
          const el2 = this.root.querySelector("#sndstate");
          if (el2) el2.textContent = this.soundText(this.hooks.soundState());
        };
        show();
        setTimeout(show, 400);
        break;
      }
      case "hpat": {
        const v = Math.max(5, Math.min(50, this.settings.autoHpAt + Number(el.dataset.d)));
        this.settings.autoHpAt = v;
        this.hooks.settingsChanged();
        break;
      }
      case "gsec":
        this.guideSec = el.dataset.sec as GuideSec;
        break;
      case "recall":
        this.close();
        this.recallTap();
        return;
      case "tab":
        this.openTab = el.dataset.tab as PanelTab;
        this.sel = null;
        this.craftAt = null;
        this.craftView = "pick";
        this.craftMsg = "";
        this.suConfirm = "";
        this.suPatch = PATCH_NOTES[0].version; // Settings → About always opens with the newest patch note expanded
        break;
      case "shop-tab":
        this.shopTab = Number(el.dataset.tabn) === 1 ? 1 : 0;
        this.sel = null;
        break;
      case "stash-tab": {
        const err = g.setStashTab(Number(el.dataset.tabn));
        if (err) this.toast(err);
        this.sel = null;
        break;
      }
      case "stash-sort":
        this.sel = null;
        this.toast(g.sortStash() ? "Sorted this stash tab" : "Already packed");
        break;
      case "bag-sort":
        this.sel = null;
        this.toast(g.sortBag() ? "Sorted your backpack" : "Already packed");
        break;
      case "stat":
        g.addStat(el.dataset.stat as keyof Stats);
        break;
      case "unstat":
        this.respecDone(g.unstat(el.dataset.stat as keyof Stats));
        break;
      case "unskill":
        this.respecDone(g.unlearn(el.dataset.id!));
        break;
      case "stree":
        this.skillTab = el.dataset.tree as Tab;
        this.selSkill = SKILLS.find((s) => s.tab === this.skillTab)!.id;
        this.selMod = null;
        break;
      case "mainatk":
        g.setMainAtk(el.dataset.id || null);
        break;
      case "skill":
        this.selSkill = el.dataset.id!;
        this.selMod = null;
        break;
      case "selmod":
        this.selSkill = el.dataset.skill!;
        this.selMod = el.dataset.mod!;
        break;
      case "learn":
        g.learn(el.dataset.id!);
        break;
      case "pickmod":
        g.pickMod(el.dataset.skill!, el.dataset.mod!);
        break;
      case "learnmod":
        g.learnMod(el.dataset.skill!, el.dataset.mod!);
        break;
      case "unmod":
        this.respecDone(g.unlearnMod(el.dataset.mod!));
        break;
      case "assign":
        g.assignSlot(Number(el.dataset.slot), el.dataset.id!);
        break;
      case "unassign":
        g.assignSlot(Number(el.dataset.slot), null);
        break;
      case "equip":
        if (this.sel?.src === "bag" && this.sel.uid !== undefined) {
          const err = g.equipFromBag(this.sel.uid, (el.dataset.slot as EquipSlot) || undefined);
          if (err) this.toast(err);
          else this.sel = null;
        }
        break;
      case "unequip":
        if (this.sel?.src === "eq" && this.sel.slot) {
          const err = g.unequip(this.sel.slot);
          if (err) this.toast(err);
          else this.sel = null;
        }
        break;
      case "drop":
        if (this.sel?.src === "bag" && this.sel.uid !== undefined) {
          g.dropFromBag(this.sel.uid);
          this.sel = null;
        }
        break;
      case "drink":
        if (this.sel?.src === "bag" && this.sel.uid !== undefined) {
          g.drinkFromBag(this.sel.uid);
          this.sel = null;
        }
        break;
      case "stash-put":
      case "stash-take":
        if (this.sel?.uid !== undefined) {
          const err = act === "stash-put" ? g.toStash(this.sel.uid) : g.fromStash(this.sel.uid);
          if (err) this.toast(err);
          else this.sel = null;
        }
        break;
      case "sell":
        if (this.sel?.src === "bag" && this.sel.uid !== undefined && selItem) {
          const price = g.sell(this.sel.uid);
          if (price) this.toast(`Sold ${itemName(selItem)} for ${price} gold`);
          this.sel = null;
        }
        break;
      case "sg-in":
      case "sg-out": {
        const n = g.moveStashGold(act === "sg-in" ? g.player.gold : -g.player.stashGold);
        if (n) this.toast(n > 0 ? `Put ${n.toLocaleString()} gold in your stash` : `Took ${(-n).toLocaleString()} gold from your stash`);
        break;
      }
      case "tobelt":
        if ((this.sel?.src === "bag" || this.sel?.src === "stash") && this.sel.uid !== undefined) {
          const err = g.toBelt(this.sel.uid);
          if (err) this.toast(err);
          else this.sel = null;
        }
        break;
      case "buyback":
        if (this.sel?.src === "buyback" && this.sel.uid !== undefined) {
          const err = g.buyBack(this.sel.uid);
          if (err) this.toast(err);
          else this.sel = null;
        }
        break;
      case "buy":
        if (this.sel?.src === "vendor" && this.sel.uid !== undefined) {
          const err = g.buy(this.sel.uid);
          if (err) this.toast(err);
          else if (!g.vendorStock.some((q) => q.item.uid === this.sel?.uid)) this.sel = null;
        }
        break;
      case "wp": {
        const f = Number(el.dataset.floor);
        this.close();
        g.travel(f);
        return;
      }
      case "toggle": {
        const k = el.dataset.key as keyof Settings;
        (this.settings as unknown as Record<string, boolean>)[k] = !this.settings[k];
        this.hooks.settingsChanged();
        break;
      }
      case "su-tab":
        this.suTab = el.dataset.t as SuTab;
        this.suConfirm = "";
        if (this.suTab === "about") this.suPatch = PATCH_NOTES[0].version; // newest note expanded every time About opens
        this.mxMode = this.mxMode === "delete" ? "" : this.mxMode;
        break;
      case "su-acc": {
        const k = el.dataset.k!;
        if (!this.suAcc.delete(k)) this.suAcc.add(k);
        break;
      }
      case "su-pn": {
        const v = (el.dataset.k ?? "").replace(/^pn-/, "");
        this.suPatch = this.suPatch === v ? "" : v;
        break;
      }
      case "su-ask":
        this.suConfirm = el.dataset.k!;
        break;
      case "su-no":
        this.suConfirm = "";
        break;
      case "su-ok": {
        const k = this.suConfirm;
        this.suConfirm = "";
        if (k === "reset") {
          this.close();
          this.hooks.newGame();
          return;
        }
        if (k === "repair") {
          this.suRepair();
          return;
        }
        if (k === "clear") this.hooks.stats?.clear();
        break;
      }
      case "hpset":
        this.settings.autoHpAt = Math.max(5, Math.min(50, Number(el.dataset.v)));
        this.hooks.settingsChanged();
        break;
      case "classic":
        this.hooks.classic?.();
        return;
      case "heroes":
        this.close();
        this.hooks.heroes();
        return;
    }
    if (this.openTab) this.renderPanel();
  }

  // ------------------------------------------------------------ selection helpers
  private selItem(s: Sel | null = this.sel): Item | null {
    if (!s) return null;
    const g = this.game();
    if (s.src === "bag") return g.bagEntry(s.uid!)?.item ?? null;
    if (s.src === "eq") return g.player.equip[s.slot!] ?? null;
    if (s.src === "stash") return g.stashEntry(s.uid!)?.item ?? null;
    if (s.src === "buyback") return g.buyback.find((q) => q.uid === s.uid) ?? null;
    return g.vendorStock.find((q) => q.item.uid === s.uid)?.item ?? null;
  }

  private sameSel(a: Sel | null, b: Sel | null) {
    return !!a && !!b && a.src === b.src && a.uid === b.uid && a.slot === b.slot;
  }

  // ------------------------------------------------------------ drag & drop / taps on grids
  private onDown(e: PointerEvent) {
    this.inView(() => this.onDown0(e));
  }
  private onDown0(e: PointerEvent) {
    if (this.press) return;
    const t = e.target as HTMLElement;
    const zone = t.closest<HTMLElement>(".dnd");
    if (!zone) return;
    e.preventDefault();
    const itemEl = t.closest<HTMLElement>("[data-src]");
    const gridEl = t.closest<HTMLElement>("[data-grid]");
    const slotEl = t.closest<HTMLElement>("[data-slot]");
    let sel: Sel | null = null;
    if (itemEl) {
      const src = itemEl.dataset.src as Src;
      sel = src === "eq" ? { src, slot: itemEl.dataset.eq as EquipSlot } : { src, uid: Number(itemEl.dataset.uid) };
    }
    this.press = {
      pid: e.pointerId, x: e.clientX, y: e.clientY, sel, moved: false, touch: e.pointerType === "touch",
      grid: gridEl?.dataset.grid as "bag" | "vendor" | "stash" | undefined, slot: slotEl?.dataset.slot as EquipSlot | undefined,
    };
    try {
      this.panel.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer */
    }
  }

  private onMove(e: PointerEvent) {
    this.inView(() => this.onMove0(e));
  }
  private onMove0(e: PointerEvent) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.pid) return;
    e.preventDefault();
    if (!pr.moved && this.openTab !== "craft" && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 8 && pr.sel && pr.sel.src !== "buyback") {
      const it = this.selItem(pr.sel);
      if (!it) return;
      pr.moved = true;
      const { w, h } = sizeOf(it);
      const C = this.openTab === "shop" && pr.sel.src === "vendor" ? this.VC : this.C;
      const ghost = document.createElement("div");
      ghost.className = "ghost";
      ghost.style.width = `${w * C}px`;
      ghost.style.height = `${h * C}px`;
      ghost.innerHTML = `<img src="${itemIconUrl(it)}" alt="" draggable="false"/>`;
      document.body.appendChild(ghost);
      pr.ghost = ghost;
      this.panel.querySelector(this.itemSelector(pr.sel))?.classList.add("lifted");
    }
    if (pr.moved) this.dragTo(e.clientX, e.clientY);
  }

  private itemSelector(s: Sel) {
    return s.src === "eq" ? `[data-src="eq"][data-eq="${s.slot}"]` : `[data-src="${s.src}"][data-uid="${s.uid}"]`;
  }

  /** Where the dragged item's centre is for a finger at (x, y). */
  private dragPoint(x: number, y: number) {
    return { x, y: y - (this.press?.touch ? DRAG_LIFT : 0) };
  }

  private dragTo(fx: number, fy: number) {
    const pr = this.press!;
    const it = this.selItem(pr.sel)!;
    const { w, h } = sizeOf(it);
    const ghost = pr.ghost!;
    const gw = parseFloat(ghost.style.width);
    const gh = parseFloat(ghost.style.height);
    const { x, y } = this.dragPoint(fx, fy);
    ghost.style.transform = `translate(${x - gw / 2}px, ${y - gh / 2}px)`;
    pr.target = this.targetAt(x, y, it, w, h);
    this.showHighlight(pr.target, w, h);
  }

  private targetAt(x: number, y: number, it: Item, w: number, h: number): Target {
    const g = this.game();
    const pr = this.press!;
    const src = pr.sel!.src;
    const inRect = (r: DOMRect, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    for (const sl of this.panel.querySelectorAll<HTMLElement>(".slot[data-slot]")) {
      if (!inRect(sl.getBoundingClientRect())) continue;
      const slot = sl.dataset.slot as EquipSlot;
      if (src === "vendor" || src === "stash") return { kind: "slot", slot, ok: "bad" };
      if (src === "eq") return { kind: "slot", slot, ok: slot === pr.sel!.slot || !g.slotsFor(it).includes(slot) ? "bad" : "ok" };
      return { kind: "slot", slot, ok: g.equipError(it, slot) ? "bad" : "ok" };
    }
    for (const gname of ["bag", "stash"] as const) {
      const gEl = this.panel.querySelector<HTMLElement>(`[data-grid="${gname}"]`);
      if (!gEl) continue;
      const r = gEl.getBoundingClientRect();
      if (!inRect(r, this.C * 0.5)) continue;
      const C = this.C;
      const [GW, GH] = gname === "bag" ? [GRID_W, GRID_H] : [STASH_W, STASH_H];
      const cx = Math.max(0, Math.min(GW - w, Math.round((x - r.left) / C - w / 2)));
      const cy = Math.max(0, Math.min(GH - h, Math.round((y - r.top) / C - h / 2)));
      if (src === "vendor") return { kind: "grid", grid: gname, x: cx, y: cy, ok: gname === "bag" ? "ok" : "bad" };
      if (src === "eq" && gname === "stash") return { kind: "grid", grid: gname, x: cx, y: cy, ok: "bad" };
      const entries = gname === "bag" ? g.player.bag : g.player.stash;
      const same = src === gname;
      const over = overlapping(entries, w, h, cx, cy, same ? it.uid : -1);
      const ok = over.length === 0 ? "ok" : over.length === 1 && same ? "swap" : "bad";
      return { kind: "grid", grid: gname, x: cx, y: cy, ok };
    }
    const vEl = this.panel.querySelector<HTMLElement>('[data-grid="vendor"]');
    if (vEl && inRect(vEl.getBoundingClientRect(), 6)) return { kind: "grid", grid: "vendor", ok: src === "bag" ? "ok" : "bad" };
    const box = this.panel.querySelector<HTMLElement>(".pbox")!.getBoundingClientRect();
    if (!inRect(box) && src === "bag" && this.openTab === "inv") return { kind: "ground", ok: "ok" };
    return null;
  }

  private showHighlight(t: Target, w: number, h: number) {
    this.panel.querySelectorAll(".hl").forEach((n) => n.remove());
    this.panel.querySelectorAll(".drop-ok,.drop-bad").forEach((n) => n.classList.remove("drop-ok", "drop-bad"));
    if (!t) return;
    if (t.kind === "grid" && (t.grid === "bag" || t.grid === "stash")) {
      const el = this.panel.querySelector<HTMLElement>(`[data-grid="${t.grid}"]`)!;
      const hl = document.createElement("div");
      hl.className = `hl ${t.ok}`;
      hl.style.cssText = `left:${t.x * this.C}px;top:${t.y * this.C}px;width:${w * this.C}px;height:${h * this.C}px`;
      el.appendChild(hl);
    } else if (t.kind === "slot") {
      this.panel.querySelector(`.slot[data-slot="${t.slot}"]`)?.classList.add(t.ok === "ok" ? "drop-ok" : "drop-bad");
    } else if (t.kind === "grid") {
      this.panel.querySelector('[data-grid="vendor"]')?.classList.add(t.ok === "ok" ? "drop-ok" : "drop-bad");
    }
  }

  private cancelDrag() {
    if (this.press?.ghost) this.press.ghost.remove();
    this.press = null;
    this.panel.querySelectorAll(".hl").forEach((n) => n.remove());
  }

  private onUp(e: PointerEvent) {
    this.inView(() => this.onUp0(e));
  }
  private onUp0(e: PointerEvent) {
    const pr = this.press;
    if (!pr || e.pointerId !== pr.pid) return;
    e.preventDefault();
    if (pr.moved) {
      this.suppress = { x: e.clientX, y: e.clientY, t: performance.now() + 500 };
      const t = pr.target ?? null;
      pr.ghost?.remove();
      this.press = null;
      this.drop(pr.sel!, t);
      // v0.8: a drag never leaves the compare sheet open over the grids
      if (this.sel && (this.sel.src === "bag" || this.sel.src === "stash" || this.sel.src === "vendor")) this.sel = null;
    } else {
      this.press = null;
      this.tap(pr, e.clientX, e.clientY);
    }
    if (this.openTab) this.renderPanel();
  }

  private drop(s: Sel, t: Target) {
    const g = this.game();
    const it = this.selItem(s);
    if (!t || !it) return;
    if (t.ok === "bad") {
      this.toast(t.kind === "slot" && (s.src === "bag" || s.src === "eq") ? (g.equipError(it, t.slot) ?? "That doesn't go there") : "It doesn't fit there");
      return;
    }
    this.hooks.click();
    let err: string | null = null;
    if (t.kind === "slot") {
      if (s.src === "bag") err = g.equipFromBag(s.uid!, t.slot);
      else if (s.src === "eq") err = g.swapEquip(s.slot!, t.slot);
      if (!err) this.sel = null;
    } else if (t.kind === "grid" && t.grid === "bag") {
      if (s.src === "bag") {
        if (!g.moveInBag(s.uid!, t.x, t.y)) err = "It doesn't fit there";
      } else if (s.src === "eq") err = g.unequip(s.slot!, t.x, t.y);
      else if (s.src === "stash") err = g.fromStash(s.uid!, t.x, t.y);
      else err = g.buy(s.uid!);
      if (!err && s.src === "stash") this.sel = { src: "bag", uid: s.uid };
      else if (!err && s.src !== "bag") this.sel = null;
    } else if (t.kind === "grid" && t.grid === "stash") {
      if (s.src === "stash") {
        if (!g.moveInStash(s.uid!, t.x, t.y)) err = "It doesn't fit there";
      } else if (s.src === "bag") {
        err = g.toStash(s.uid!, t.x, t.y);
        if (!err) this.sel = { src: "stash", uid: s.uid };
      }
    } else if (t.kind === "grid" && t.grid === "vendor") {
      const price = g.sell(s.uid!);
      if (price) this.toast(`Sold ${itemName(it)} for ${price} gold`);
      this.sel = null;
    } else if (t.kind === "ground") {
      g.dropFromBag(s.uid!);
      this.toast(`Dropped ${itemName(it)}`);
      this.sel = null;
    }
    if (err) this.toast(err);
  }

  private tap(pr: Press, x: number, y: number) {
    const g = this.game();
    this.hooks.click();
    if (this.openTab === "craft") {
      // v1.73: in Brann's pick screen a tap on a worn or carried item selects it for preview
      if (pr.sel && (pr.sel.src === "eq" || pr.sel.src === "bag")) {
        this.craftAt = pr.sel.src === "eq" ? { slot: pr.sel.slot } : { uid: pr.sel.uid };
        this.craftMsg = "";
      }
      return;
    }
    if (pr.sel) {
      if (this.sameSel(pr.sel, this.sel)) {
        // second tap on the selected item deselects it (equip / sell / stash use the buttons, a drag, or tap-then-slot)
        this.sel = null;
        return;
      }
      // tapping another item while one is selected moves/equips onto it (bag → slot)
      if (this.sel?.src === "bag" && pr.sel.src === "eq") {
        const err = g.equipFromBag(this.sel.uid!, pr.sel.slot);
        if (!err) {
          this.sel = null;
          return;
        }
      }
      this.sel = pr.sel;
      return;
    }
    const cur = this.sel;
    const it = this.selItem();
    if (pr.slot) {
      if (cur && it && cur.src === "bag") {
        const err = g.equipFromBag(cur.uid!, pr.slot);
        if (err) this.toast(err);
        else this.sel = null;
      } else if (cur && it && cur.src === "eq") {
        const err = g.swapEquip(cur.slot!, pr.slot);
        if (err) this.toast(err);
        else this.sel = null;
      } else this.sel = null;
      return;
    }
    if (pr.grid === "bag") {
      const el = this.panel.querySelector<HTMLElement>('[data-grid="bag"]')!.getBoundingClientRect();
      const cx = Math.floor((x - el.left) / this.C);
      const cy = Math.floor((y - el.top) / this.C);
      if (cur && it) {
        const { w, h } = sizeOf(it);
        const tx = Math.max(0, Math.min(GRID_W - w, cx));
        const ty = Math.max(0, Math.min(GRID_H - h, cy));
        if (cur.src === "bag") {
          if (!g.moveInBag(cur.uid!, tx, ty)) this.toast("It doesn't fit there");
        } else if (cur.src === "stash") {
          const err = g.fromStash(cur.uid!, tx, ty);
          if (err) this.toast(err);
          else this.sel = { src: "bag", uid: cur.uid };
        } else if (cur.src === "eq") {
          const err = g.unequip(cur.slot!, tx, ty);
          if (err) this.toast(err);
          else this.sel = null;
        } else {
          const err = cur.src === "buyback" ? g.buyBack(cur.uid!) : g.buy(cur.uid!);
          if (err) this.toast(err);
          else if (cur.src === "buyback") this.sel = null;
        }
      }
      return;
    }
    if (pr.grid === "stash") {
      const el = this.panel.querySelector<HTMLElement>('[data-grid="stash"]')!.getBoundingClientRect();
      if (cur && it && (cur.src === "bag" || cur.src === "stash")) {
        const { w, h } = sizeOf(it);
        const tx = Math.max(0, Math.min(STASH_W - w, Math.floor((x - el.left) / this.C)));
        const ty = Math.max(0, Math.min(STASH_H - h, Math.floor((y - el.top) / this.C)));
        if (cur.src === "stash") {
          if (!g.moveInStash(cur.uid!, tx, ty)) this.toast("It doesn't fit there");
        } else {
          const err = g.toStash(cur.uid!, tx, ty);
          if (err) this.toast(err);
          else this.sel = { src: "stash", uid: cur.uid };
        }
      }
      return;
    }
    if (pr.grid === "vendor" && cur?.src === "bag" && it) {
      const price = g.sell(cur.uid!);
      if (price) this.toast(`Sold ${itemName(it)} for ${price} gold`);
      this.sel = null;
      return;
    }
    this.sel = null;
  }

  // ------------------------------------------------------------ v1.74: The Pit (level picker) and Difficulty (torments)
  private pitSel = 1;

  private pitHtml(): string {
    const g = this.game();
    const unlocked = g.pitUnlocked();
    const cleared = g.pitCleared();
    this.pitSel = Math.max(1, Math.min(unlocked, this.pitSel || unlocked));
    const sel = this.pitSel;
    const from = Math.max(1, Math.min(sel - 4, unlocked - 8));
    const to = Math.max(unlocked, from + 8) + 1;
    const cells: string[] = [];
    for (let n = from; n <= to; n++) {
      const open = n <= unlocked;
      const st = n <= cleared ? "cleared" : open ? "open" : "locked";
      cells.push('<button type="button" class="pitcell ' + st + (n === sel ? " sel" : "") + '" data-act="pit-sel" data-n="' + n + '"' + (open ? "" : " disabled") + '><b>' + n + "</b><small>" + (st === "cleared" ? "✓ cleared" : st === "open" ? (n === unlocked && n > 1 ? "new" : "open") : "🔒") + "</small></button>");
    }
    const band = DIFF.pitBandName(sel);
    const left = '<div class="kfcol pit-l">' + this.kitHead("The Pit", "⟁", '<span class="br-hint">cleared: ' + cleared + " · highest open: " + unlocked + "</span>") +
      '<div class="kfbody pit-lbody">' +
      '<div class="pit-grid">' + cells.join("") + "</div>" +
      '<div class="pit-nav"><button type="button" class="gbtn dim" data-act="pit-page" data-d="-9"' + (from <= 1 ? " disabled" : "") + ">‹ Lower</button>" +
      '<button type="button" class="gbtn dim" data-act="pit-jump">Highest open (' + unlocked + ')</button>' +
      '<button type="button" class="gbtn dim" data-act="pit-page" data-d="9"' + (to >= unlocked + 1 ? " disabled" : "") + ">Higher ›</button></div>" +
      '<div class="pit-note">Each pit level is one run of ' + DIFF.PIT_STAGES + ' floors. Beat the boss on floor ' + DIFF.PIT_STAGES + ' to clear it and unlock the next level. Only that final boss drops items.</div>' +
      "</div></div>";
    const tor = g.tormentSel();
    const right = '<div class="kfcol pit-r">' + this.kitHead("Pit level " + sel, "", '<span class="br-hint">' + band + "</span>") +
      '<div class="kfbody pit-rbody">' +
      '<div class="pit-big">' + sel + "</div>" +
      '<div class="pit-band">' + band + "</div>" +
      '<div class="pit-rows">' +
      "<div><span>Run</span><b>" + DIFF.PIT_STAGES + " floors, boss at the bottom</b></div>" +
      "<div><span>Monster level</span><b>" + (67 + sel - 1) + "</b></div>" +
      "<div><span>Status</span><b>" + (sel <= cleared ? "Cleared" : "Not cleared yet") + "</b></div>" +
      "<div><span>Difficulty setting</span><b>Does not apply in the Pit</b></div>" +
      "</div>" +
      '<div class="pit-tor">Pit levels 1–5 play at Torment I strength and up, five levels per torment. Your difficulty (' + DIFF.tormentName(tor) + ") is for the acts.</div>" +
      '<button type="button" class="gbtn hot pit-go" data-act="pit-go">Enter Pit level ' + sel + "</button>" +
      "</div></div>";
    return '<div class="pitwrap">' + left + right + "</div>";
  }

  private diffHtml(): string {
    const g = this.game();
    const cur = g.tormentSel();
    const maxT = g.tormentUnlockedMax();
    const rows: string[] = [];
    for (let t = 0; t <= DIFF.TORMENT_MAX; t++) {
      const d = DIFF.tormentDef(t);
      const un = t <= maxT;
      rows.push('<button type="button" class="torrow t' + t + (t === cur ? " sel" : "") + (un ? "" : " locked") + '" data-act="tor-set" data-t="' + t + '"' + (un ? "" : " disabled") + ">" +
        '<span class="torname">' + DIFF.tormentName(t) + (t === cur ? " <small>(current)</small>" : "") + "</span>" +
        (un
          ? '<span class="torstat">Monster life ×' + d.hp + "</span><span class=\"torstat\">Damage ×" + d.dmg + "</span><span class=\"torstat\">XP ×" + d.xp + "</span><span class=\"torstat\">Gold ×" + d.gold + "</span><span class=\"torstat\">Magic find +" + d.mf + "</span>"
          : '<span class="torlock">🔒 ' + DIFF.tormentLockText(t) + "</span>") +
        "</button>");
    }
    return '<div class="diffwrap"><div class="kfcol diff-l">' + this.kitHead("Difficulty", "☠", '<span class="br-hint">current: ' + DIFF.tormentName(cur) + "</span>") +
      '<div class="kfbody diff-body"><div class="torlist">' + rows.join("") + "</div>" +
      '<div class="pit-note">Difficulty applies to the acts and the Sanctum, not to the Pit: pit levels are their own ladder. Higher torments unlock by clearing pit levels. Change it here in Ember Camp.</div>' +
      (g.pitOpen() ? "" : '<div class="pit-note warn">Torment I opens when you beat Kharos in the Sanctum of the Four.</div>') +
      "</div></div></div>";
  }

  private pitDiffAct(act: string, el: HTMLElement) {
    const g = this.game();
    if (act === "pit-sel") this.pitSel = Number(el.dataset.n) || 1;
    else if (act === "pit-page") this.pitSel = Math.max(1, Math.min(g.pitUnlocked(), this.pitSel + (Number(el.dataset.d) || 0)));
    else if (act === "pit-jump") this.pitSel = g.pitUnlocked();
    else if (act === "pit-go") {
      if (g.enterTower(this.pitSel)) this.close();
      return;
    } else if (act === "tor-set") g.setTorment(Number(el.dataset.t) || 0);
    this.renderPanel();
  }


  // ------------------------------------------------------------ v1.74 Brann: sockets and gems
  private gemIcon(t: GEMS.GemType): string {
    return '<i class="gemic" style="--gc:' + GEMS.GEM_COLOR[t] + '"></i>';
  }
  private gemTotalCount(): number {
    return Object.values(this.game().gems).reduce((a, n) => a + n, 0);
  }
  private brSockCard(it: Item): string {
    const n = GEMS.socketsOf(it);
    const max = GEMS.maxSockets(it.baseId);
    const filled = GEMS.socketGems(it).filter((x) => x).length;
    return (
      '<div class="br-card' + (max ? "" : " dim") + '" data-act="br-sub" data-v="sock">' +
      '<div class="br-ch"><b>Sockets &amp; Gems</b><span>' + (max ? n + "/" + max + " SOCKETS" : "NO SOCKETS") + "</span></div>" +
      '<div class="br-cd">Add a socket, put gems in (free) or take them out (gold). ' + (n ? filled + " filled." : "") + "</div>" +
      '<div class="br-crow br-sockrow">' + (n ? GEMS.socketGems(it).map((gk) => { const pg = gk ? GEMS.parseGem(gk) : null; return pg ? this.gemIcon(pg.t) : '<i class="br-sockempty">◇</i>'; }).join("") : '<small>No sockets yet</small>') + "</div>" +
      (max && n < max ? '<div class="br-cost"><span class="br-gold"><i class="br-coin"></i>' + GEMS.addSocketCost(it).toLocaleString() + " gold to add one</span></div>" : '<div class="br-cost"><span>' + (max ? "All sockets added" : "This item can't have sockets") + "</span></div>") +
      "</div>"
    );
  }
  private brGemsCard(): string {
    return (
      '<div class="br-card" data-act="br-sub" data-v="gems">' +
      '<div class="br-ch"><b>Combine Gems</b><span>' + this.gemTotalCount() + " GEMS</span></div>" +
      '<div class="br-cd">' + GEMS.COMBINE_N + " gems of one kind and quality make 1 of the next quality.</div>" +
      '<div class="br-crow br-sockrow">' + GEMS.GEM_TYPES.map((t) => this.gemIcon(t)).join("") + "</div>" +
      '<div class="br-cost"><span>Chipped → Normal → Flawless → Perfect</span></div>' +
      "</div>"
    );
  }

  private brSockHtml(it: Item): string {
    const g = this.game();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    const kind = GEMS.gemSlotKind(it.baseId);
    const gs = GEMS.socketGems(it);
    const aq = g.addSocketQuote(it);
    const sockRows = gs.length
      ? gs.map((gk, i) => {
          const pg = gk ? GEMS.parseGem(gk) : null;
          if (!pg || !kind) return '<div class="sk-row empty"><span class="br-sockempty">◇</span><span>Empty socket</span></div>';
          const uq = g.unsocketQuote(it, i);
          return '<div class="sk-row"><span>' + this.gemIcon(pg.t) + "</span><span><b>" + esc(GEMS.gemName(pg.t, pg.q)) + "</b><small>" + esc(GEMS.gemBonusText(kind, pg.t, pg.q, res)) + "</small></span>" +
            '<button type="button" class="gbtn dim sk-un" data-act="br-unsocket" data-i="' + i + '"' + (uq.ok ? "" : " disabled") + ">Remove<small>" + uq.cost.toLocaleString() + " gold</small></button></div>";
        }).join("")
      : '<div class="sk-row empty"><span>No sockets yet. Add one below.</span></div>';
    const emptyN = gs.filter((x) => !x).length;
    const gemRows = GEMS.GEM_TYPES.map((t) => {
      const cells = [0, 1, 2, 3].map((q) => {
        const k = GEMS.gemKey(t, q);
        const n = g.gemCount(k);
        const ok = n > 0 && emptyN > 0;
        return '<button type="button" class="sk-gem' + (ok ? "" : " off") + '" data-act="br-socket" data-g="' + k + '"' + (ok ? "" : " disabled") + ">" + this.gemIcon(t) + "<small>" + (GEMS.tierName(q) || "Normal") + "</small><b>" + n + "</b></button>";
      }).join("");
      const bonus = kind ? GEMS.gemBonusText(kind, t, 0, res).replace(/^\+?\d+%? /, "") : "";
      return '<div class="sk-grow"><span class="sk-gname">' + GEMS.GEM_NAME[t] + "<small>" + esc(bonus) + "</small></span>" + cells + "</div>";
    }).join("");
    const addBtn = aq.max === 0 ? "" : '<button type="button" class="gbtn hot sk-add" data-act="br-addsock"' + (aq.ok ? "" : " disabled") + ">Add a socket (" + aq.n + "/" + aq.max + ")<small>" + aq.cost.toLocaleString() + " gold</small></button>";
    const body =
      '<div class="br-subview sk-view">' +
      '<div class="br-svh"><b>Sockets &amp; Gems</b><span>Socketing is free · removing a gem costs gold</span></div>' +
      '<div class="sk-cols"><div class="sk-left"><div class="sk-h">Sockets</div>' + sockRows + addBtn + (aq.why && aq.n < aq.max && aq.max ? '<div class="br-why">' + esc(aq.why) + "</div>" : "") +
      "</div>" +
      '<div class="sk-right"><div class="sk-h">Your gems · tap one to socket it' + (emptyN ? "" : " (no empty socket)") + "</div>" + gemRows + "</div></div>" +
      '<div class="br-svfoot"><button type="button" class="gbtn dim" data-act="br-work">← Back to crafting</button><button type="button" class="gbtn dim" data-act="br-sub" data-v="gems">Combine gems →</button></div>' +
      "</div>";
    return this.brWorkLeft(it, false) + '<div class="kfcol br-work-r">' + this.kitHead("Sockets & Gems", "💎", this.brMatsStrip()) + '<div class="kfbody br-wlbody sk-body">' + body + "</div></div>";
  }

  private brGemsHtml(it: Item | null): string {
    const g = this.game();
    const rows = GEMS.GEM_TYPES.map((t) => {
      const cells = [0, 1, 2, 3].map((q) => {
        const n = g.gemCount(GEMS.gemKey(t, q));
        const can = q < GEMS.GEM_TIER_MAX && n >= GEMS.COMBINE_N;
        return '<div class="gm-cell' + (n ? "" : " zero") + '"><span>' + this.gemIcon(t) + "<small>" + (GEMS.tierName(q) || "Normal") + "</small><b>" + n + "</b></span>" +
          (q < GEMS.GEM_TIER_MAX ? '<button type="button" class="gm-comb" data-act="br-combine" data-t="' + t + '" data-q="' + q + '"' + (can ? "" : " disabled") + ">Combine " + GEMS.COMBINE_N + " →</button>" : '<span class="gm-top">top</span>') + "</div>";
      }).join("");
      return '<div class="gm-row"><span class="sk-gname">' + GEMS.GEM_NAME[t] + "</span>" + cells + "</div>";
    }).join("");
    const useItem = !!it && !this.gemsFromPick;
    const back = useItem ? '<button type="button" class="gbtn dim" data-act="br-work">← Back to crafting</button>' : '<button type="button" class="gbtn dim" data-act="br-pick">← Back</button>';
    const body = '<div class="br-subview gm-view"><div class="br-svh"><b>Combine Gems</b><span>' + GEMS.COMBINE_N + " of a kind and quality → 1 of the next quality · free</span></div><div class=\"gm-list\">" + rows + "</div>" +
      '<div class="br-svfoot">' + back + "</div></div>";
    const left = useItem ? this.brWorkLeft(it!, false) : '<div class="kfcol br-work-l">' + this.kitHead("Gems", "💎") + '<div class="kfbody br-wlbody"><p class="gm-help">Gems drop from monsters and fly to you like crafting materials. They are kept in Brann\'s stores and take no backpack space.</p><p class="gm-help">A gem\'s bonus depends on the item it goes into.</p>' +
      (["weapon", "armor", "jewel"] as GEMS.GemSlotKind[]).map((k) => '<div class="gm-tbl"><b>' + GEMS.gemSlotLabel[k] + "</b>" + GEMS.GEM_TYPES.map((t) => "<span>" + this.gemIcon(t) + " " + esc(GEMS.gemBonusText(k, t, 3).replace(/^\+?\d+%? /, "")) + "</span>").join("") + "</div>").join("") +
      "</div></div>";
    return left + '<div class="kfcol br-work-r">' + this.kitHead("Combine Gems", "💎", this.brMatsStrip()) + '<div class="kfbody br-wlbody gm-body">' + body + "</div></div>";
  }

  // ------------------------------------------------------------ v1.73: Unified Brann the Runesmith (crafting)
  private craftAt: { uid?: number; slot?: EquipSlot } | null = null;
  private craftView: "pick" | "workshop" | "add" | "temper" | "enchant" | "mw" | "rolls" | "sock" | "gems" = "pick";
  /** v1.74: Combine Gems opened from Brann's pick screen (back goes to pick) */
  private gemsFromPick = false;
  private craftRollsMode: CUBE.RollMode = "temper";
  private craftRollsBack: "workshop" | "add" | "temper" | "enchant" = "workshop";
  private craftCat: CubeCat = "off";
  private craftLine: string | null = null;
  private craftMsg = "";

  private brItem(): Item | null {
    return this.craftAt ? this.game().craftItem(this.craftAt) : null;
  }

  /** compact gold + Cinder / Soulglass / Pyre Core strip for Brann's headers */
  private brMatsStrip(): string {
    const g = this.game();
    const funds = g.respecFunds();
    return (
      '<div class="br-mats">' +
      '<span class="br-gold"><i class="br-coin"></i>' + funds.toLocaleString() + "</span>" +
      '<span><i class="br-gem cin"></i>' + g.mats.c.toLocaleString() + "</span>" +
      '<span><i class="br-gem sgl"></i>' + g.mats.s.toLocaleString() + "</span>" +
      '<span><i class="br-gem pyr"></i>' + g.mats.p.toLocaleString() + "</span>" +
      "</div>"
    );
  }

  private brCatChip(c: CubeCat | null): string {
    if (!c) return '<span class="br-chip old">OLD</span>';
    const cls = c === "off" ? "o" : c === "def" ? "d" : "u";
    return '<span class="br-chip ' + cls + '">' + CUBE.CUBE_CAT_TAG[c] + "</span>";
  }

  private brPips(it: Item, showAffix = true): string {
    const ac = affixCount(it);
    const tu = CUBE.tempersUsed(it);
    const eu = CUBE.enchantsUsed(it);
    const rk = CUBE.mwRank(it);
    const dms = (n: number, max: number) => Array.from({ length: max }, (_, i) => '<i class="br-dm' + (i < n ? " on" : "") + '"></i>').join("");
    return (
      '<div class="br-pips">' +
      (showAffix ? "<span>Affixes <b>" + ac + "/" + MAX_AFFIXES + "</b></span>" : "") +
      "<span>Tempers" + dms(tu, CUBE.TEMPER_MAX) + "</span>" +
      "<span>Enchants" + dms(eu, CUBE.ENCHANT_MAX) + "</span>" +
      "<span>Rank <b>" + rk + "/" + CUBE.MW_MAX + "</b></span>" +
      "</div>"
    );
  }

  private brLinesHtml(it: Item, showEmpty = true): string {
    const g = this.game();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    const rows = CUBE.cubeLines(it).map((ln) => {
      const txt = ln.mods.map((m) => esc(modText(m, res))).join(" / ");
      const tag = ln.kind === "tempered" ? "<small>tempered</small>" : ln.locked ? "<small>locked</small>" : "";
      return '<div class="br-ln' + (ln.kind === "tempered" ? " tmp" : "") + '">' + this.brCatChip(ln.cat) + "<span>" + txt + "</span>" + tag + "</div>";
    });
    const ns = GEMS.socketsOf(it);
    if (ns > 0) {
      const gs = GEMS.socketGems(it);
      const kind = GEMS.gemSlotKind(it.baseId);
      rows.push('<div class="br-socks">' + gs.map((gk) => {
        const pg = gk ? GEMS.parseGem(gk) : null;
        if (!pg || !kind) return '<span class="br-sock empty" title="Empty socket">◇</span>';
        return '<span class="br-sock" title="' + esc(GEMS.gemName(pg.t, pg.q)) + '"><i class="gemic" style="--gc:' + GEMS.GEM_COLOR[pg.t] + '"></i>' + esc(GEMS.gemName(pg.t, pg.q)) + ": " + esc(GEMS.gemBonusText(kind, pg.t, pg.q, res)) + "</span>";
      }).join("") + "</div>");
    }
    const empty = MAX_AFFIXES - affixCount(it);
    if (showEmpty && empty > 0 && !CUBE.cubeBlock(it)) {
      rows.push('<div class="br-ln empty"><span class="br-chip emp">+</span><span>' + empty + " empty affix slot" + (empty > 1 ? "s" : "") + "</span></div>");
    }
    return rows.join("") || '<div class="br-ln empty"><span>No affixes yet</span></div>';
  }

  private brBaseStats(it: Item): string {
    const b = BASE_BY_ID[it.baseId];
    if (!b) return "";
    const dmg = itemDamage(it);
    if (dmg) {
      const bd = baseDamage(b, ilvlOf(it));
      const blue = !!bd && (dmg[0] !== bd[0] || dmg[1] !== bd[1]);
      const label = b.hands === 2 ? "Two-Hand Damage:" : "One-Hand Damage:";
      return '<div class="br-base">' + label + ' <b class="' + (blue ? "mod" : "") + '">' + dmg[0] + " to " + dmg[1] + "</b></div>";
    }
    const def = itemDefense(it);
    if (def) {
      const blue = def !== baseDefense(b, ilvlOf(it));
      return '<div class="br-base">Defense: <b class="' + (blue ? "mod" : "") + '">' + def + "</b></div>";
    }
    return "";
  }

  private brCostPills(c: CUBE.CubeCost): string {
    const parts: string[] = [];
    if (c.p) parts.push('<span><i class="br-gem pyr"></i>' + c.p + " Pyre Core" + (c.p > 1 ? "s" : "") + "</span>");
    if (c.s) parts.push('<span><i class="br-gem sgl"></i>' + c.s + " Soulglass</span>");
    if (c.c) parts.push('<span><i class="br-gem cin"></i>' + c.c + " Cinder</span>");
    if (c.gold) parts.push('<span class="br-gold"><i class="br-coin"></i>' + c.gold.toLocaleString() + " gold</span>");
    return '<div class="br-cost">' + parts.join("") + "</div>";
  }

  private brItemHead(it: Item, showBaseStats: boolean, showAffixCount: boolean): string {
    const b = BASE_BY_ID[it.baseId];
    const q = qualityOf(it);
    const ac = affixCount(it);
    const k = Math.min(46 / (b.w * 24), 56 / (b.h * 24), 1.4);
    const iw = Math.round(b.w * 24 * k);
    const ih = Math.round(b.h * 24 * k);
    return (
      '<div class="br-ihead">' +
      '<div class="br-ibox q-' + q + '"><img src="' + itemIconUrl(it) + '" alt="" style="width:' + iw + "px;height:" + ih + 'px" draggable="false"/></div>' +
      '<div class="br-imeta">' +
      '<div class="br-nm q-' + q + '">' + esc(itemName(it)) + "</div>" +
      (q === "rare" ? '<div class="br-bname">' + esc(b.name) + "</div>" : "") +
      '<div class="br-sub">' + QUALITY_LABEL[q] + " · Item level " + ilvlOf(it) + (showAffixCount ? " · " + ac + "/" + MAX_AFFIXES + " affixes" : "") + "</div>" +
      (showBaseStats ? this.brBaseStats(it) : "") +
      "</div></div>"
    );
  }

  /** Screen 1: Opening Brann — paperdoll + backpack on left, selected item preview on right */
  private brPickHtml(): string {
    const g = this.game();
    const it = this.brItem();
    const head = this.kitHead("Brann the Runesmith", "🔨", this.setTabs() + this.brMatsStrip());
    const left =
      '<div class="kititems kcol br-pick-l"><div class="kitspan">' + head + '</div><div class="kitrow">' +
      this.dollHtml() + '<div class="bagwrap"><div class="dnd">' + this.bagGrid() + "</div></div></div></div>";

    let rightBody: string;
    if (!it) {
      rightBody =
        '<div class="br-empty">' +
        "<p><b>Tap any piece of gear</b> on the left — worn or in your backpack — to craft and modify it.</p>" +
        "<p>Brann handles <b>Add Affix</b>, <b>Temper</b>, <b>Enchant</b> and <b>Masterwork</b> in one place, using your gold and shared crafting materials. He also adds <b>sockets</b> and sets <b>gems</b>.</p>" +
        '<button type="button" class="gbtn dim br-gempick" data-act="br-gems-pick">💎 Combine gems (' + this.gemTotalCount() + ')</button>' +
        "</div>";
    } else {
      const blk = CUBE.cubeBlock(it);
      const aq = g.craftQuote(it);
      const tLeft = CUBE.TEMPER_MAX - CUBE.tempersUsed(it);
      const eLeft = CUBE.ENCHANT_MAX - CUBE.enchantsUsed(it);
      const rk = CUBE.mwRank(it);
      const addSum = aq.count >= MAX_AFFIXES ? "full" : aq.cost.toLocaleString() + " gold";
      const encSum = it.cube?.pend ? "pending!" : eLeft + " left";
      rightBody =
        this.brItemHead(it, false, true) +
        '<div class="br-lines">' + this.brLinesHtml(it, true) + "</div>" +
        (blk
          ? '<div class="br-why bad">' + esc(blk) + "</div>"
          : this.brPips(it, true) +
            '<div class="br-sum">' +
            '<div class="br-st"><span>Add Affix</span><small>' + addSum + "</small></div>" +
            '<div class="br-st"><span>Temper</span><small>' + tLeft + " left</small></div>" +
            '<div class="br-st"><span>Enchant</span><small>' + encSum + "</small></div>" +
            '<div class="br-st"><span>Masterwork</span><small>rank ' + rk + "/" + CUBE.MW_MAX + "</small></div>" +
            "</div>") +
        '<button class="gbtn hot br-go" data-act="br-open"' + (blk ? " disabled" : "") + ">Craft this item →</button>";
    }
    const right = '<div class="kfcol br-pick-r">' + this.kitHead("Selected item", "", '<span class="br-hint">tap any gear to pick it</span>') + '<div class="kfbody br-pbody">' + rightBody + "</div></div>";
    return left + right;
  }

  /** Left column shared by Screen 2 (Workshop) and Screen 3 (Possible Rolls) */
  private brWorkLeft(it: Item, forRolls: boolean): string {
    const msg = !forRolls && this.craftMsg ? '<div class="br-msg">' + this.craftMsg + "</div>" : "";
    const note = forRolls ? '<div class="br-note">Lines already on the item can&#39;t roll again, so they show muted in every list.</div>' : "";
    const btn = forRolls
      ? '<button class="gbtn dim br-back" data-act="br-rolls-back">← Back to crafting</button>'
      : '<button class="gbtn dim br-back" data-act="br-pick">← Pick another item</button>';
    return (
      '<div class="kfcol br-work-l">' +
      this.kitHead("Working on", "🔨") +
      '<div class="kfbody br-wlbody">' +
      this.brItemHead(it, !forRolls, false) +
      '<div class="br-lines">' + this.brLinesHtml(it, !forRolls) + "</div>" +
      this.brPips(it, !forRolls) +
      msg + note + btn +
      "</div></div>"
    );
  }

  /** Pending Enchant keep-or-revert panel inside the workshop */
  private brPendingHtml(it: Item): string {
    const g = this.game();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    const pd = it.cube!.pend!;
    const rows = (mods: Mod[]) => mods.map((m) => esc(modText(m, res))).join(" / ");
    return (
      '<div class="br-subview">' +
      '<div class="br-svh"><b>Enchant rolled — Keep or Revert</b><span>Other crafts wait until you choose</span></div>' +
      '<div class="br-pend">' +
      '<div class="br-pbox old"><small>Old line</small><b>' + rows(pd.oldMods) + "</b></div>" +
      '<div class="br-pbox nu"><small>New line</small><b>' + rows(pd.nuMods) + "</b></div>" +
      "</div>" +
      '<div class="br-svfoot">' +
      '<button class="gbtn dim" data-act="br-revert">Revert to old</button>' +
      '<button class="gbtn hot" data-act="br-keep">Keep new line</button>' +
      "</div></div>"
    );
  }

  /** Screen 2: Item Workshop — 2x2 action grid or inline sub-view */
  private brWorkshopHtml(it: Item): string {
    const g = this.game();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    let body: string;

    if (it.cube?.pend) {
      body = this.brPendingHtml(it);
    } else if (this.craftView === "workshop") {
      const aq = g.craftQuote(it);
      const tq = g.temperQuote(it, null);
      const eq = g.enchantQuote(it, null);
      const mq = g.mwQuote(it);
      const addRolls = CUBE.possibleRolls(it, "add", { cls: g.player.cls, res });
      const tLeft = CUBE.TEMPER_MAX - CUBE.tempersUsed(it);
      const eLeft = CUBE.ENCHANT_MAX - CUBE.enchantsUsed(it);
      const rk = CUBE.mwRank(it);
      const dms = Array.from({ length: CUBE.MW_MAX }, (_, i) => '<i class="br-dm' + (i < rk ? " on" : "") + '"></i>').join("");
      const addStep = aq.count >= MAX_AFFIXES ? "At 4/4 affixes (max)." : QUALITY_LABEL[aq.from] + " (" + aq.count + ") → " + QUALITY_LABEL[aq.to] + " (" + (aq.count + 1) + ").";

      body =
        '<div class="br-grid">' +
        // 1. Add Affix
        '<div class="br-card' + (aq.count >= MAX_AFFIXES ? " dim" : "") + '" data-act="br-sub" data-v="add">' +
        '<div class="br-ch"><b>Add Affix</b><span>' + aq.count + "/" + MAX_AFFIXES + " AFFIXES</span></div>" +
        '<div class="br-cd">Brann adds one random plain affix. ' + addStep + "</div>" +
        '<div class="br-crow"><button type="button" class="br-peek" data-act="br-rolls" data-mode="add" data-back="workshop">◉ See possible rolls · ' + addRolls.can.length + "</button></div>" +
        (aq.count >= MAX_AFFIXES ? '<div class="br-cost"><span>Max plain affixes reached</span></div>' : '<div class="br-cost"><span class="br-gold"><i class="br-coin"></i>' + aq.cost.toLocaleString() + " gold</span></div>") +
        "</div>" +
        // 2. Temper
        '<div class="br-card' + (tLeft <= 0 ? " dim" : "") + '" data-act="br-sub" data-v="temper">' +
        '<div class="br-ch"><b>Temper</b><span>' + tLeft + " LEFT</span></div>" +
        '<div class="br-cd">Add a line from a category you pick. Sits outside the 4 affixes.</div>' +
        '<div class="br-crow">' +
        '<button type="button" class="br-chip o" data-act="br-sub" data-v="temper" data-c="off">OFF</button>' +
        '<button type="button" class="br-chip d" data-act="br-sub" data-v="temper" data-c="def">DEF</button>' +
        '<button type="button" class="br-chip u" data-act="br-sub" data-v="temper" data-c="utl">UTL</button>' +
        '<button type="button" class="br-peek" data-act="br-rolls" data-mode="temper" data-back="workshop">◉ See possible rolls</button>' +
        "</div>" +
        (tLeft <= 0 ? '<div class="br-cost"><span>Both tempers used</span></div>' : this.brCostPills(tq.cost)) +
        "</div>" +
        // 3. Enchant
        '<div class="br-card' + (eLeft <= 0 ? " dim" : "") + '" data-act="br-sub" data-v="enchant">' +
        '<div class="br-ch"><b>Enchant</b><span>' + eLeft + " LEFT</span></div>" +
        '<div class="br-cd">Reroll any line you pick into any affix that fits, then keep or revert. The first enchant locks that row.</div>' +
        '<div class="br-crow"><button type="button" class="br-peek" data-act="br-rolls" data-mode="enchant" data-back="workshop">◉ See possible rolls · all categories</button></div>' +
        (eLeft <= 0 ? '<div class="br-cost"><span>All 3 enchants used</span></div>' : this.brCostPills(eq.cost)) +
        "</div>" +
        // 4. Masterwork
        '<div class="br-card' + (rk >= CUBE.MW_MAX ? " dim" : "") + '" data-act="br-sub" data-v="mw">' +
        '<div class="br-ch"><b>Masterwork</b><span>RANK ' + rk + "/" + CUBE.MW_MAX + "</span></div>" +
        '<div class="br-cd">+4% to every number on the item per rank. Ranks 3–5 can fail; a miss keeps the rank.</div>' +
        '<div class="br-crow br-mwpips">Ranks ' + dms + "</div>" +
        (rk >= CUBE.MW_MAX ? '<div class="br-cost"><span>Top rank reached</span></div>' : this.brCostPills(mq.cost)) +
        "</div>" +
        this.brSockCard(it) +
        this.brGemsCard() +
        "</div>";
    } else if (this.craftView === "add") {
      const aq = g.craftQuote(it);
      const rolls = CUBE.possibleRolls(it, "add", { cls: g.player.cls, res });
      const funds = g.respecFunds();
      body =
        '<div class="br-subview">' +
        '<div class="br-svh"><b>Add Affix · Brann</b><span>' + aq.count + "/" + MAX_AFFIXES + " plain affixes</span></div>" +
        (aq.count < MAX_AFFIXES
          ? '<div class="br-svtxt">Turns this item from <b>' + QUALITY_LABEL[aq.from] + " (" + aq.count + ')</b> into <b class="q-' + aq.to + '">' + QUALITY_LABEL[aq.to] + " (" + (aq.count + 1) + ")</b>. Rolls one random plain affix that fits this item (no Temper-only lines, never a stat it already has).</div>"
          : '<div class="br-svtxt">This item already holds ' + MAX_AFFIXES + " plain affixes, the most Brann can add.</div>") +
        '<div class="br-crow"><button type="button" class="br-peek" data-act="br-rolls" data-mode="add" data-back="add">◉ See possible rolls · ' + rolls.can.length + " can roll</button></div>" +
        (aq.ok ? '<div class="br-svnote">Costs <b>' + aq.cost.toLocaleString() + " gold</b> (carried gold first, then stash; you have " + funds.toLocaleString() + ").</div>" : '<div class="br-why bad">' + esc(aq.why ?? "") + "</div>") +
        '<div class="br-svfoot">' +
        '<button class="gbtn dim" data-act="br-work">Back</button>' +
        '<button class="gbtn hot" data-act="br-do-add"' + (aq.ok ? "" : " disabled") + ">Add Affix<small>" + aq.cost.toLocaleString() + " gold</small></button>" +
        "</div></div>";
    } else if (this.craftView === "temper") {
      const ch = CUBE.temperChoices(it, g.player.cls);
      const tq = g.temperQuote(it, this.craftCat);
      const catBtns = CUBE.CUBE_CATS.map((c) => {
        const n = ch[c].length;
        const on = this.craftCat === c ? " on" : "";
        return '<button type="button" class="br-cb' + on + '" data-act="br-cat" data-c="' + c + '"' + (n ? "" : " disabled") + ">" + this.brCatChip(c) + CUBE.CUBE_CAT_NAME[c] + "<small>" + n + " can roll</small></button>";
      }).join("");
      body =
        '<div class="br-subview">' +
        '<div class="br-svh"><b>Temper · Pick a category</b><span>' + (CUBE.TEMPER_MAX - CUBE.tempersUsed(it)) + " of " + CUBE.TEMPER_MAX + " left</span></div>" +
        '<div class="br-cats">' + catBtns + "</div>" +
        '<div class="br-crow"><button type="button" class="br-peek" data-act="br-rolls" data-mode="temper" data-c="' + this.craftCat + '" data-back="temper">◉ See ' + CUBE.CUBE_CAT_NAME[this.craftCat] + " possible rolls · " + ch[this.craftCat].length + " can roll</button></div>" +
        (tq.ok ? this.brCostPills(tq.cost) : '<div class="br-why bad">' + esc(tq.why ?? "") + "</div>") +
        '<div class="br-svfoot">' +
        '<button class="gbtn dim" data-act="br-work">Back</button>' +
        '<button class="gbtn hot" data-act="br-do-temper"' + (tq.ok ? "" : " disabled") + ">Temper · " + CUBE.CUBE_CAT_NAME[this.craftCat] + "<small>" + CUBE.costText(tq.cost) + "</small></button>" +
        "</div></div>";
    } else if (this.craftView === "enchant") {
      const lines = CUBE.cubeLines(it);
      const list = lines
        .map((ln) => {
          const why = CUBE.enchantLineBlock(it, ln, g.player.cls);
          const on = !why && this.craftLine === ln.id ? " on" : "";
          const txt = ln.mods.map((m) => esc(modText(m, res))).join(" / ");
          return (
            '<button type="button" class="br-lbtn' + on + '" data-act="br-line" data-id="' + esc(ln.id ?? "") + '"' + (why ? " disabled" : "") + ">" +
            this.brCatChip(ln.cat) + "<span>" + txt + "</span>" +
            (why ? "<small>" + esc(why) + "</small>" : ln.locked ? "<small>locked row</small>" : "<small>tap to pick</small>") +
            "</button>"
          );
        })
        .join("");
      const eq = g.enchantQuote(it, this.craftLine);
      body =
        '<div class="br-subview">' +
        '<div class="br-svh"><b>Enchant · Pick a line to reroll</b><span>' + (CUBE.ENCHANT_MAX - CUBE.enchantsUsed(it)) + " of " + CUBE.ENCHANT_MAX + " left</span></div>" +
        '<div class="br-llist">' + (list || '<div class="br-note">No plain lines on this item yet.</div>') + "</div>" +
        '<div class="br-crow"><button type="button" class="br-peek" data-act="br-rolls" data-mode="enchant" data-back="enchant">◉ See possible rolls · all categories</button></div>' +
        (!this.craftLine ? '<div class="br-svnote">Pick a line above. It can roll any affix that fits this item across all categories, then you keep or revert.</div>' : eq.ok ? this.brCostPills(eq.cost) : '<div class="br-why bad">' + esc(eq.why ?? "") + "</div>") +
        '<div class="br-svfoot">' +
        '<button class="gbtn dim" data-act="br-work">Back</button>' +
        '<button class="gbtn hot" data-act="br-do-enchant"' + (this.craftLine && eq.ok ? "" : " disabled") + ">Enchant line<small>" + CUBE.costText(eq.cost) + "</small></button>" +
        "</div></div>";
    } else {
      // mw
      const rk = CUBE.mwRank(it);
      const mq = g.mwQuote(it);
      const next = rk + 1;
      const preview = (it.mods ?? [])
        .map((m) => {
          const cur = esc(modText(m, res));
          if (!CUBE.mwBoosts(m) || rk >= CUBE.MW_MAX) return '<div class="br-mwr"><span>' + cur + "</span><b>unchanged</b></div>";
          const nv = CUBE.mwValue(m.b ?? m.v, next);
          return '<div class="br-mwr"><span>' + cur + "</span><b>→ " + nv + "</b></div>";
        })
        .join("");
      body =
        '<div class="br-subview">' +
        '<div class="br-svh"><b>Masterwork · Rank ' + rk + " → " + Math.min(CUBE.MW_MAX, next) + "</b><span>" + Math.round(mq.chance * 100) + "% success chance</span></div>" +
        '<div class="br-mwlist">' + (preview || '<div class="br-note">No lines to raise yet.</div>') + "</div>" +
        (mq.ok ? this.brCostPills(mq.cost) : '<div class="br-why bad">' + esc(mq.why ?? "") + "</div>") +
        '<div class="br-svfoot">' +
        '<button class="gbtn dim" data-act="br-work">Back</button>' +
        '<button class="gbtn hot" data-act="br-do-mw"' + (mq.ok ? "" : " disabled") + ">Masterwork to Rank " + Math.min(CUBE.MW_MAX, next) + "<small>" + CUBE.costText(mq.cost) + "</small></button>" +
        "</div></div>";
    }

    const right = '<div class="kfcol br-work-r">' + this.kitHead("Craft & modify", "⚒", this.brMatsStrip()) + '<div class="kfbody br-wrbody">' + body + "</div></div>";
    return this.brWorkLeft(it, false) + right;
  }

  /** Screen 3: Live Possible Rolls */
  private brRollsHtml(it: Item): string {
    const g = this.game();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    const mode = this.craftRollsMode;
    const tabs: [CUBE.RollMode, string][] = [
      ["temper", "Temper · adds a line"],
      ["enchant", "Enchant · rerolls a line"],
      ["add", "Add Affix · Brann"],
    ];
    const modeTabs =
      '<div class="br-rtabs">' +
      tabs.map(([m, lbl]) => '<button type="button" class="br-rtab' + (mode === m ? " on" : "") + '" data-act="br-rolls-mode" data-mode="' + m + '">' + lbl + "</button>").join("") +
      "</div>";

    let catRow = "";
    if (mode === "temper") {
      const ch = CUBE.temperChoices(it, g.player.cls);
      catRow =
        '<div class="br-cats">' +
        CUBE.CUBE_CATS.map((c) => '<button type="button" class="br-cb' + (this.craftCat === c ? " on" : "") + '" data-act="br-cat" data-c="' + c + '">' + this.brCatChip(c) + CUBE.CUBE_CAT_NAME[c] + "<small>" + ch[c].length + " can roll</small></button>").join("") +
        "</div>";
    }

    const rOpts = CUBE.possibleRolls(it, mode, {
      cat: mode === "temper" ? this.craftCat : undefined,
      cls: g.player.cls,
      res,
      replaceId: mode === "enchant" && this.craftLine ? this.craftLine : undefined,
    });

    const canRows =
      rOpts.can
        .map((o) => '<div class="br-rw">' + this.brCatChip(o.cat) + '<span class="br-rlbl">' + esc(o.label) + '</span><span class="br-rg">' + esc(o.range) + "</span></div>")
        .join("") || '<div class="br-rw empty"><span>Nothing left can roll here.</span></div>';

    const wontRows =
      rOpts.wont
        .map((o) => '<div class="br-rw had">' + this.brCatChip(o.cat) + '<span class="br-rlbl">' + esc(o.label) + '</span><span class="br-hadt">' + esc(o.why ?? "already on item") + "</span></div>")
        .join("") || '<div class="br-rw empty"><span>None covered yet.</span></div>';

    const canHead = (mode === "temper" ? this.brCatChip(this.craftCat) : "") + "<b>Can roll · " + rOpts.can.length + '</b><span class="br-lh-r">' + (mode === "add" ? "tier-weighted" : "equal chance") + "</span>";
    const wontHead = "<b>Won't roll · " + rOpts.wont.length + '</b><span class="br-lh-r">already covered</span>';

    // Direct action CTA in footer
    let cta: string;
    if (mode === "temper") {
      const tq = g.temperQuote(it, this.craftCat);
      cta = '<button class="gbtn hot br-rcta" data-act="br-do-temper"' + (tq.ok ? "" : " disabled") + ">Temper · " + CUBE.CUBE_CAT_NAME[this.craftCat] + "<small>" + CUBE.costText(tq.cost) + "</small></button>";
    } else if (mode === "enchant") {
      const eq = g.enchantQuote(it, this.craftLine);
      if (this.craftLine && eq.ok) {
        cta = '<button class="gbtn hot br-rcta" data-act="br-do-enchant">Enchant line<small>' + CUBE.costText(eq.cost) + "</small></button>";
      } else {
        cta = '<button class="gbtn hot br-rcta" data-act="br-sub" data-v="enchant"' + (CUBE.enchantBlock(it) ? " disabled" : "") + ">Pick a line to Enchant →<small>" + CUBE.costText(eq.cost) + "</small></button>";
      }
    } else {
      const aq = g.craftQuote(it);
      cta = '<button class="gbtn hot br-rcta" data-act="br-do-add"' + (aq.ok ? "" : " disabled") + ">Add Affix<small>" + aq.cost.toLocaleString() + " gold</small></button>";
    }

    const right =
      '<div class="kfcol br-work-r">' +
      this.kitHead("Possible rolls", "", this.brMatsStrip()) +
      '<div class="kfbody br-rbody">' +
      modeTabs +
      catRow +
      '<div class="br-rlist"><div class="br-rgroups">' +
      '<div class="br-rgrp"><div class="br-rlh">' + canHead + "</div>" + canRows + "</div>" +
      '<div class="br-rgrp muted"><div class="br-rlh">' + wontHead + "</div>" + wontRows + "</div>" +
      "</div></div>" +
      '<div class="br-rfoot">' +
      '<div class="br-rsame"><b>Enchant</b> and <b>Add Affix</b> use this same live list. Enchant shows every category together; Add Affix leaves out Temper-only lines.</div>' +
      '<button class="gbtn dim br-rback" data-act="br-rolls-back">Back</button>' +
      cta +
      "</div></div></div>";

    return this.brWorkLeft(it, true) + right;
  }

  private craftHtml(): string {
    if (this.craftView === "gems" && this.gemsFromPick) return this.brGemsHtml(null);
    const it = this.brItem();
    if (!it || CUBE.cubeBlock(it)) this.craftView = "pick";
    if (this.craftView === "pick") return this.brPickHtml();
    if (this.craftView === "rolls") return this.brRollsHtml(it!);
    if (this.craftView === "sock") return this.brSockHtml(it!);
    if (this.craftView === "gems") return this.brGemsHtml(it!);
    return this.brWorkshopHtml(it!);
  }

  private craftAct(act: string, el: HTMLElement) {
    const g = this.game();
    const it = this.brItem();
    const res = g.hasResourceBar() ? g.resourceName() : undefined;
    const rows = (mods: Mod[] | undefined) => (mods ?? []).map((m) => esc(modText(m, res))).join(", ");
    switch (act) {
      case "br-open":
        if (it && !CUBE.cubeBlock(it)) {
          this.craftView = "workshop";
          this.craftMsg = "";
        }
        return;
      case "br-pick":
        this.craftView = "pick";
        this.gemsFromPick = false;
        this.craftMsg = "";
        return;
      case "br-work":
        this.craftView = "workshop";
        return;
      case "br-rolls-back":
        this.craftView = this.craftRollsBack;
        return;
      case "br-sub": {
        if (!it) return;
        const v = (el.dataset.v as typeof this.craftView) ?? "workshop";
        this.craftView = v;
        this.craftMsg = "";
        if (v === "temper") {
          if (el.dataset.c) this.craftCat = el.dataset.c as CubeCat;
          else {
            const ch = CUBE.temperChoices(it, g.player.cls);
            this.craftCat = CUBE.CUBE_CATS.find((c) => ch[c].length > 0) ?? "off";
          }
        } else if (v === "enchant") {
          const lines = CUBE.cubeLines(it);
          const open = lines.filter((l) => !CUBE.enchantLineBlock(it, l, g.player.cls));
          this.craftLine = it.cube?.lock && open.some((l) => l.id === it.cube?.lock) ? it.cube.lock : open.length === 1 ? open[0].id : null;
        }
        return;
      }
      case "br-rolls": {
        if (!it) return;
        this.craftRollsMode = (el.dataset.mode as CUBE.RollMode) ?? "temper";
        this.craftRollsBack = (el.dataset.back as typeof this.craftRollsBack) ?? "workshop";
        if (el.dataset.c) this.craftCat = el.dataset.c as CubeCat;
        else if (this.craftRollsMode === "temper") {
          const ch = CUBE.temperChoices(it, g.player.cls);
          if (!ch[this.craftCat]?.length) this.craftCat = CUBE.CUBE_CATS.find((c) => ch[c].length > 0) ?? "off";
        }
        this.craftView = "rolls";
        return;
      }
      case "br-rolls-mode":
        this.craftRollsMode = (el.dataset.mode as CUBE.RollMode) ?? "temper";
        return;
      case "br-cat":
        this.craftCat = (el.dataset.c as CubeCat) ?? "off";
        return;
      case "br-line":
        this.craftLine = el.dataset.id || null;
        return;
      case "br-do-add": {
        if (!this.craftAt) return;
        const err = g.craft(this.craftAt);
        if (err) this.toast(err);
        else {
          this.craftMsg = "✓ Added: <b>" + rows(g.lastCraft?.added) + "</b>";
          this.craftView = "workshop";
        }
        return;
      }
      case "br-do-temper": {
        if (!this.craftAt) return;
        const r = g.cubeTemper(this.craftAt, this.craftCat);
        if (r.err) this.toast(r.err);
        else {
          this.craftMsg = "⚒ Tempered: <b>" + rows(r.mods) + "</b>";
          this.craftView = "workshop";
        }
        return;
      }
      case "br-do-enchant": {
        if (!this.craftAt || !this.craftLine) return;
        const r = g.cubeEnchant(this.craftAt, this.craftLine);
        if (r.err) this.toast(r.err);
        else {
          this.craftMsg = "";
          this.craftView = "workshop";
        }
        return;
      }
      case "br-keep":
      case "br-revert": {
        if (!this.craftAt) return;
        const pd = it?.cube?.pend;
        const err = g.cubeResolve(this.craftAt, act === "br-keep");
        if (err) this.toast(err);
        else {
          this.craftLine = null;
          this.craftView = "workshop";
          this.craftMsg = act === "br-keep" ? "✦ Kept: <b>" + rows(pd?.nuMods) + "</b>" : "✦ Reverted to: <b>" + rows(pd?.oldMods) + "</b>";
        }
        return;
      }
      case "br-do-mw": {
        if (!this.craftAt || !it) return;
        const r = g.cubeMasterwork(this.craftAt);
        if (r.err) this.toast(r.err);
        else {
          this.craftMsg = r.up ? "★ Masterwork rank " + CUBE.mwRank(it) + "! Every number rose." : "✗ Masterwork failed. Materials spent, rank kept at " + CUBE.mwRank(it) + ".";
          if (CUBE.mwRank(it) >= CUBE.MW_MAX) this.craftView = "workshop";
        }
        return;
      }
      case "br-gems-pick":
        this.gemsFromPick = true;
        this.craftView = "gems";
        return;
      case "br-addsock": {
        if (!it) return;
        const err = g.addSocket(it);
        if (err) this.toast(err);
        else this.craftMsg = "◇ Socket added (" + GEMS.socketsOf(it) + "/" + GEMS.maxSockets(it.baseId) + ")";
        return;
      }
      case "br-socket": {
        if (!it) return;
        const key = el.dataset.g ?? "";
        const err = g.socketGem(it, key);
        if (err) this.toast(err);
        else { const pg = GEMS.parseGem(key)!; this.craftMsg = "◆ Socketed: <b>" + esc(GEMS.gemName(pg.t, pg.q)) + "</b>"; }
        return;
      }
      case "br-unsocket": {
        if (!it) return;
        const i = Number(el.dataset.i) || 0;
        const gk = GEMS.socketGems(it)[i];
        const err = g.unsocketGem(it, i);
        if (err) this.toast(err);
        else { const pg = gk ? GEMS.parseGem(gk) : null; this.craftMsg = "◇ Removed" + (pg ? ": <b>" + esc(GEMS.gemName(pg.t, pg.q)) + "</b>" : "") + " → Brann's stores"; }
        return;
      }
      case "br-combine": {
        const t = el.dataset.t as GEMS.GemType;
        const q = Number(el.dataset.q) || 0;
        const err = g.combineGems(t, q);
        if (err) this.toast(err);
        else this.toast("Combined " + GEMS.COMBINE_N + " " + GEMS.gemName(t, q) + "s into 1 " + GEMS.gemName(t, q + 1));
        return;
      }
    }
  }

  /** v1.48: apply a respec immediately, with no confirm pop-up. Respecs stay free while RESPEC_FREE. */
  private respecDone(err: string | null) {
    if (err) this.toast(err);
    else this.toast(RESPEC_FREE ? "Point removed (free)" : `Point removed for ${respecCost(this.game().player.level).toLocaleString()} gold`);
  }

  // ------------------------------------------------------------ character
  private charHtml() {
    const g = this.game();
    const p = g.player;
    const d = g.derived();
    const s = p.base;
    const tot = d.stats;
    const next = xpForLevel(p.level + 1);
    // v1.1: which stat adds damage depends on the weapon (bows: Dexterity; throwing weapons: both; melee: Strength)
    const mw = g.usable("main") ? p.equip.main : undefined;
    const dmgNote = isBow(mw)
      ? { str: "for gear requirements", dex: "+1% bow damage each, attack rating, defense" }
      : isThrowing(mw)
        ? { str: "+0.75% throwing damage each", dex: "+0.75% throwing damage each, attack rating, defense" }
        : { str: "+1% melee damage each", dex: "attack rating, defense" };
    const minStat = CLASS_DEF[p.cls].stats; // v1.2: respec never goes below the class's starting stats
    const row = (k: keyof Stats, name: string, note: string) => `
      <div class="srow">
        <div class="sname">${name}<small>${note}</small></div>
        <div class="sval ${tot[k] !== s[k] ? "mod" : ""}">${tot[k]}${tot[k] !== s[k] ? `<small> (${s[k]}+${tot[k] - s[k]})</small>` : ""}</div>
        ${s[k] > minStat[k] ? `<button class="sminus" data-act="unstat" data-stat="${k}" aria-label="Remove a ${name} point">−</button>` : `<span class="sminus off"></span>`}
        ${p.statPoints ? `<button class="splus" data-act="stat" data-stat="${k}" aria-label="Add ${name}">+</button>` : `<span class="splus off"></span>`}
      </div>`;
    const hands = d.hands
      .map((h, i) => {
        const it = h.slot ? p.equip[h.slot] : null;
        const name = it ? itemName(it) : "Fists";
        const lo = Math.round(h.min * (1 + h.dmgPct / 100));
        const hi = Math.round(h.max * (1 + h.dmgPct / 100));
        const aps = ((1 + d.ias) / h.speed) * (isBow(it) && p.cls === "amazon" ? AMAZON_SPEED : 1);
        return `<div class="kv"><span>${d.hands.length > 1 ? (i ? "Off-hand" : "Main hand") : "Damage"} <small>${esc(name)}</small></span><b>${lo} – ${hi}</b></div>
          <div class="kv sub"><span>Attack rating · speed</span><b>${h.ar} · ${aps.toFixed(1)}/s</b></div>`;
      })
      .join("");
    const spell = g.mainSpell();
    const fz = p.frenzy.stacks
      ? `<div class="kv"><span>Frenzy</span><b class="frz">×${p.frenzy.stacks} · +${Math.round(d.ias * 100)}% attack speed</b></div>`
      : "";
    const heroName = esc(p.name && p.name !== CLASS_NAME[p.cls] ? `${p.name}, ${CLASS_NAME[p.cls]}` : CLASS_NAME[p.cls]);
    const kh = (title: string, icon: string, right = "") => `<header class="gu-fh kithead"><i>${icon}</i><span>${title}</span>${right ? `<span class="kithead-r">${right}</span>` : ""}</header>`;
    return `
      <div class="char-left kfcol">
        ${kh(heroName, "✦", `Level ${p.level}`)}
        <div class="kfbody">
        <div class="char-xp">Experience ${p.xp.toLocaleString()} / ${next.toLocaleString()}</div>
        ${row("str", "Strength", dmgNote.str)}
        ${row("dex", "Dexterity", dmgNote.dex)}
        ${row("vit", "Vitality", `+${CLASS_DEF[p.cls].lifePerVit} life each`)}
        ${row("ene", "Energy", g.hasResourceBar() ? "more spell damage" : `+${CLASS_DEF[p.cls].manaPerEne} mana each · more spell damage`)}
        <div class="spoints ${p.statPoints ? "has" : ""}">${p.statPoints ? `${p.statPoints} stat points to spend` : "Gain 5 stat points each level"}</div>
        </div>
      </div>
      <div class="char-right kfcol">
        ${kh("Combat &amp; gear", "⚔")}<div class="kfbody">
        ${(() => {
          // v1.7: every hero has a base spell damage: character level + Energy + caster items (wand, orb, battle staff)
          const sp = g.spellBaseParts();
          return `<div class="kv spellbase"><span>Base spell damage <small>level ${Math.round(sp.level)} + Energy ${Math.round(sp.energy)} + items ${Math.round(sp.items)}${sp.pct ? ` · +${sp.pct}% spell damage` : ""}</small></span><b>${Math.round(sp.total)}</b></div>`;
        })()}
        ${spell ? `<div class="kv casttime"><span>Cast time <small>${d.fcr ? `+${d.fcr}% faster cast rate` : "no faster cast rate"}</small></span><b>${g.castTime().toFixed(2)} s</b></div>` : ""}
        ${spell ? `<div class="kv dpsrow spelldps"><span>Spell DPS <small>${esc(SKILL_BY_ID[spell.id].name)} lv ${spell.lvl}, one target</small></span><b>${fmtDps(spell.dps)}</b></div>` : ""}
        <div class="kv dpsrow"><span>DPS <small>⚔ normal attack, crits in, before misses</small></span><b>${fmtDps(d.dps)} <small>· ${d.aps.toFixed(2)}/s</small></b></div>
        ${d.dual ? `<div class="kv dualtag"><span>Dual wielding</span><b>attacks alternate hands</b></div>` : ""}
        ${hands}
        ${fz}
        <div class="kv"><span>Defense <small>absorbs ${d.armorPct}% of physical damage</small></span><b>${d.def}</b></div>
        <div class="kv"><span>Life</span><b>${Math.ceil(p.hp)} / ${d.maxHp}</b></div>
        <div class="kv"><span>${g.hasResourceBar() ? g.resourceName() : "Mana"}</span><b${p.cls === "berserker" || p.cls === "wildlance" ? ` style="color:${g.resourceColor()}"` : ""}>${g.hasResourceBar() ? `${Math.round(p.resource ?? 0)} / ${g.resourceMax()}` : `${Math.ceil(p.mana)} / ${d.maxMana}`}</b></div>
        ${g.hasResourceBar() && d.resRegen > 0 ? `<div class="kv"><span>${g.resourceName()} regen</span><b>${d.resRegen.toFixed(2)} / s</b></div>` : ""}
        <div class="kv"><span>Critical strike</span><b>${d.crit}%</b></div>
        <div class="kv resrow"><span>Resistances</span><b>${RES_ORDER.map((k) => `<i class="r-${k}" title="${RES_LABEL[k]}" aria-label="${RES_LABEL[k]} ${d.res[k]}%">${d.res[k]}%</i>`).join(" ")}</b></div>
        ${d.ll || (g.usesMana() && d.ml) ? `<div class="kv leechrow"><span>${g.usesMana() ? "Life · mana leech" : "Life leech"}</span><b><i class="lleech" title="Life leech">${d.ll}%</i>${g.usesMana() ? ` · <i class="mleech" title="Mana leech">${d.ml}%</i>` : ""}</b></div>
        <div class="kv leechnote"><span>Spells &amp; skill effects leech at ${SPELL_LEECH_PCT}% of your leech</span><b>no cap</b></div>
        <div class="kv leechnote drainnote"><span>All leech is weaker on champions (75%), uniques (50%), bosses (33%) and act bosses (20%), and in later acts (II 75% · III 50% · IV 33%)</span></div>` : ""}
        ${d.gearIas || d.frw ? `<div class="kv"><span>Attack speed · run speed</span><b class="mod">+${d.gearIas}% · +${d.frw}%</b></div>` : ""}
        ${d.gf || d.mf ? `<div class="kv"><span>Gold find · magic find</span><b class="mod">+${d.gf}% · +${d.mf}%</b></div>` : ""}
        <div class="kv"><span>Gold</span><b class="gold">${p.gold.toLocaleString()}</b></div>
        <div class="kv"><span>Kills · deepest level</span><b>${p.kills} · ${whereLabel(g.maxFloor)}</b></div>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------ items
  private itemLines(it: Item): string {
    const g = this.game();
    const b = BASE_BY_ID[it.baseId];
    const st = g.stats();
    const L = ilvlOf(it);
    const lines: string[] = [];
    // v1.1: a worn item whose requirements you no longer meet does nothing (Diablo II's red items)
    const worn = (Object.keys(g.player.equip) as EquipSlot[]).find((sl) => g.player.equip[sl] === it);
    if (worn && !g.usable(worn)) lines.push(`<span class="bad unusable">Unusable: requirements not met. It gives no damage, defense or bonuses until you meet them.</span>`);
    // v1.7: caster items (wand, orb, battle staff) add base spell damage, more the higher the item level
    const csd = casterSpellDmg(b.id, ilvlOf(it));
    if (csd) lines.push(`<span class="spelldmg">+${csd} Base Spell Damage</span>`);
    if (b.slot === "weapon") {
      const [bl, bh] = baseDamage(b, L);
      const [lo, hi] = itemDamage(it);
      const m = lo !== bl || hi !== bh;
      lines.push(`${b.hands === 2 ? "Two-Hand" : "One-Hand"} Damage: <b class="${m ? "mod" : ""}">${lo} to ${hi}</b>`);
      if (b.thrown) {
        lines.push(`Throw Damage: <b class="${m ? "mod" : ""}">${lo} to ${hi}</b>`);
        lines.push(`Quantity: <b class="${(it.qty ?? 0) === 0 ? "bad" : ""}">${it.qty ?? 0} of ${b.thrown.max}</b> · refills in camp`);
        lines.push(`Throw range: ${b.thrown.range} · Throwing Mastery`);
      }
      if (b.kind === "bow") lines.push(`Shoots arrows from a quiver in the off-hand · range ${b.range ?? 11} · damage grows with Dexterity`);
      if (b.slot === "weapon" && b.kind !== "bow") lines.push(`Reach: ${b.reach?.toFixed(2) ?? "0.80"} tiles${b.kind === "spear" && !b.thrown ? " · two-handed thrust · Spear Mastery" : ""}`);
      // v1.3.2: only the Barbarian dual wields
      lines.push(`Speed: ${b.speedLabel}${b.hands === 1 ? (g.canDualWield() ? " · can dual wield" : "") : ""}`);
      // v1.3: DPS of your ⚔ normal attack with this weapon (your stats and skills, crits in; misses not)
      const wd = g.weaponDps(it);
      // (item cards list their own stats with no deltas; the DPS difference is in the compare stat list)
      if (wd) lines.push(`<span class="dpsl">DPS: <b>${fmtDps(wd.dps)}</b> · ${wd.aps.toFixed(2)} attacks/s${worn ? "" : " if equipped"}</span>`);
      if (b.kind === "staff") lines.push(`Uses Pole Arm Mastery`);
    } else if (b.ammo) {
      lines.push(`Quantity: <b class="${(it.qty ?? 0) === 0 ? "bad" : ""}">${it.qty ?? 0} of ${b.ammo}</b> arrows · refills in camp`);
      lines.push(`Off-hand, with a bow`);
    } else if (b.potion) {
      lines.push(b.potion === "hp" ? "Restores 45% life over a few seconds" : "Restores 60% mana over a few seconds");
      lines.push(`Stack: <b>${potQty(it)}</b> of ${POT_STACK} · goes into your belt by itself when there's room`); // v1.6.3
    } else if (b.defMul) {
      const dv = itemDefense(it);
      lines.push(`Defense: <b class="${dv !== baseDefense(b, L) ? "mod" : ""}">${dv}</b> <small>absorbs physical damage</small>`);
      // v1.68 Steady: every shield, every class
      if (b.id === "shield") lines.push(`<b>Steady:</b> charging monsters can't shove you · chill lasts half as long`);
    }
    if (b.kind === "belt") lines.push(`Belt: holds <b>+${beltSlotsOf(it)}</b> potions of each kind`);
    if (!b.potion) {
      const r = itemReqs(it);
      if (r.str) lines.push(`<span class="${st.str < r.str ? "bad" : ""}">Required Strength: ${r.str}</span>`);
      if (r.dex) lines.push(`<span class="${st.dex < r.dex ? "bad" : ""}">Required Dexterity: ${r.dex}</span>`);
      if (r.lvl) lines.push(`<span class="${g.player.level < r.lvl ? "bad" : ""}">Required Level: ${r.lvl}</span>`);
    }
    for (const m of it.mods ?? []) {
      // v1.63 Season 2: mana leech no longer hides; it shows greyed "(no effect)" like every retired line (modLine)
      // v1.34: a class resource (Wizard) takes the +mana: it shows as Arcane, with the passive regen it brings
      const res = g.hasResourceBar() ? g.resourceName() : undefined;
      // v1.71: Horadric Cube tags (tempered / enchanted), and the Masterwork rank below
      const ck = CUBE.lineKindOf(it, m);
      lines.push(modLine(m, res, isSeasonClass(g.player.cls)) + (ck ? ' <small class="ctagl">' + (ck === "tempered" ? "⚒ tempered" : "🔒 enchanted") + "</small>" : ""));
      if (res && m.s === "mana") lines.push(`<span class="mod arcane-regen">${esc(`+${resourceRegenPerSec(m.v, CLASS_DEF[g.player.cls].manaRegen ?? 1).toFixed(2)} ${res} per second (passive)`)}</span>`);
    }
    // v1.74: sockets and the gems in them
    if (GEMS.socketsOf(it) > 0) {
      const kind = GEMS.gemSlotKind(it.baseId);
      const rs = g.hasResourceBar() ? g.resourceName() : undefined;
      for (const gk of GEMS.socketGems(it)) {
        const pg = gk ? GEMS.parseGem(gk) : null;
        lines.push(pg && kind ? `<span class="gemline"><i class="gemic" style="--gc:${GEMS.GEM_COLOR[pg.t]}"></i>${esc(GEMS.gemName(pg.t, pg.q))}: ${esc(GEMS.gemBonusText(kind, pg.t, pg.q, rs))}</span>` : `<span class="gemline empty">◇ Empty socket</span>`);
      }
    }
    // v1.7.2: spells and skill effects leech at a reduced, uncapped rate; all leech is drained on elites / bosses / later acts
    const showMl = g.usesMana() && (it.mods ?? []).some((m) => m.s === "ml");
    if ((it.mods ?? []).some((m) => m.s === "ll") || showMl) lines.push(`<span class="leechnote">Spells and skill effects leech at ${SPELL_LEECH_PCT}% of this, no cap. Champions, uniques, bosses and later acts resist all leech</span>`);
    return lines.map((l) => `<div>${l}</div>`).join("");
  }

  private itemBox(it: Item, src: Src, x: number, y: number, C: number, extra = "") {
    const b = BASE_BY_ID[it.baseId];
    const sel = this.sel && this.sel.src === src && this.sel.uid === it.uid;
    const pick = this.openTab === "craft" && src === "bag" && this.craftAt?.uid === it.uid;
    const bad = src !== "vendor" && !b.potion && !this.game().meetsReq(it);
    return `<div class="gi q-${qualityOf(it)} ${sel ? "sel" : ""} ${pick ? "pick" : ""} ${bad ? "bad" : ""}" data-src="${src}" data-uid="${it.uid}" data-q="${qualityOf(it)}" style="left:${x * C}px;top:${y * C}px;width:${b.w * C}px;height:${b.h * C}px" ${extra}>
      <img src="${itemIconUrl(it)}" alt="${esc(b.name)}" draggable="false"/>${b.thrown || b.ammo ? `<span class="qty ${(it.qty ?? 0) === 0 ? "out" : ""}">${it.qty ?? 0}</span>` : b.potion && potQty(it) > 1 ? `<span class="qty pq">${potQty(it)}</span>` : ""}</div>`;
  }

  private bagGrid() {
    const p = this.game().player;
    const C = this.C;
    const items = p.bag.map((e) => this.itemBox(e.item, "bag", e.x, e.y, C)).join("");
    return `<div class="grid" data-grid="bag" style="--c:${C}px;width:${GRID_W * C}px;height:${GRID_H * C}px">${items}</div>`;
  }

  private dollHtml() {
    const g = this.game();
    const p = g.player;
    const U = this.U;
    const slots = (Object.keys(DOLL) as EquipSlot[])
      .map((s) => {
        const [x, y, w, h] = DOLL[s];
        const it = p.equip[s];
        const blocked = s === "off" && offBlocked(p.equip.main, null) && !isBow(p.equip.main);
        const sel = this.sel?.src === "eq" && this.sel.slot === s;
        const pick = this.openTab === "craft" && this.craftAt?.slot === s && !!it;
        let inner = `<em>${EQUIP_LABEL[s]}</em>`;
        if (it) {
          const b = BASE_BY_ID[it.baseId];
          const k = Math.min(1, w / b.w, h / b.h);
          inner = `<div class="eqi q-${qualityOf(it)} ${g.usable(s) ? "" : "bad"}" data-src="eq" data-eq="${s}"><img src="${itemIconUrl(it)}" alt="${esc(b.name)}" draggable="false" style="width:${b.w * U * k}px;height:${b.h * U * k}px"/>${b.thrown || b.ammo ? `<span class="qty ${(it.qty ?? 0) === 0 ? "out" : ""}">${it.qty ?? 0}</span>` : ""}</div>`;
        } else if (blocked && p.equip.main) {
          const b = BASE_BY_ID[p.equip.main.baseId];
          inner = `<img class="ghost2h" src="${itemIconUrl(p.equip.main)}" alt="" draggable="false" style="width:${b.w * U * 0.9}px;height:${b.h * U * 0.9}px"/><em>2-handed</em>`;
        }
        return `<div class="slot ${it ? "full" : ""} ${sel ? "sel" : ""} ${pick ? "pick" : ""} ${blocked ? "blocked" : ""}" data-slot="${s}" style="left:${x * U}px;top:${y * U}px;width:${w * U}px;height:${h * U}px">${inner}</div>`;
      })
      .join("");
    return `<div class="doll dnd" style="width:${DOLL_W * U}px;height:${DOLL_H * U}px">${slots}</div>`;
  }

  /** the picked item's card (its callers only ask while something is picked and the compare sheet is closed) */
  private detailHtml(shop: boolean) {
    const s = this.sel;
    const it = this.selItem();
    if (!s || !it) return "";
    const b = BASE_BY_ID[it.baseId];
    const { btns, price } = this.actionsFor(shop);
    return `
      <div class="iname q-${qualityOf(it)}">${esc(itemName(it))}</div>
      ${qualityOf(it) === "rare" ? `<div class="iname q-rare sub">${esc(b.name)}</div>` : ""}
      <div class="itype">${s.src === "eq" ? EQUIP_LABEL[s.slot!] : SLOT_LABEL[b.slot]} · ${QUALITY_LABEL[qualityOf(it)]}${b.potion ? "" : ` · Item level ${ilvlOf(it)}`}</div>
      ${this.itemLines(it)}
      ${price}
      <div class="ibtns">${btns.join("")}</div>`;
  }

  /** Buttons (and price line) for the selected item, shared by the detail pane and the compare sheet. */
  private actionsFor(shop: boolean): { btns: string[]; price: string } {
    const g = this.game();
    const s = this.sel!;
    const it = this.selItem()!;
    const stash = this.openTab === "stash";
    const b = BASE_BY_ID[it.baseId];
    const btns: string[] = [];
    let price = "";
    // v1.1: potions in the backpack or stash can go straight onto the belt
    const beltBtn = () => {
      const full = (b.potion === "hp" ? g.player.hpPots : g.player.mpPots) >= g.beltCap();
      return `<button class="gbtn" data-act="tobelt" ${full ? "disabled" : ""}>${full ? "Belt full" : "To belt"}</button>`;
    };
    if (s.src === "buyback") {
      const cost = sellPrice(it);
      price = `<div class="price ${g.respecFunds() < cost ? "bad" : ""}">Buy back: ${cost} gold</div>`;
      btns.push(`<button class="gbtn" data-act="buyback" ${g.respecFunds() < cost ? "disabled" : ""}>Buy back</button>`);
    } else if (s.src === "vendor") {
      const cost = itemPrice(it);
      price = `<div class="price ${g.respecFunds() < cost ? "bad" : ""}">Price: ${cost} gold</div>`;
      btns.push(`<button class="gbtn" data-act="buy" ${g.respecFunds() < cost ? "disabled" : ""}>Buy</button>`);
    } else if (s.src === "stash") {
      btns.push(`<button class="gbtn" data-act="stash-take">To backpack</button>`);
      if (b.potion) btns.push(beltBtn());
    } else if (s.src === "bag" && stash) {
      btns.push(`<button class="gbtn" data-act="stash-put">To stash</button>`);
      if (b.potion) btns.push(beltBtn());
    } else if (s.src === "bag") {
      if (shop) {
        price = `<div class="price">Sells for ${sellPrice(it) * potQty(it)} gold${potQty(it) > 1 ? ` (${potQty(it)} potions)` : ""}</div>`;
        btns.push(`<button class="gbtn" data-act="sell">Sell</button>`);
      } else if (b.potion) {
        btns.push(`<button class="gbtn" data-act="drink">Drink</button>`);
        btns.push(beltBtn());
        btns.push(`<button class="gbtn dim" data-act="drop">Drop</button>`);
      } else {
        if (b.slot === "weapon" && b.hands === 1) {
          // v1.5: an Amazon gets no Off-hand button at all (v1.3.2 showed it disabled with a red note); the block itself
          // stays in Game.equipError, and dragging a weapon onto her off-hand toasts a short refusal
          const offErr = g.equipError(it, "off");
          btns.push(`<button class="gbtn" data-act="equip" data-slot="main" ${g.meetsReq(it) ? "" : "disabled"}>Main hand</button>`);
          if (!offErr || !Object.values(NO_DUAL_MSG).includes(offErr)) btns.push(`<button class="gbtn" data-act="equip" data-slot="off" ${offErr ? "disabled" : ""} title="${offErr ? esc(offErr) : ""}">Off-hand</button>`);
        }
        else if (b.slot === "ring")
          btns.push(
            `<button class="gbtn" data-act="equip" data-slot="ring1" ${g.meetsReq(it) ? "" : "disabled"}>Left ring</button>`,
            `<button class="gbtn" data-act="equip" data-slot="ring2" ${g.meetsReq(it) ? "" : "disabled"}>Right ring</button>`,
          );
        else btns.push(`<button class="gbtn" data-act="equip" ${g.meetsReq(it) ? "" : "disabled"}>Equip</button>`);
        btns.push(`<button class="gbtn dim" data-act="drop">Drop</button>`);
      }
    } else {
      btns.push(`<button class="gbtn" data-act="unequip">Unequip</button>`);
    }
    return { btns, price };
  }

  /**
   * Side-by-side compare (v0.8): the selected item's full card next to what's equipped in the
   * slot(s) it would go in (both rings; main and off-hand for one-handers). Each card lists its own
   * stats plainly, with no deltas. Closing it deselects.
   */
  /** The side-by-side compare sheet is up (a bag, stash or shop item that isn't a potion is selected). */
  private sheetShown(): boolean {
    const s = this.sel;
    const it = this.selItem();
    if (!s || !it || s.src === "eq" || BASE_BY_ID[it.baseId].potion) return false;
    return this.openTab === "inv" || this.openTab === "stash" || this.openTab === "shop";
  }

  private sheetHtml(): string {
    const g = this.game();
    const s = this.sel;
    const it = this.selItem();
    if (!s || !it || !this.sheetShown()) return "";
    const p = g.player;
    const card = (x: Item, head: string, cls: string) => `<div class="ccard ${cls}"><div class="chead">${head}</div>
      <div class="iname q-${qualityOf(x)}">${esc(itemName(x))}</div>
      ${qualityOf(x) === "rare" ? `<div class="iname q-rare sub">${esc(BASE_BY_ID[x.baseId].name)}</div>` : ""}
      <div class="itype">${SLOT_LABEL[BASE_BY_ID[x.baseId].slot]} · ${QUALITY_LABEL[qualityOf(x)]} · Item level ${ilvlOf(x)}</div>
      <div class="clines">${this.itemLines(x)}</div></div>`;
    // v1.5: for an Amazon a one-hander is compared with the main hand only, with no off-hand card or red note
    const slots = g.compareSlots(it);
    const eq = slots.map((sl) => {
      const cur = p.equip[sl];
      const label = `Equipped · ${sl === "ring1" ? "Left ring" : sl === "ring2" ? "Right ring" : EQUIP_LABEL[sl]}`;
      if (cur) return card(cur, label, "eqc");
      if (sl === "off" && offBlocked(p.equip.main, it)) return `<div class="ccard eqc empty"><div class="chead">${label}</div><div class="hint">Blocked by your two-handed weapon</div></div>`;
      return `<div class="ccard eqc empty"><div class="chead">${label}</div><div class="hint">Nothing equipped</div></div>`;
    });
    const { btns, price } = this.actionsFor(this.openTab === "shop");
    const where = s.src === "buyback" ? "You sold this" : s.src === "vendor" ? "Hilde's item" : s.src === "stash" ? "In your stash" : "Selected";
    return `<div class="cmpsheet" data-n="${1 + eq.length}">
      <div class="ccards">${card(it, where, "selc")}${eq.join("")}</div>
      <div class="cfoot">${price}<div class="ibtns">${btns.join("")}<button class="gbtn dim" data-act="cmp-close">✕ Close</button></div></div>
    </div>`;
  }

  private beltLine() {
    const g = this.game();
    const p = g.player;
    const cap = g.beltCap();
    return `<div class="beltline">Belt: <span class="hpc">♥ ${p.hpPots}/${cap}</span>${g.usesMana() ? ` <span class="mpc">◆ ${p.mpPots}/${cap}</span>` : ""}<small>${p.equip.belt ? "" : " · equip a belt for more"}</small></div>`;
  }

  /** v1.9: the weapon set tabs (I | II): the active set is marked, the other one is edited the same way */
  private setTabs(): string {
    const g = this.game();
    const active = g.player.weaponSet === 1 ? 1 : 0;
    const shown = g.viewing ? 1 - active : active;
    return `<span class="wsets" title="Weapon sets: W swaps"><em>Weapons</em>${[0, 1]
      .map((k) => `<button class="wset ${k === shown ? "on" : ""} ${k === active ? "act" : ""}" data-act="wset" data-set="${k}" aria-label="Weapon set ${k ? "II" : "I"}${k === active ? " (in use)" : ""}">${k ? "II" : "I"}</button>`)
      .join("")}</span>`;
  }

  private invHtml() {
    const p = this.game().player;
    const head = this.kitHead("Worn gear &amp; backpack", "", `${this.setTabs()}<span class="gold">${p.gold.toLocaleString()} gold</span>`);
    return `<div class="kititems kcol"><div class="kitspan">${head}</div><div class="kitrow">${this.dollHtml()}<div class="bagwrap"><div class="dnd">${this.bagGrid()}</div>${this.beltLine()}</div></div></div>
      <div class="idetail">${this.kitInvSide()}</div>`;
  }

  // ------------------------------------------------------------ kit panels (v1.65: shop, stash, Inventory and Brann)
  /** a gold-trimmed frame header, the kit's section header, used as the title bar of a shop / stash / bag column */
  private kitHead(title: string, icon = "", right = ""): string {
    return `<header class="gu-fh kithead">${icon ? `<i>${icon}</i>` : ""}<span>${title}</span>${right ? `<span class="kithead-r">${right}</span>` : ""}</header>`;
  }

  /** a folded "How it works" row for the help text that used to sit open in the side column (state: this.suAcc) */
  private kitHelp(key: string, title: string, body: string): string {
    return gAcc(key, title, this.suAcc.has(key), `<div class="gu-help">${body}</div>`);
  }

  private kitShopSide(): string {
    const s = this.sel;
    const it = this.selItem();
    if (s && it && !this.sheetShown()) return gFrame("Item", `<div class="kititem">${this.detailHtml(true)}</div>`, { cls: "kitside" });
    const help = this.kitHelp("kit-shop-help", "How trading works", "Tap an item to see its price. Drag your items onto Hilde's stock to sell (or tap and Sell). Drag hers into your bag to buy. Tap again to deselect.");
    return `${gFrame("Buy back", this.buybackRow(), { icon: "↩", cls: "kitside" })}${gFrame("Help", help, { cls: "kitside kithelp" })}`;
  }

  private kitStashSide(): string {
    const g = this.game();
    const p = g.player;
    const s = this.sel;
    const it = this.selItem();
    if (s && it && !this.sheetShown()) return gFrame("Item", `<div class="kititem">${this.detailHtml(false)}</div>`, { cls: "kitside" });
    const gold = `<div class="kitgold">
        <div class="kg-row"><span>In the stash <small>safe if you die</small></span><b class="gold">${p.stashGold.toLocaleString()}</b></div>
        <div class="kg-row"><span>Carried</span><b class="gold">${p.gold.toLocaleString()}</b></div>
        <div class="gu-btns"><button class="gbtn" data-act="sg-in" ${p.gold ? "" : "disabled"}>Deposit</button><button class="gbtn" data-act="sg-out" ${p.stashGold ? "" : "disabled"}>Take all</button></div>
      </div>`;
    const sort = `<div class="gu-btns"><button class="gbtn" data-act="stash-sort" title="Pack this tab to free the most space">Sort stash</button><button class="gbtn" data-act="bag-sort" title="Pack your backpack to free the most space">Sort backpack</button></div>`;
    const help = this.kitHelp("kit-stash-help", "How the stash works", "Your town stash keeps items safe in camp, and every hero shares it. Tabs are down its left side; more open as your highest hero levels up. Drag items between the stash and your backpack, or tap an item and use To stash / To backpack. Sort packs a tab or your backpack. Tap an item again to deselect.");
    return `${gFrame("Stash gold", gold, { icon: "◉", cls: "kitside" })}${gFrame("Tidy up", sort, { cls: "kitside" })}${gFrame("Help", help, { cls: "kitside kithelp" })}`;
  }

  private kitInvSide(): string {
    const s = this.sel;
    const it = this.selItem();
    if (s && it && !this.sheetShown()) return gFrame("Item", `<div class="kititem">${this.detailHtml(false)}</div>`, { cls: "kitside" });
    const sort = `<div class="gu-btns"><button class="gbtn" data-act="bag-sort" title="Pack items to free the most space">Sort backpack</button></div>`;
    const help = this.kitHelp("kit-inv-help", "How items work", "Tap an item to see it and compare; tap it again to deselect. Equip with the button, by dragging onto a slot, or tap the item then a slot. Drag out of the window to drop.");
    return `${gFrame("Tidy up", sort, { cls: "kitside" })}${gFrame("Help", help, { cls: "kitside kithelp" })}`;
  }

  /** v1.62 Hilde's second tab (variant A, a left rail like the stash): 0 Gear (plain bases), 1 Magic */
  shopTab: 0 | 1 = 0;
  private shopHtml() {
    const g = this.game();
    const VC = this.VC;
    const tabOf = (e: (typeof g.vendorStock)[number]) => e.shopTab ?? (e.item.q === "magic" ? 1 : 0);
    const gear = g.vendorStock.filter((e) => tabOf(e) === 0);
    const magic = g.vendorStock.filter((e) => tabOf(e) === 1);
    const shown = this.shopTab === 0 ? gear : magic;
    const stock = shown.map((e) => this.itemBox(e.item, "vendor", e.x, e.y, VC, `data-price="${itemPrice(e.item)}"`)).join("");
    const tabs = [["Gear", gear.length], ["Magic", magic.length]] as const;
    const grid = `<div class="dnd"><div class="grid vgrid" data-grid="vendor" style="--c:${VC}px;width:${VENDOR_W * VC}px;height:${VENDOR_H * VC}px">${stock}</div></div>`;
    const rail = `<div class="stabstrip shoprail" role="tablist" aria-label="Hilde's tabs">${tabs.map(([n, c], i) => `<button type="button" class="stabn ${i === this.shopTab ? "on" : ""}" data-act="shop-tab" data-tabn="${i}" role="tab" aria-selected="${i === this.shopTab}" aria-label="${n} tab, ${c} item${c === 1 ? "" : "s"}"><span class="shopvt">${n}</span><span class="shopcnt">${c}</span></button>`).join("")}</div>`;
    return `
      <div class="vendwrap">
        ${this.kitHead("Hilde's wares", "⚖")}
        <div class="stashrow">${rail}${grid}</div>
      </div>
      <div class="bagwrap">
        ${this.kitHead("Your backpack", "", `<span class="gold shopgold" data-total="${g.respecFunds()}">${g.respecFunds().toLocaleString()} gold</span>`)}
        <div class="dnd">${this.bagGrid()}</div>
        ${this.beltLine()}
      </div>
      <div class="idetail">${this.kitShopSide()}</div>`;
  }

  /** v1.1: the last 8 things you sold, newest first; tap one to buy it back */
  private buybackRow() {
    const g = this.game();
    const cells: string[] = [];
    for (let i = 0; i < BUYBACK_MAX; i++) {
      const it = g.buyback[i];
      if (!it) {
        cells.push(`<div class="bbc empty"></div>`);
        continue;
      }
      const sel = this.sel?.src === "buyback" && this.sel.uid === it.uid;
      cells.push(`<div class="bbc gi q-${qualityOf(it)} ${sel ? "sel" : ""}" data-src="buyback" data-uid="${it.uid}" data-price="${sellPrice(it)}"><img src="${itemIconUrl(it)}" alt="${esc(BASE_BY_ID[it.baseId].name)}" draggable="false"/></div>`);
    }
    return `<div class="bbwrap"><div class="dnd bbrow" data-bb>${cells.join("")}</div></div>`;
  }

  /** v1.52: the town stash's tab rail: 10 tabs shared by every hero; locked ones show a lock */
  private stashTabStrip() {
    const g = this.game();
    const open = g.stashTab;
    const unlocked = g.stashUnlocked();
    const btns: string[] = [];
    for (let i = 0; i < STASH_TABS; i++) {
      const n = i + 1;
      const on = i === open;
      const lock = i >= unlocked;
      const count = (i === open ? g.player.stash : g.stashTabs[i] ?? []).length;
      const title = lock ? `Tab ${n} opens when any hero reaches level ${stashTabUnlockLevel(i)}` : `Town stash tab ${n}${count ? ` · ${count} item${count === 1 ? "" : "s"}` : " · empty"}`;
      const cls = `stabn ${on ? "on" : ""} ${lock ? "locked" : ""}`;
      const mark = lock ? `<span class="tablock" aria-hidden="true">🔒</span>` : !on && count ? `<span class="tabdot"></span>` : "";
      btns.push(`<button type="button" class="${cls}" data-act="stash-tab" data-tabn="${i}" title="${esc(title)}" aria-label="${esc(title)}" aria-selected="${on}" role="tab">${n}${mark}</button>`);
    }
    return `<div class="stabstrip" role="tablist" aria-label="Town stash tabs">${btns.join("")}</div>`;
  }

  private stashHtml() {
    const g = this.game();
    const p = g.player;
    const C = this.C;
    const items = p.stash.map((e) => this.itemBox(e.item, "stash", e.x, e.y, C)).join("");
    const grid = `<div class="dnd"><div class="grid sgrid2" data-grid="stash" style="--c:${C}px;width:${STASH_W * C}px;height:${STASH_H * C}px">${items}</div></div>`;
    return `
      <div class="vendwrap">
        ${this.kitHead("Town stash", "▣", `<span class="gu-hsub">tab ${g.stashTab + 1} · ${p.stash.length} item${p.stash.length === 1 ? "" : "s"}</span>`)}
        <div class="stashrow">${this.stashTabStrip()}${grid}</div>
      </div>
      <div class="bagwrap">
        ${this.kitHead("Your backpack", "", `<span class="gold">${p.gold.toLocaleString()} gold</span>`)}
        <div class="dnd">${this.bagGrid()}</div>
      </div>
      <div class="idetail">${this.kitStashSide()}</div>`;
  }

  /** Waypoint: camp, then each act's levels in a column. Acts you haven't reached are locked. */
  private wpHtml() {
    const g = this.game();
    const here = g.inTown ? 0 : g.floor;
    const row = (f: number, label: string) =>
      `<button class="wprow ${f === here ? "here" : ""}" data-act="wp" data-floor="${f}" ${f === here ? "disabled" : ""}><span class="wpg">✦</span>${label}${f === here ? " <small>(here)</small>" : ""}</button>`;
    const reachedAct = actOf(g.maxFloor);
    const cols = ACTS.map((a) => {
      if (a.n > reachedAct) return `<div class="wpact locked"><div class="wph">Act ${a.roman} · ${a.area}</div><div class="wplock">🔒 Beat ${a.n > 1 ? MONSTERS[ACTS[a.n - 2].finalBoss].name : ""} to unlock</div></div>`;
      const rows: string[] = [];
      for (let l = 1; l <= LEVELS_PER_ACT; l++) {
        const f = firstFloorOf(a.n) + l - 1;
        if (f > g.maxFloor) break;
        if (hasWaypoint(f)) rows.push(row(f, `Level ${l}${isFinalLevel(f) ? " ☠" : ""}`));
      }
      const deepest = Math.min(g.maxFloor, firstFloorOf(a.n) + LEVELS_PER_ACT - 1);
      if (actOf(deepest) === a.n && !hasWaypoint(deepest)) rows.push(`<div class="wpnext">Deepest: Level ${levelInAct(deepest)} · next waypoint at ${Math.ceil(levelInAct(deepest) / 5) * 5}</div>`);
      return `<div class="wpact"><div class="wph">Act ${a.roman} · ${a.area}</div>${rows.join("")}</div>`;
    }).join("");
    // v1.8.1: the Sanctum of the Four, once reached, sits under the camp button
    const sanctum = g.maxFloor >= SANCTUM_FLOOR ? row(SANCTUM_FLOOR, "✧ Sanctum of the Four") : "";
    return `
      <div class="wpwrap">
        <div class="wpcamp">${row(0, "Ember Camp")}${sanctum}<small class="hint">Waypoints on level 1 and every 5th level of each act. The Pit is entered at its gate in camp. Use ⌂ Town and the blue portal to come back to any other level. ☠ = the act's final boss (level ${LEVELS_PER_ACT}).</small></div>
        <div class="wpacts">${cols}</div>
      </div>`;
  }

  /** Artifacts collected from each act's final boss. Unfound ones show as dark outlines with a hint. */
  private artsHtml() {
    const p = this.game().player;
    const cards = ARTIFACTS.map((a) => {
      const f = p.artifacts.find((x) => x.id === a.id);
      const act = ACTS[a.act - 1];
      if (!f)
        return `<div class="artcard unfound"><img src="${artifactUrl(a.id, true)}" alt=""/><div><div class="artname">Unknown artifact</div><div class="artlore">Act ${act.roman} · ${act.area}: carried by ${esc(MONSTERS[act.finalBoss].name)}.</div></div></div>`;
      const when = new Date(f.at).toLocaleDateString([], { month: "short", day: "numeric" });
      return `<div class="artcard found" data-art="${a.id}"><img src="${artifactUrl(a.id)}" alt=""/><div><div class="artname">${esc(a.name)}</div><div class="artlore">${esc(a.lore)}</div><div class="artmeta">Act ${act.roman} · from ${esc(MONSTERS[act.finalBoss].name)} · found ${when} at Lv ${f.level}</div></div></div>`;
    }).join("");
    return `
      <div class="artwrap">
        <div class="arthead"><b>Artifacts</b> · ${p.artifacts.length} of ${ARTIFACTS.length} found<small> · The final bosses of Acts I–IV carry one each. They're kept here, not in your bag, and saved with your hero.</small></div>
        <div class="artgrid">${cards}</div>
        <div class="artnote">${p.towerOpen ? `⟁ <b>The Pit</b> open · cleared pit level ${this.game().pitCleared()}. Its gate stands in camp, east of the campfire. Each pit level is its own run of ${DIFF.PIT_STAGES} floors; clear one to unlock the next, and pick any unlocked level at the gate. Only the final boss drops items.` : `Bring all four to the altar in the Sanctum of the Four, past Vorthak at the end of Act V, to summon Kharos, the First Flame.`}</div>`;
  }

  // ------------------------------------------------------------ skills
  private skillsHtml() {
    const g = this.game();
    const p = g.player;
    // v1.39: every class with Wizard-style gating (Wizard, Berserker) uses the tiered panel
    if (CLASS_SKILL_GATES[p.cls]?.modExtra) return this.wizardSkillsHtml();
    // v1.0: your class's three trees plus the basic attacks
    const myTabs = CLASS_TABS[p.cls];
    if (!myTabs.includes(this.skillTab)) {
      this.skillTab = myTabs[0];
      this.selSkill = SKILLS.find((s) => s.tab === this.skillTab)!.id;
    }
    if (this.selSkill && SKILL_BY_ID[this.selSkill]?.tab !== this.skillTab) this.selSkill = SKILLS.find((s) => s.tab === this.skillTab)!.id;
    const tabs = myTabs
      .map((t) => {
        const need = treeUnlockLevel(p.cls, t);
        const locked = need > 1 && p.level < need;
        const lvl = locked ? ` <span class="stab-lvl">Lv ${need}</span>` : "";
        return `<button class="stab ${t === this.skillTab ? "on" : ""} ${locked ? "locked" : ""}" data-act="stree" data-tree="${t}">${TAB_NAMES[t]}${lvl}</button>`;
      })
      .join("");
    const list = SKILLS.filter((s) => s.tab === this.skillTab);
    const CW = 33.33;
    const RH = 100 / 6;
    // prerequisite lines; a line that would run through another skill bends around it
    const lines = list
      .flatMap((s) =>
        s.prereq.map((q) => {
          const a = SKILL_BY_ID[q];
          const x1 = a.col * CW + CW / 2;
          const y1 = a.row * RH + RH / 2;
          const x2 = s.col * CW + CW / 2;
          const y2 = s.row * RH + RH / 2;
          const lit = g.hardLevel(q) > 0; // v1.6.3: prerequisites need points, not gear
          const through = list.some((o) => {
            if (o === s || o === a) return false;
            const ox = o.col * CW + CW / 2;
            const oy = o.row * RH + RH / 2;
            const t = ((ox - x1) * (x2 - x1) + (oy - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2);
            if (t <= 0.05 || t >= 0.95) return false;
            return Math.hypot(x1 + (x2 - x1) * t - ox, y1 + (y2 - y1) * t - oy) < 7;
          });
          if (!through) return `<path d="M${x1} ${y1} L${x2} ${y2}" class="${lit ? "lit" : ""}"/>`;
          const bend = x2 < 50 ? -CW * 0.42 : CW * 0.42;
          const mx = Math.max(x1, x2) === x1 && x1 === x2 ? x1 + bend : (x1 + x2) / 2 + bend;
          return `<path d="M${x1} ${y1 + RH * 0.22} C${mx} ${y1 + RH * 0.5}, ${mx} ${y2 - RH * 0.5}, ${x2} ${y2 - RH * 0.22}" class="${lit ? "lit" : ""}"/>`;
        }),
      )
      .join("");
    const nodes = list
      .map((s) => {
        const lvl = g.skillLevel(s.id);
        const can = g.canLearn(s.id);
        const cls = [
          "snode",
          s.id === this.selSkill ? "sel" : "",
          lvl || isBasic(s.id) ? "learned" : "",
          lvl && !g.hardLevel(s.id) && !isBasic(s.id) ? "granted" : "",
          !s.implemented ? "soon" : "",
          can.ok ? "can" : "",
          p.level < skillUnlockLevel(s) && !g.hardLevel(s.id) ? "locked" : "",
        ].join(" ");
        const unlock = skillUnlockLevel(s);
        const showNeed = p.level < unlock && !g.hardLevel(s.id);
        return `<button class="${cls}" style="left:${s.col * CW}%;top:${s.row * RH}%" data-act="skill" data-id="${s.id}">
          <span class="sg">${s.glyph}</span>${lvl ? `<span class="sl">${lvl}</span>` : showNeed ? `<span class="sl need">Lv ${unlock}</span>` : ""}<span class="sn">${esc(s.name)}</span>
        </button>`;
      })
      .join("");
    // detail
    let detail = `<div class="hint">Pick a skill.</div>`;
    const s = this.selSkill ? SKILL_BY_ID[this.selSkill] : null;
    if (s) {
      const lvl = g.skillLevel(s.id);
      const can = g.canLearn(s.id);
      const pre = s.prereq.length ? `Requires: ${s.prereq.map((q) => SKILL_BY_ID[q].name).join(", ")}` : "";
      const basic = isBasic(s.id);
      // v1.2: any learned active skill can go on the main ⚔ button too (tap ⚔ again for Auto)
      const onMain = p.mainAtk === s.id;
      const mainBtn = !basic ? `<button class="slotb mainb ${onMain ? "on" : ""}" data-act="mainatk" data-id="${onMain ? "" : s.id}" aria-label="Main attack button">⚔${onMain ? " ✓" : ""}</button>` : "";
      const slotBtns =
        s.kind === "active" && s.implemented && (lvl || basic)
          ? `<div class="assign"><span>Button:</span>${Array.from({ length: SKILL_SLOTS }, (_, i) => i)
              .map((i) =>
                p.slots[i] === s.id
                  ? `<button class="slotb on" data-act="unassign" data-slot="${i}">${i + 1} ✓</button>`
                  : `<button class="slotb" data-act="assign" data-slot="${i}" data-id="${s.id}">${i + 1}</button>`,
              )
              .join("")}${mainBtn}</div>`
          : "";
      // v1.6.1: Sorceress spells show what "% of your spell base" really is for this hero, and the damage it makes
      const host = g as unknown as SorcHost;
      const dmgAt = (l: number) => {
        const t = SORC_IDS.has(s.id) ? spellDamageText(host, s.id, l) : null;
        return t ? ` <b class="sdmg">= ${esc(t)}</b>` : "";
      };
      let spellBaseLine = "";
      if (SPELL_K[s.id]) {
        const e = SPELL_ELEM[s.id];
        const mp = masteryPct(host, e);
        const mName = e === "fire" ? "Fire" : e === "cold" ? "Cold" : "Lightning";
        const sp = g.spellBaseParts();
        spellBaseLine = `<div class="sbase">Base spell damage <b>${Math.round(sp.total)}</b> = level ${Math.round(sp.level)} + Energy ${Math.round(sp.energy)} + items ${Math.round(sp.items)}${sp.pct ? ` · +${sp.pct}% spell damage gear` : ""}${mp ? ` · ${mName} Mastery +${mp}%` : ""} · ±15% per hit</div>`;
      }
      if (basic) {
        const main = g.mainBasic();
        const auto = !p.mainAtk;
        const mw = p.equip.main ? BASE_BY_ID[p.equip.main.baseId] : null;
        const autoText = mw?.kind === "bow" ? "shoots with your bow" : mw?.thrown && (p.equip.main!.qty ?? 0) > 0 ? `throws your ${mw.name.toLowerCase()}s (stabs when out)` : "attacks in melee";
        detail = `
        <div class="iname">${s.glyph} ${esc(s.name)}</div>
        <div class="itype">Basic attack · no mana, no skill points</div>
        <div class="sblurb">${esc(s.blurb)}</div>
        ${s.effect ? `<div class="seff">${esc(s.effect(1))}</div>` : ""}
        <div class="assign mainatk"><span>Main ⚔ button:</span>
          <button class="slotb wide ${auto ? "on" : ""}" data-act="mainatk" data-id="">Auto${auto ? " ✓" : ""}</button>
          <button class="slotb wide ${p.mainAtk === s.id ? "on" : ""}" data-act="mainatk" data-id="${s.id}">${esc(s.name)}${p.mainAtk === s.id ? " ✓" : ""}</button>
        </div>
        <div class="hint">Now ⚔ ${auto ? `is on Auto: ${esc(autoText)}` : `uses ${esc(SKILL_BY_ID[g.mainSkill() ?? main].name)}`}.${g.mainSkill() ? " (Pick Auto or a basic attack to change it.)" : ""}</div>
        ${slotBtns}`;
      } else
      detail = `
        <div class="iname">${s.glyph} ${esc(s.name)}</div>
        <div class="itype">${s.kind === "passive" ? "Passive" : "Active"} · Level ${lvl}/${MAX_SKILL_LVL}${p.level >= s.reqLvl && Math.min(MAX_SKILL_LVL, 1 + p.level - s.reqLvl) < MAX_SKILL_LVL ? ` (cap ${1 + p.level - s.reqLvl} at your level)` : ""}${s.implemented && s.resCost ? ` · ${this.game().resourceName()} ${s.resCost(Math.max(1, lvl))}` : s.implemented && s.resGain ? ` · +${s.resGain(Math.max(1, lvl))} ${this.game().resourceName()} on hit` : s.mana && s.implemented ? ` · Mana ${s.mana(Math.max(1, lvl))}` : ""}</div>
        ${lvl > g.hardLevel(s.id) ? `<div class="sfrom">${g.hardLevel(s.id) ? `${g.hardLevel(s.id)} point${g.hardLevel(s.id) === 1 ? "" : "s"} + <b>${lvl - g.hardLevel(s.id)} from items</b>` : `<b>Granted by your gear (+${lvl})</b>. It goes away if you take the item off, and doesn't open the skills after it.`}</div>` : ""}
        <div class="sblurb">${esc(s.blurb)}</div>
        ${s.implemented && s.effect ? `${lvl ? `<div class="seff">Now: ${esc(s.effect(lvl))}${dmgAt(lvl)}</div>` : ""}${lvl < MAX_SKILL_LVL ? `<div class="seff next">Next: ${esc(s.effect(lvl + 1))}${dmgAt(lvl + 1)}</div>` : ""}` : `<div class="seff soon">Coming soon</div>`}
        ${spellBaseLine}
        <div class="sreq ${p.level < skillUnlockLevel(s) ? "bad" : ""}">Required level: ${skillUnlockLevel(s)}</div>
        ${pre ? `<div class="sreq">${esc(pre)}</div>` : ""}
        ${g.hardLevel(s.id) > 0 && p.level < skillUnlockLevel(s) ? `<div class="sreq">You already have points in this skill and can still use it. More points require level ${skillUnlockLevel(s)}.</div>` : ""}
        ${s.mods?.length && (p.skills[s.id] ?? 0) > 0 ? `<div class="smods"><div class="smods-h">Modifier (pick one)</div>
          <div class="smods-hint">The same-element option unlocks 6 levels after the skill, then the next element, then the third, 6 levels apart. Tap <b>Learn</b> to spend a skill point and turn it on in combat.</div>
          ${s.mods.map((m) => {
          const on = g.chosenMod(s.id) === m.id;
          const ml = p.modPts?.[m.id] ?? 0;
          const canM = g.canLearnMod(s.id, m.id);
          const live = on && ml > 0;
          const mNeed = modUnlockLevel(s, m.id);
          const mLocked = p.level < mNeed;
          return `<div class="smod ${live ? "on live" : on ? "on" : ""} ${mLocked && ml <= 0 ? "locked" : ""}">
            <button class="smod-pick" data-act="pickmod" data-skill="${s.id}" data-mod="${m.id}">${esc(m.name)}${ml ? ` · ${ml}` : ""}${live ? " · Active" : on ? " · selected" : ""}${mLocked ? ` · Lv ${mNeed}` : ""}</button>
            <span class="smod-b">${esc(m.blurb)}${m.effect && ml ? ` · ${esc(m.effect(ml, Math.max(1, lvl)))}` : ""}</span>
            ${on && ml <= 0 ? `<div class="smod-need">Not learned yet — tap Learn (1 skill point) or this does nothing in combat.</div>` : ""}
            ${mLocked && ml > 0 ? `<div class="smod-need">You already have points in this modifier and it still works. More points require level ${mNeed}.</div>` : ""}
            <button class="gbtn slim ${on && ml <= 0 && canM.ok ? "hot" : ""}" data-act="learnmod" data-skill="${s.id}" data-mod="${m.id}" ${canM.ok ? "" : "disabled"}>${canM.ok ? (ml ? "Add point" : "Learn") : esc(canM.why ?? "")}</button>
            ${ml > 0 ? `<button class="gbtn dim slim" data-act="unmod" data-mod="${m.id}">−</button>` : ""}
          </div>`;
        }).join("")}</div>` : ""}
        <div class="ibtns">
          <button class="gbtn" data-act="learn" data-id="${s.id}" ${can.ok ? "" : "disabled"}>${can.ok ? (g.hardLevel(s.id) ? "Add point" : "Learn") : esc(can.why ?? "")}</button>
          ${(p.skills[s.id] ?? 0) > 0 ? `<button class="gbtn dim" data-act="unskill" data-id="${s.id}" aria-label="Remove a point">− Point</button>` : ""}
        </div>
        ${slotBtns}`;
    }
    return `
      <div class="stree">
        <div class="stabs">${tabs}</div>
        <div class="sgrid"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}</div>
      </div>
      <div class="sdetail">
        <div class="spts ${p.skillPoints ? "has" : ""}">${p.skillPoints} skill point${p.skillPoints === 1 ? "" : "s"}</div>
        ${detail}
      </div>`;
  }


  /** v1.33: Wizard-only skill panel. Other classes still use skillsHtml()'s tree grid. */
  private wizardSkillsHtml() {
    const g = this.game();
    const p = g.player;
    const myTabs = CLASS_TABS[p.cls];
    if (!myTabs.includes(this.skillTab)) {
      this.skillTab = myTabs[0];
      this.selSkill = SKILLS.find((s) => s.tab === this.skillTab)!.id;
      this.selMod = null;
    }
    if (this.selSkill && SKILL_BY_ID[this.selSkill]?.tab !== this.skillTab) {
      this.selSkill = SKILLS.find((s) => s.tab === this.skillTab)!.id;
      this.selMod = null;
    }
    const tabNames: Record<string, string> = { wbasic: "Basic", wcombat: "Combat", wutility: "Utility", wultimate: "Ultimates", bbasic: "Basic", bcombat: "Combat", butility: "Utility", bultimate: "Ultimates" };
    const tabIndex = myTabs.indexOf(this.skillTab);
    const pageEdge = tabIndex <= 0 ? "edge-first" : tabIndex >= myTabs.length - 1 ? "edge-last" : "edge-mid";
    const tabs = myTabs
      .map((t) => {
        const need = treeUnlockLevel(p.cls, t);
        const locked = need > 1 && p.level < need;
        const on = t === this.skillTab;
        return `<button type="button" class="wtree ${on ? "on" : ""} ${locked ? "locked" : ""}" data-act="stree" data-tree="${t}">
          <span>${tabNames[t] ?? TAB_NAMES[t]}</span>
          ${locked ? `<span class="lvl">Lv ${need}</span>` : ""}
        </button>`;
      })
      .join("");
    const list = SKILLS.filter((s) => s.tab === this.skillTab);
    const rows = list
      .map((s) => {
        const hard = g.hardLevel(s.id);
        const lvl = g.skillLevel(s.id);
        const locked = p.level < skillUnlockLevel(s) && hard <= 0;
        const can = g.canLearn(s.id);
        const picked = this.selSkill === s.id && !this.selMod;
        const rowOn = this.selSkill === s.id;
        const badge = hard || lvl ? `<span class="sl">${lvl}</span>` : locked ? `<span class="sl need">Lv ${skillUnlockLevel(s)}</span>` : "";
        const mods = modsInUnlockOrder(s)
          .map((m) => {
            const ml = p.modPts?.[m.id] ?? 0;
            const need = modUnlockLevel(s, m.id);
            const mLocked = p.level < need && ml <= 0;
            const live = g.modOn(s.id, m.id);
            const canM = g.canLearnMod(s.id, m.id);
            const on = this.selSkill === s.id && this.selMod === m.id;
            const rank = ml ? `<span class="sl">${ml}</span>` : "";
            return `<button type="button" class="wmod ${m.elem ?? "rage"} ${mLocked ? "locked" : ""} ${live ? "live" : ""} ${canM.ok && !live ? "can" : ""} ${on ? "on" : ""}" data-act="selmod" data-skill="${s.id}" data-mod="${m.id}">
              <span class="ico">${m.elem ? ELEM_ICON[m.elem] : RAGE_ICON}${rank}</span>
              <span class="nm">${esc(m.name)}</span>
              <span class="meta">Lv ${need}</span>
            </button>`;
          })
          .join("");
        return `<div class="wrow ${rowOn ? "on" : ""}">
          <button type="button" class="wskill ${hard || lvl ? "learned" : ""} ${locked ? "locked" : ""} ${can.ok ? "can" : ""} ${picked ? "picked" : ""}" data-act="skill" data-id="${s.id}">
            <span class="sg">${s.glyph}${badge}</span>
            <span class="sn">${esc(s.name)}</span>
          </button>
          <div class="wmods">${mods}</div>
        </div>`;
      })
      .join("");

    let detail = `<div class="hint">Pick a skill.</div>`;
    const s = this.selSkill ? SKILL_BY_ID[this.selSkill] : null;
    const selMod = s && this.selMod ? s.mods?.find((m) => m.id === this.selMod) : null;
    if (s && selMod) {
      const ml = p.modPts?.[selMod.id] ?? 0;
      const need = modUnlockLevel(s, selMod.id);
      const locked = p.level < need && ml <= 0;
      const live = g.modOn(s.id, selMod.id);
      const canM = g.canLearnMod(s.id, selMod.id);
      const why = canM.ok ? "" : (canM.why ?? "");
      // v1.39: modifiers without Wizard panel copy (the Berserker's) show their own effect text, now and at the next rank
      const sl1 = Math.max(1, g.skillLevel(s.id));
      const now = modNow(selMod.id, Math.max(1, ml), g.skillLevel(s.id)) || (selMod.effect?.(Math.max(1, ml), sl1) ?? "");
      const nextTxt = ml > 0 ? selMod.effect?.(ml + 1, sl1) : undefined;
      // v1.61: when the next rank changes nothing you can see, say so (a flat modifier) instead of showing no line at all
      const next = modNext(selMod.id, ml, g.skillLevel(s.id)) || (nextTxt && nextTxt !== now ? `Next rank: ${nextTxt}` : ml > 0 && ml < MAX_SKILL_LVL ? "Next rank: no change to this modifier's effect yet" : "");
      const elem = selMod.elem ?? "fire";
      detail = `
        <div class="dscroll">
          <div class="iname"><span class="kind-tag ${selMod.elem ? elem : "rage"}">${selMod.elem ? ELEM_WORD[elem] : "Rage"}</span>${esc(selMod.name)}</div>
          <div class="itype">Modifier of ${esc(s.name)} · ${live ? `Active · Level ${ml}` : ml ? `Level ${ml}` : "Not learned"}</div>
          <div class="sblurb">${esc(selMod.blurb)}</div>
          ${ml ? `<div class="seff">Now: ${esc(now)}</div>` : `<div class="seff">At rank 1: ${esc(now)}</div>`}
          ${next ? `<div class="seff next">${esc(next)}</div>` : ""}
          <div class="sreq ${locked ? "bad" : ""}">Required level: ${need}</div>
          ${ml > 0 && p.level < need ? `<div class="sreq">You already have points in this modifier and it still works. More points require level ${need}.</div>` : ""}
          ${!ml && !locked ? `<div class="hint">Tap Learn to spend a skill point and turn it on in combat.</div>` : ""}
        </div>
        <div class="ibtns">
          <button class="gbtn ${canM.ok && !ml ? "hot" : ""}" data-act="learnmod" data-skill="${s.id}" data-mod="${selMod.id}" ${canM.ok ? "" : "disabled"}>${canM.ok ? (ml ? "Add point" : "Learn") : esc(why)}</button>
          ${ml > 0 ? `<button class="gbtn dim" data-act="unmod" data-mod="${selMod.id}" aria-label="Remove a point">− Point</button>` : ""}
        </div>`;
    } else if (s) {
      const lvl = g.skillLevel(s.id);
      const hard = g.hardLevel(s.id);
      const can = g.canLearn(s.id);
      const cap = p.level >= s.reqLvl && Math.min(MAX_SKILL_LVL, 1 + p.level - s.reqLvl) < MAX_SKILL_LVL ? ` (cap ${1 + p.level - s.reqLvl} at your level)` : "";
      const res = s.implemented && s.resCost ? ` · ${g.resourceName()} ${s.resCost(Math.max(1, lvl))}` : s.implemented && s.resGain ? ` · +${s.resGain(Math.max(1, lvl))} ${g.resourceName()} on hit` : "";
      const now = skillNow(s.id, Math.max(1, lvl)) || (s.effect?.(Math.max(1, lvl)) ?? "");
      const nextTxt = s.effect && lvl > 0 && lvl < MAX_SKILL_LVL ? s.effect(lvl + 1) : "";
      const next = skillNext(s.id, lvl) || (nextTxt && nextTxt !== now ? `Next level: ${nextTxt}` : "");
      const onMain = p.mainAtk === s.id;
      const mainBtn = s.kind === "active" && s.implemented && (lvl || isBasic(s.id)) ? `<button class="slotb mainb ${onMain ? "on" : ""}" data-act="mainatk" data-id="${onMain ? "" : s.id}" aria-label="Main attack button">⚔${onMain ? " ✓" : ""}</button>` : "";
      const slotBtns =
        s.kind === "active" && s.implemented && (lvl || isBasic(s.id))
          ? `<div class="assign"><span>Button:</span>${Array.from({ length: SKILL_SLOTS }, (_, i) => i)
              .map((i) =>
                p.slots[i] === s.id
                  ? `<button class="slotb on" data-act="unassign" data-slot="${i}">${i + 1} ✓</button>`
                  : `<button class="slotb" data-act="assign" data-slot="${i}" data-id="${s.id}">${i + 1}</button>`,
              )
              .join("")}${mainBtn}</div>`
          : "";
      const granted =
        lvl > hard
          ? `<div class="sfrom">${hard ? `${hard} point${hard === 1 ? "" : "s"} + <b>${lvl - hard} from items</b>` : `<b>Granted by your gear (+${lvl})</b>. It goes away if you take the item off, and doesn't open the skills after it.`}</div>`
          : "";
      detail = `
        <div class="dscroll">
          <div class="iname">${s.glyph} ${esc(s.name)}</div>
          <div class="itype">${s.kind === "passive" ? "Passive" : "Active"} · Level ${lvl}/${MAX_SKILL_LVL}${cap}${res}</div>
          ${granted}
          <div class="sblurb">${esc(s.blurb)}</div>
          ${s.implemented ? `${lvl ? `<div class="seff">Now: ${esc(now)}</div>` : `<div class="seff">At level 1: ${esc(now)}</div>`}${next ? `<div class="seff next">${esc(next)}</div>` : ""}` : `<div class="seff soon">Coming soon</div>`}
          <div class="sreq ${p.level < skillUnlockLevel(s) ? "bad" : ""}">Required level: ${skillUnlockLevel(s)}</div>
          ${hard > 0 && p.level < skillUnlockLevel(s) ? `<div class="sreq">You already have points in this skill and can still use it. More points require level ${skillUnlockLevel(s)}.</div>` : ""}
        </div>
        <div class="ibtns">
          <button class="gbtn ${can.ok && !hard ? "hot" : ""}" data-act="learn" data-id="${s.id}" ${can.ok ? "" : "disabled"}>${can.ok ? (hard ? "Add point" : "Learn") : esc(can.why ?? "")}</button>
          ${hard > 0 ? `<button class="gbtn dim" data-act="unskill" data-id="${s.id}" aria-label="Remove a point">− Point</button>` : ""}
        </div>
        ${slotBtns}`;
    }

    return `
      <div class="wpanel">
        <div class="wtrees">${tabs}</div>
        <div class="wpage ${pageEdge}">
          <div class="wlist${list.length >= 4 ? " four" : ""}">${rows}</div>
          <div class="sdetail wdetail">
            <div class="spts ${p.skillPoints ? "has" : ""}">${p.skillPoints} skill point${p.skillPoints === 1 ? "" : "s"}</div>
            ${detail}
          </div>
        </div>
      </div>`;
  }

  // ------------------------------------------------------------ settings (v1.64: left rail of categories, game-UI kit in gameui.ts)
  private suTab: SuTab = "game";
  private suAcc = new Set<string>();
  /** the one open patch-note bar (version): the newest by default, "" = all collapsed (set again every time About opens) */
  private suPatch = PATCH_NOTES[0].version;
  private suConfirm = "";

  /** the whole Settings tab: a left rail of categories (like the shop's) and one pane */
  private settingsHtml(): string {
    return `<nav class="gu-rail" role="tablist" aria-label="Settings">${SU_TABS.map(
      ([k, ic, n]) => `<button class="gu-rt ${k === this.suTab ? "on" : ""} ${k === "danger" ? "danger" : ""}" role="tab" aria-selected="${k === this.suTab}" data-act="su-tab" data-t="${k}"><i>${ic}</i><span>${n}</span></button>`,
    ).join("")}</nav>
    <div class="gu-pane" id="gu-pane">${this.suPane(this.suTab)}</div>`;
  }

  private suPane(t: SuTab): string {
    switch (t) {
      case "game": return this.suGame();
      case "sound": return this.suSound();
      case "saves": return this.suSaves();
      case "season": return this.suSeason();
      case "stats": return this.suStats();
      case "about": return this.suAbout();
      default: return this.suDanger();
    }
  }

  private suGame(): string {
    const s = this.settings;
    const g = this.game();
    const pot =
      gToggle("Auto health potion", `Drinks one at or below ${s.autoHpAt}% life`, s.autoHp, "toggle", "autoHp") +
      gStepper("Drink at", s.autoHpAt, 5, 50, 5, { actStep: "hpat", actSet: "hpset", off: !s.autoHp }) +
      (g.hasResourceBar() ? "" : gToggle("Auto mana potion", "Out of mana: hold a skill 0.3 s, or press it twice within 1.5 s", s.autoMp, "toggle", "autoMp"));
    const town = g.inTown ? "" : gFrame("Town", `<button class="gbtn town" data-act="recall">⌂ Return to Town</button>`, { icon: "⌂" });
    return gFrame("Potions", pot, { icon: "⚗" }) + town;
  }

  private suSound(): string {
    const s = this.settings;
    const snd = gToggle("Sound", "Sound effects", s.sound, "toggle", "sound") +
      `<div class="gu-row gu-test"><button class="gbtn" data-act="testsnd">🔊 Test sound</button><small id="sndstate">${this.soundText(this.hooks.soundState())}</small></div>`;
    const scr = gToggle("Screen shake", "Shake on big hits", s.shake, "toggle", "shake") + gToggle("Item labels", "Show item names on the ground", s.labels, "toggle", "labels");
    const ctl = gToggle("Show joystick", "Draw the movement stick where your thumb lands", s.showJoystick, "toggle", "showJoystick") +
      `<p class="gu-help">Left side: put a thumb down anywhere and drag to move. Right side: tap or hold ⚔ to attack; the three small buttons are your skills.</p>`;
    return gFrame("Sound", snd, { icon: "🔊" }) + gFrame("Screen", scr, { icon: "◈" }) + gFrame("Touch controls", ctl, { icon: "☝", cls: "span2" });
  }

  private suSaves(): string {
    const sv = this.hooks.save;
    const last = sv.lastSaved();
    const fileAt = sv.lastFileBackup();
    const baks = sv.backups();
    const when = (t: number) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    let main = `<div class="gu-line">${sv.canSave() ? `Last saved <b id="lastsaved">${last ? new Date(last).toLocaleTimeString() : "not yet"}</b>` : `<span class="bad">Saving paused: this device has a save from a newer version. Reload to update.</span>`}</div>
      <div class="gu-btns"><button class="gbtn hot" data-act="exp-share">📁 Back up to Files</button><label class="gbtn filebtn">Restore from file<input type="file" id="impfile"/></label></div>
      <div class="gu-line" id="filebak-at">Last file backup: <b>${fileAt ? when(fileAt) : "never"}</b>${fileAt && Date.now() - fileAt > 864e5 ? ` <span class="bad">· over a day ago</span>` : ""}</div>`;
    let more = `<div class="gu-btns"><button class="gbtn dim" data-act="exp-copy">Copy save code</button><button class="gbtn dim" data-act="imp-open">Paste a code…</button></div>`;
    if (this.saveMsg) more += `<div class="savemsg">${esc(this.saveMsg)}</div>`;
    if (this.exportShown) more += `<textarea id="expcode" class="codebox" readonly rows="3">${esc(this.exportShown)}</textarea>`;
    if (this.importOpen) {
      const pend = this.importPending;
      more += pend
        ? `<div class="savemsg">Replace your level ${this.game().player.level} hero with this level ${pend.player.level} hero (${pend.player.gold} gold, deepest ${whereLabel(pend.maxFloor)})? Your current hero goes into the backups.</div>
           <div class="gu-btns"><button class="gbtn" data-act="imp-yes">Replace</button><button class="gbtn dim" data-act="imp-no">Cancel</button></div>`
        : `<textarea id="impcode" class="codebox" rows="3" placeholder="Paste a save code here">${esc(this.importText)}</textarea>
           <div class="gu-btns"><button class="gbtn" data-act="imp-paste">Paste</button><button class="gbtn" data-act="imp-go">Load this code</button></div>`;
    }
    if (baks.length) more += `<div class="gu-baks"><span>Backups on this device</span>${baks.map((b) => `<button class="gbtn dim bak" data-act="bak" data-key="${b.key}">Lv ${b.level} · ${b.savedAt ? when(b.savedAt) : "?"}</button>`).join("")}</div>`;
    const why = gAcc("why-backup", "Why back up?", this.suAcc.has("why-backup"), `<p class="gu-help">Your hero saves on this device after every change and when you leave the app. On iPhone, add the game to your Home Screen so Safari doesn’t clear it, and tap Back up to Files now and then (Save to Files → iCloud Drive) so your hero survives a lost or reset phone.</p>`);
    let out = gFrame("Your hero's save", main + why, { icon: "📁" }) + gFrame("Codes & backups", more, { icon: "⌗" });
    const cl = sv.cloud;
    if (cl) {
      let c = "";
      if (cl.signedIn())
        c += `<div class="gu-line">Signed in as ${esc(cl.email())} · <span id="cloudstat">${esc(cl.status())}</span></div><div class="gu-btns"><button class="gbtn" data-act="cloud-sync">Sync now</button><button class="gbtn dim" data-act="cloud-out">Sign out</button></div>`;
      else if (this.cloudStep === "code")
        c += `<div class="gu-line">We emailed a 6-digit code to ${esc(this.cloudEmail)}.</div><div class="gu-btns"><input id="cloud-code" class="codebox" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456"/><button class="gbtn" data-act="cloud-verify">Sign in</button><button class="gbtn dim" data-act="cloud-back">Back</button></div>`;
      else
        c += `<div class="gu-line">Sign in with your email to keep your hero in sync across devices.</div><div class="gu-btns"><input id="cloud-email" class="codebox" type="email" autocomplete="email" placeholder="you@example.com" value="${esc(this.cloudEmail)}"/><button class="gbtn" data-act="cloud-send">Email me a code</button></div>`;
      if (this.cloudMsg) c += `<div class="savemsg">${esc(this.cloudMsg)}</div>`;
      out += gFrame("Cloud save", c, { icon: "☁", cls: "span2" });
    }
    return out;
  }

  private suSeason(): string {
    const n = this.hooks.classicHeroes?.() ?? 0;
    const g = this.game();
    const p = g.player;
    const cur = `<div class="gu-hero"><b>${esc(p.name)}</b><span>Level ${p.level} ${CLASS_NAME[p.cls]} · ${floorLabel(g.floor)}</span></div>
      <div class="gu-btns"><button class="gbtn hot" data-act="heroes">👥 Change hero / New hero</button></div>`;
    const seas = `<div class="gu-season"><span class="gu-pill">Season 2</span><span>Wizard · Berserker · Wildlance</span></div>
      <p class="gu-help">Season 2 heroes and the stash chest are kept apart from Classic. ${n ? `Your ${n} Barbarian, Amazon or Sorceress hero${n === 1 ? " is" : "es are"} in Classic.` : "The stash chest in camp is shared by all your Season 2 heroes."}</p>
      <div class="gu-btns"><button class="gbtn sp-classicbtn" data-act="classic">Classic <small>Season 1 ›</small></button></div>`;
    return gFrame("Current hero", cur, { icon: "♞" }) + gFrame("Season", seas, { icon: "✦" });
  }

  private suStats(): string {
    const st = this.hooks.stats;
    let s = "";
    if (st) {
      s += gToggle("Share my play stats", st.enabled() ? "On: shared with the developer under your nickname" : "Off: nothing is recorded or sent", st.enabled(), "stats-toggle");
      if (st.enabled()) s += `<div class="gu-line" id="statsinfo">${esc(st.info())}</div>`;
      s += gAcc("what-shared", "What is shared?", this.suAcc.has("what-shared"), `<p class="gu-help">Part of playing: the game records how you play (time played, floors, deaths, kills, crafts, gold, your gear and skills) and shares it with the developer under a nickname, so the game can be balanced. No email, name or location. Turn it off any time; that also wipes what was stored here.</p>`);
    }
    const nick = st?.share ? this.suNick(st.share) : `<div class="gu-line">Open the player stats dashboard.</div><div class="gu-btns"><button class="gbtn hot" data-act="mx-dash">📊 Dashboard</button></div>`;
    return (st ? gFrame("Play stats", s, { icon: "📊" }) : "") + gFrame("Nickname & dashboard", nick, { icon: "✎" });
  }

  /** nickname + dashboard (the delete lives in the Danger Zone) */
  private suNick(sh: NonNullable<NonNullable<UiHooks["stats"]>["share"]>): string {
    const s = sh.state();
    const busy = this.mxBusy ? " disabled" : "";
    let h = "";
    if (this.mxMode === "nick")
      h += `<div class="gu-line">${s.joined ? "Pick a new nickname." : "Your stats are shared under a nickname."} 2 to 20 letters, numbers, spaces or . _ -</div>
        <div class="gu-btns mxform"><input id="mx-nick" class="codebox" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="Nickname" aria-label="Nickname" value="${esc(s.joined ? s.nickname : "")}"/></div>
        <div class="gu-btns"><button class="gbtn" data-act="mx-save"${busy}>Save nickname</button><button class="gbtn dim" data-act="mx-cancel"${busy}>Cancel</button></div>`;
    else
      h += `<div class="gu-line">${s.joined ? `Nickname: <b>${esc(s.nickname)}</b>` : "No nickname yet. Stats wait on this device until you choose one."}</div>
        <div class="gu-btns"><button class="gbtn${s.joined ? " dim" : ""}" data-act="mx-open">${s.joined ? "Change nickname" : "Choose a nickname"}</button><button class="gbtn hot" data-act="mx-dash">📊 Dashboard</button></div>`;
    if (this.mxMsg) h += `<div class="savemsg">${esc(this.mxMsg)}</div>`;
    return h;
  }

  private suAbout(): string {
    const ver = gFrame(`Ember Crypt v${GAME_VERSION}`, `<div class="gu-line">Season 2 · all art made in code for this game.</div>`, { icon: "✦" });
    // James (Dec 8): the full running list, every version as its own bar, all collapsed until tapped; one bar open at a time
    const notes = PATCH_NOTES.map((r) =>
      gPatchBar(r.version, r.date ?? "", this.suPatch === r.version, () => `<div class="gu-pnt">${esc(r.title)}</div><ul class="gu-ul">${r.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`),
    ).join("");
    const how = HOW_TO.map(([k, t, body]) => gAcc(`htp-${k}`, t, this.suAcc.has(`htp-${k}`), body.map((x) => `<p class="gu-help">${x}</p>`).join(""))).join("");
    // the notes sit in the right column from the top, so the open newest note is on screen the moment About opens
    return `<div class="gu-col">${ver}${gFrame("How to play", how, { icon: "❓" })}</div>` + gFrame(`Patch notes · ${PATCH_NOTES.length} versions`, notes, { icon: "📜", cls: "gu-notes" });
  }

  private suDanger(): string {
    const st = this.hooks.stats;
    const c = this.suConfirm;
    const rows =
      gDanger("reset", "Start this hero over", "Your level, gear and skills are wiped. The old hero goes into Backups (Saves).", "Start over…", c === "reset", "Yes, start over") +
      gDanger("repair", "Repair & reload", "Clears this app's cached game files and reloads. Your saves are not touched.", "Repair…", c === "repair", "Yes, repair and reload");
    let data = "";
    if (st) {
      const sh = st.share?.state();
      if (st.enabled()) data += gDanger("clear", "Clear stored stats", "Deletes the play stats waiting on this device. Nothing already sent is touched.", "Clear…", c === "clear", "Yes, clear them");
      if (sh?.joined) {
        data += this.mxMode === "delete"
          ? `<div class="gu-confirm" role="alertdialog"><b>Delete my shared data?</b><p>Deletes everything shared under <b>${esc(sh.nickname)}</b> from the stats server and stops sharing. Your hero and saves on this device are not touched.</p><div class="gu-btns"><button class="gu-dbtn hot" data-act="mx-del"${this.mxBusy ? " disabled" : ""}>Yes, delete and stop</button><button class="gbtn dim" data-act="mx-cancel"${this.mxBusy ? " disabled" : ""}>Keep sharing</button></div></div>`
          : `<div class="gu-row gu-drow"><span class="gu-tl">Delete my shared data<small>Removes everything shared under ${esc(sh.nickname)} and turns sharing off.</small></span><button class="gu-dbtn" data-act="mx-del">Delete…</button></div>`;
      }
    }
    return gFrame("This hero & this app", rows, { icon: "☠", cls: "danger" }) + (data ? gFrame("Your stats data", data, { icon: "☠", cls: "danger" }) : "");
  }

  /** the boot screen's Repair & reload, for the Danger Zone: Season 2's own worker and caches only (never Classic's) */
  private suRepair() {
    const go = () => location.replace(location.pathname + "?r=" + Date.now());
    const p: Promise<unknown>[] = [];
    try {
      if (navigator.serviceWorker) p.push(navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.filter((r) => !/\/classic\/$/.test(r.scope)).map((r) => r.unregister()))));
    } catch { /* no worker */ }
    try {
      if (window.caches) p.push(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.indexOf("ember-crypt-classic-") !== 0).map((k) => caches.delete(k)))));
    } catch { /* no cache API */ }
    void Promise.all(p).then(go, go);
  }

  /** Update the "Last saved" time without redrawing the panel. */
  savedChanged() {
    const el = this.panel.querySelector("#lastsaved");
    const t = this.hooks.save.lastSaved();
    if (el && t) el.textContent = new Date(t).toLocaleTimeString();
  }

  private async saveAction(act: string, el: HTMLElement) {
    const sv = this.hooks.save;
    this.saveMsg = "";
    if (act === "exp-copy") {
      const code = sv.exportCode();
      let ok = false;
      try {
        await navigator.clipboard.writeText(code);
        ok = true;
      } catch {
        /* no clipboard permission: show the code to copy by hand */
      }
      this.exportShown = ok ? "" : code;
      this.saveMsg = ok ? `Save code copied (${Math.round(code.length / 1024)} KB). Paste it somewhere safe, like Notes.` : "Copy the code below (tap it, Select All, Copy).";
    } else if (act === "exp-share" || act === "exp-file") {
      // v0.8.3: a real .embercrypt file through the share sheet (Save to Files / iCloud Drive), else a download
      const name = sv.fileName();
      const json = sv.exportJson();
      const file = new File([json], name, { type: "application/json" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (act === "exp-share" && nav.share && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: "Ember Crypt save" });
          sv.markFileBackup();
          this.saveMsg = `Backed up as ${name}. Restore from file brings it back on any device.`;
        } catch (e) {
          this.saveMsg = (e as Error)?.name === "AbortError" ? "Backup cancelled." : `Couldn't open the share sheet (${(e as Error)?.message ?? e}). Try again, or use Copy save code.`;
        }
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        sv.markFileBackup();
        this.saveMsg = `Saved ${name} to your downloads. Keep it somewhere safe (Files, iCloud Drive).`;
      }
    } else if (act === "imp-open") {
      this.importOpen = !this.importOpen;
      this.importPending = null;
    } else if (act === "imp-paste") {
      try {
        this.importText = (await navigator.clipboard.readText()).trim();
      } catch {
        this.saveMsg = "Couldn't read the clipboard. Tap the box, then Paste.";
      }
      if (this.importText) {
        const d = sv.importCode(this.importText);
        if (d) this.importPending = d;
        else this.saveMsg = sv.whyNot?.() || "The clipboard doesn't hold an Ember Crypt save code.";
      }
    } else if (act === "imp-go") {
      const d = sv.importCode(this.importText);
      if (d) this.importPending = d;
      else this.saveMsg = sv.whyNot?.() || "That code isn't a valid Ember Crypt save.";
    } else if (act === "imp-yes" && this.importPending) {
      const d = this.importPending;
      this.importPending = null;
      this.importOpen = false;
      this.importText = "";
      sv.replace(d);
      this.toast(`Loaded your level ${d.player.level} hero. Your previous hero is in Backups.`);
      return;
    } else if (act === "imp-no") {
      this.importPending = null;
      this.importOpen = false;
    } else if (act === "bak") {
      const d = sv.loadBackup(el.dataset.key!);
      if (d) {
        this.importOpen = true;
        this.importPending = d;
      }
    }
    if (this.openTab) this.renderPanel();
    const box = this.panel.querySelector<HTMLTextAreaElement>("#expcode");
    if (box) {
      box.focus();
      box.select();
      box.setSelectionRange(0, box.value.length);
    }
  }

  // v1.11: nickname, dashboard and deleting what was shared
  private mxMode: "" | "nick" | "delete" = "";
  private mxMsg = "";
  private mxBusy = false;
  private async shareAction(act: string, el: HTMLElement) {
    void el;
    if (act === "mx-dash") {
      this.hooks.dashboard();
      return;
    }
    const sh = this.hooks.stats?.share;
    if (!sh || this.mxBusy) return;
    this.mxMsg = "";
    if (act === "mx-open") this.mxMode = "nick";
    else if (act === "mx-cancel") this.mxMode = "";
    else if (act === "mx-del" && this.mxMode !== "delete") this.mxMode = "delete";
    else if (act === "mx-save" || act === "mx-del") {
      const nick = this.panel.querySelector<HTMLInputElement>("#mx-nick")?.value.trim() ?? "";
      if (act === "mx-save" && !nick) this.mxMsg = "Enter a nickname.";
      else {
        this.mxBusy = true;
        this.mxMsg = "Working…";
        this.renderPanel();
        const err = act === "mx-save" ? await sh.setNickname(nick) : await sh.deleteMine();
        this.mxBusy = false;
        this.mxMsg = err ?? (act === "mx-save" ? "Nickname saved." : "Deleted. Nothing of yours is on the stats server, and sharing is off.");
        if (!err) this.mxMode = "";
      }
    }
    if (this.openTab === "settings") this.renderPanel();
  }
  private cloudStep: "email" | "code" = "email";
  private cloudEmail = "";
  private cloudMsg = "";
  private async cloudAction(act: string) {
    const cl = this.hooks.save.cloud;
    if (!cl) return;
    this.cloudMsg = "";
    const val = (id: string) => this.panel.querySelector<HTMLInputElement>(id)?.value.trim() ?? "";
    if (act === "cloud-send") {
      const email = val("#cloud-email");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) this.cloudMsg = "Enter your email address.";
      else {
        this.cloudEmail = email;
        this.cloudMsg = "Sending…";
        this.renderPanel();
        const err = await cl.sendCode(email);
        this.cloudMsg = err ? `Couldn't send the code: ${err}` : "";
        if (!err) this.cloudStep = "code";
      }
    } else if (act === "cloud-verify") {
      const err = await cl.verify(this.cloudEmail, val("#cloud-code"));
      if (err) this.cloudMsg = `That code didn't work: ${err}`;
      else {
        this.cloudStep = "email";
        this.cloudMsg = await cl.syncNow();
      }
    } else if (act === "cloud-sync") this.cloudMsg = await cl.syncNow();
    else if (act === "cloud-out") {
      cl.signOut();
      this.cloudMsg = "Signed out. Your hero stays on this device.";
    } else if (act === "cloud-back") this.cloudStep = "email";
    if (this.openTab === "settings") this.renderPanel();
  }

  /** File chosen in the import box. */
  private async importFile(f: File) {
    const text = await f.text();
    const d = this.hooks.save.importCode(text);
    this.importOpen = true;
    if (d) this.importPending = d;
    else {
      this.importOpen = false;
      this.saveMsg = this.hooks.save.whyNot?.() || "That file isn't a valid Ember Crypt save.";
    }
    if (this.openTab) this.renderPanel();
  }

}

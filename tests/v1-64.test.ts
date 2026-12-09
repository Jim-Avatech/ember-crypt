// v1.64: Settings rebuilt as a left tab rail on the game-UI kit (src/gameui.ts); patch notes as dated bars; duplicates removed.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { gAcc, gDanger, gDate, gFrame, gPatchBar, gStepper, gToggle } from "../src/gameui";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import mainSrc from "../src/main.ts?raw";
import cssSrc from "../src/styles.css?raw";
import heroesSrc from "../src/heroes.ts?raw";

const fn = (name: string) => uiSrc.match(new RegExp(`private ${name}\\([\\s\\S]*?^  \\}`, "m"))?.[0] ?? "";

describe("v1.64 release", () => {
  it("version 1.64 or newer, its dated patch note in plain words, cache v101 or newer, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.64);
    const n = PATCH_NOTES.find((x) => x.version === "1.64")!;
    expect(n.version).toBe("1.64");
    expect(n.date).toBe("2026-12-08");
    const t = n.notes.join(" ");
    expect(t).toMatch(/Settings/);
    expect(t).toMatch(/Danger Zone/);
    expect(t).toMatch(/Wizard, the Berserker and the Wildlance/);
    expect(t).toMatch(/saves are safe/i);
    expect(swSrc).toMatch(/const SHELL = "ember-crypt-shell-v(?:\d{4}|[1-9]\d{2})"/);
    expect(SAVE_VERSION).toBe(8);
  });
  it("every version has a ship date, and dates never go backwards from newest to oldest", () => {
    expect(PATCH_NOTES.filter((r) => !/^\d{4}-\d{2}-\d{2}$/.test(r.date)).map((r) => r.version)).toEqual([]);
    for (let i = 1; i < PATCH_NOTES.length; i++) expect(PATCH_NOTES[i].date <= PATCH_NOTES[i - 1].date, PATCH_NOTES[i].version).toBe(true);
  });
});

describe("game-UI kit", () => {
  it("toggle is a switch with a visible ON/OFF state", () => {
    expect(gToggle("Sound", "x", true, "toggle", "sound")).toMatch(/aria-pressed="true"|aria-checked="true"/);
    expect(gToggle("Sound", "x", false, "toggle", "sound")).toMatch(/OFF/);
    expect(gToggle("Sound", "x", true, "toggle", "sound")).toMatch(/ON/);
  });
  it("stepper marks the current notch and every notch is a tap target", () => {
    const h = gStepper("Auto health at", 20, 10, 30, 10, { actStep: "hpstep", actSet: "hpset" });
    expect((h.match(/data-v="/g) ?? []).length).toBe(3);
    expect((h.match(/gu-notch on/g) ?? []).length).toBe(2); // 10 and 20 are lit, 30 is not
    expect(h).toContain('data-v="30"');
  });
  it("danger rows ask first: the confirm box has Keep playing and a separate Yes button", () => {
    const asked = gDanger("reset", "Start over", "wipes", "Start over…", true, "Yes, start over");
    expect(asked).toMatch(/gu-confirm/);
    expect(asked).toMatch(/Yes, start over/);
    expect(asked).toMatch(/Keep playing/);
    expect(asked).toMatch(/data-act="su-ok"/);
    const idle = gDanger("reset", "Start over", "wipes", "Start over…", false, "Yes, start over");
    expect(idle).not.toMatch(/su-ok/);
    expect(idle).toMatch(/data-act="su-ask"/);
  });
  it("accordion and frame render, collapsed body is not drawn", () => {
    expect(gAcc("k", "T", false, "<p>hidden</p>")).not.toContain("hidden");
    expect(gAcc("k", "T", true, "<p>shown</p>")).toContain("shown");
    expect(gFrame("Title", "<i>b</i>", { icon: "☠" })).toContain("Title");
  });
  it("formats a Denver day as 'Mon D, YYYY'", () => {
    expect(gDate("2026-12-07")).toBe("Dec 7, 2026");
    expect(gDate("2026-11-25")).toBe("Nov 25, 2026");
  });
  it("patch bar: collapsed has no body (lazy); open has it; aria-expanded follows", () => {
    let built = 0;
    const c = gPatchBar("1.62", "2026-12-07", false, () => (built++, "<p>b</p>"));
    expect(c).toContain('aria-expanded="false"');
    expect(c).toContain("v1.62");
    expect(c).toContain("Dec 7, 2026");
    expect(built).toBe(0);
    const o = gPatchBar("1.62", "2026-12-07", true, () => (built++, "<p>b</p>"));
    expect(o).toContain('aria-expanded="true"');
    expect(o).toContain("<p>b</p>");
    expect(built).toBe(1);
  });
});

describe("Settings screen (left tab rail)", () => {
  const tabs = uiSrc.match(/const SU_TABS[\s\S]*?\];/)?.[0] ?? "";
  it("seven tabs in order: Game, Sound & Screen, Saves, Heroes & Season, Play Stats, About, Danger Zone", () => {
    const names = [...tabs.matchAll(/"([^"]+)"\]/g)].map((m) => m[1]);
    expect(names).toEqual(["Game", "Sound & Screen", "Saves", "Heroes & Season", "Play Stats", "About", "Danger Zone"]);
  });
  it("the old screen, mock B and the ?sui switch are gone", () => {
    expect(uiSrc).not.toMatch(/set-col/);
    expect(uiSrc).not.toMatch(/\bsui=|\?sui|URLSearchParams\([^)]*\)\.get\("sui"\)|suiMode|SUI_B/);
    expect(cssSrc).not.toMatch(/\.set-col|\.savebox|\.srow2|\.notesbox|\.statsbox/);
    expect(uiSrc).not.toMatch(/private shareHtml/);
  });
  it("one Dashboard, one Item Guide and one Artifacts entry: the extras in Settings are removed; top tabs and ✉ stay", () => {
    const settings = uiSrc.slice(uiSrc.indexOf("private settingsHtml"), uiSrc.indexOf("private suRepair"));
    expect((settings.match(/data-act="mx-dash"/g) ?? []).length).toBeLessThanOrEqual(2); // the one button, drawn in its two states (server / no server)
    expect(settings).not.toMatch(/data-tab="guide"|data-tab="arts"|data-act="guide"|data-act="arts"|data-act="report"|✉ Report/);
    expect(uiSrc).toMatch(/data-act="report" aria-label="Report or feedback"/);
    expect(uiSrc).toMatch(/\["guide", "Guide"\]/);
    expect(uiSrc).toMatch(/\["arts", /);
  });
  it("Danger Zone: reset, Repair & reload, clear stats and delete shared data, each asks first", () => {
    const d = fn("suDanger");
    expect(d).toMatch(/gDanger\("reset"/);
    expect(d).toMatch(/gDanger\("repair", "Repair & reload"/);
    expect(d).toMatch(/gDanger\("clear"/);
    expect(d).toMatch(/Delete my shared data/);
    const ok = uiSrc.match(/case "su-ok": \{[\s\S]*?\n      \}/)?.[0] ?? "";
    expect(ok).toMatch(/k === "reset"[\s\S]*newGame/);
    expect(ok).toMatch(/k === "repair"[\s\S]*suRepair/);
    expect(uiSrc).toMatch(/case "su-tab":\s*this\.suTab = [^;]+;\s*this\.suConfirm = "";/); // switching tabs drops a pending confirm
  });
  it("Repair is Season 2 only: it never unregisters Classic's worker or deletes Classic's caches", () => {
    const r = fn("suRepair");
    expect(r).toMatch(/!\/\\\/classic\\\/\$\/\.test\(r\.scope\)/);
    expect(r).toMatch(/indexOf\("ember-crypt-classic-"\) !== 0/);
    expect(r).toMatch(/location\.replace\(location\.pathname \+ "\?r=" \+ Date\.now\(\)\)/);
  });
  it("Classic stays reachable from Heroes & Season (hook wired in main.ts); Season badge shown", () => {
    const s = fn("suSeason");
    expect(s).toMatch(/data-act="classic"/);
    expect(s).toMatch(/Season 2/);
    expect(uiSrc).toMatch(/case "classic":\s*this\.hooks\.classic\?\.\(\);/);
    expect(mainSrc).toMatch(/classic: \(\) => void openClassic\(\)/);
  });
  it("scroll position is kept when a switch or tab is tapped (pane redraw restores scrollTop)", () => {
    const r = uiSrc.match(/private renderPanel0\([\s\S]*?^  \}/m)?.[0] ?? "";
    expect(r).toMatch(/scrollTop/);
    expect(r).toMatch(/#gu-pane/);
  });
  it("About: the newest patch note starts open EVERY time About opens; the rest are collapsed; one open at a time", () => {
    const about = fn("suAbout");
    expect(about).toMatch(/PATCH_NOTES\.map/); // the full list, not the latest few
    expect(about).toMatch(/this\.suPatch === r\.version/);
    expect(uiSrc).toMatch(/private suPatch = PATCH_NOTES\[0\]\.version;/);
    // reset to the newest on: the panel opening, a tab switch into About, and opening Settings by tab
    expect(uiSrc.match(/this\.suPatch = PATCH_NOTES\[0\]\.version;/g)!.length).toBeGreaterThanOrEqual(3);
    expect(uiSrc).toMatch(/if \(this\.suTab === "about"\) this\.suPatch = PATCH_NOTES\[0\]\.version;/);
    // one at a time: tapping a bar sets suPatch to that version (or closes it), never adds to a set
    expect(uiSrc).toMatch(/case "su-pn": \{[\s\S]*this\.suPatch = this\.suPatch === v \? "" : v;/);
    // simulate: render the bars the way suAbout does
    const bars = (open: string) => PATCH_NOTES.map((r) => gPatchBar(r.version, r.date, open === r.version, () => "<p>x</p>"));
    const h = bars(PATCH_NOTES[0].version);
    expect(h.filter((x) => x.includes('aria-expanded="true"')).length).toBe(1);
    expect(h[0]).toContain('aria-expanded="true"');
    expect(h[0]).toContain(`v${PATCH_NOTES[0].version}`);
    expect(h.slice(1).every((x) => x.includes('aria-expanded="false"'))).toBe(true);
  });
  it("How to play describes Wizard, Berserker and Wildlance, not the Classic classes' Season 1 text", () => {
    const how = uiSrc.match(/const HOW_TO[\s\S]*?\n\];/)?.[0] ?? "";
    expect(how).toMatch(/Wizard/);
    expect(how).toMatch(/Berserker/);
    expect(how).toMatch(/Wildlance/);
    expect(how).not.toMatch(/Sorceress|Amazon|Barbarian|Paladin|Necromancer|Druid/);
  });
  it("hero screen still has its Classic button (untouched)", () => {
    expect(heroesSrc).toMatch(/data-hact="classic"/);
  });
});

describe("Classic is untouched", () => {
  it("nothing under public/classic or the classic patch scripts changed in this release's service worker rules", () => {
    expect(swSrc).toMatch(/startsWith\(CLASSIC_PATH\)\) return;/);
    expect(swSrc).toMatch(/mine\(k\)/);
  });
});

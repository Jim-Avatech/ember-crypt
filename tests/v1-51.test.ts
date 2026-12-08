// v1.51: the player dashboard is reachable from Settings and from the home / character-select screen.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import heroesSrc from "../src/heroes.ts?raw";
import mainSrc from "../src/main.ts?raw";
import adminSrc from "../src/admin.ts?raw";

const settingsReturn = uiSrc.match(/return `\s*<div class="set-col">[\s\S]*?<div class="set-col help">/)?.[0] ?? "";
const shareAction = uiSrc.match(/private async shareAction[\s\S]*?^  \}/m)?.[0] ?? "";
const shareHtml = uiSrc.match(/private shareHtml[\s\S]*?^  \}/m)?.[0] ?? "";
const heroOnClick = heroesSrc.match(/private onClick[\s\S]*?^  \}/m)?.[0] ?? "";

describe("v1.51 release", () => {
  it("version, patch note, cache v88 or newer; the save version is checked in the newest release's test", () => {
    const note = PATCH_NOTES.find((n) => n.version === "1.51")!;
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.51);
    expect(note.title).toMatch(/dashboard|home screen/i);
    const txt = note.notes.join(" ");
    expect(txt).toMatch(/Dashboard/);
    expect(txt).toMatch(/home screen|picking your character/i);
    expect(txt).toMatch(/saves are untouched/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(88|[8-9]\d|9\d)))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("v1.51 dashboard entry points", () => {
  it("Settings always has a visible Dashboard button in the left column, not only inside Play stats", () => {
    expect(settingsReturn.length).toBeGreaterThan(200);
    expect(settingsReturn).toMatch(/data-act="mx-dash">📊 Dashboard/);
    expect(settingsReturn).not.toMatch(/st\.share/);
  });

  it("Play stats still has a Dashboard button, and it still appears when there is no share/stats server", () => {
    expect(shareHtml).toMatch(/data-act="mx-dash">📊 Dashboard/);
    expect(uiSrc).toMatch(/st\.share \? this\.shareHtml\(st\.share\) : `[\s\S]*data-act="mx-dash">📊 Dashboard/);
  });

  it("tapping Dashboard from Settings opens the dashboard even if share is missing", () => {
    expect(shareAction).toMatch(/if \(act === "mx-dash"\) \{\s*this\.hooks\.dashboard\(\);\s*return;/);
    const beforeDash = shareAction.slice(0, shareAction.indexOf('act === "mx-dash"'));
    expect(beforeDash).not.toMatch(/if \(!sh/);
  });

  it("the home / character-select screen has a Dashboard button that does not start play", () => {
    expect(heroesSrc).toMatch(/Choose your hero[\s\S]*data-hact="dash">📊 Dashboard/);
    expect(heroOnClick).toMatch(/a === "dash"/);
    expect(heroOnClick).toMatch(/this\.h\.dashboard\(\)/);
    const dashCase = heroOnClick.match(/a === "dash"[\s\S]*?(?=else if)/)?.[0] ?? "";
    expect(dashCase).toMatch(/return;/);
    expect(dashCase).not.toMatch(/hide\(|pick\(/);
  });

  it("both entry points open #/admin, and a build with no stats server gets a clear locked state instead of hiding the button", () => {
    expect(mainSrc).toMatch(/dashboard: \(\) => \{\s*location\.hash = "#\/admin";\s*\}/);
    expect(mainSrc).toMatch(/heroSelect = new HeroSelect\([\s\S]*dashboard: \(\) => \{\s*location\.hash = "#\/admin";/);
    expect(adminSrc).toMatch(/if \(!api\) return drawLocked\("unavailable"\)/);
    expect(adminSrc).toMatch(/The stats server isn't in this build/);
  });
});

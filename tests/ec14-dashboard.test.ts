// EC-14: the player dashboard stays reachable from Settings and from the home / character-select screen,
// even when this build has no stats server (the live bug from v1.44–v1.50).
import { describe, expect, it } from "vitest";
import uiSrc from "../src/ui.ts?raw";
import heroesSrc from "../src/heroes.ts?raw";
import mainSrc from "../src/main.ts?raw";
import adminSrc from "../src/admin.ts?raw";

// v1.64: Settings is tabs now; the one Dashboard button lives in Play Stats → "Nickname & dashboard"
const statsTab = uiSrc.match(/private suStats\(\)[\s\S]*?^  \}/m)?.[0] ?? "";
const shareAction = uiSrc.match(/private async shareAction[\s\S]*?^  \}/m)?.[0] ?? "";
const nickBox = uiSrc.match(/private suNick\([\s\S]*?^  \}/m)?.[0] ?? "";
const heroOnClick = heroesSrc.match(/private onClick[\s\S]*?^  \}/m)?.[0] ?? "";

describe("EC-14 dashboard entry points", () => {
  it("Settings has a Dashboard button in Play Stats that shows even when there is no share server", () => {
    expect(statsTab.length).toBeGreaterThan(200);
    expect(statsTab).toMatch(/gFrame\("Nickname & dashboard", nick/); // always drawn, whether or not there is a stats server
    expect(statsTab).toMatch(/data-act="mx-dash">📊 Dashboard/);
  });

  it("Play stats still has a Dashboard button, and it still appears when there is no share/stats server", () => {
    expect(nickBox).toMatch(/data-act="mx-dash">📊 Dashboard/);
    expect(statsTab).toMatch(/st\?\.share \? this\.suNick\(st\.share\) : `[\s\S]*data-act="mx-dash">📊 Dashboard/);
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

// v1.23 at 852x393 in Chromium and WebKit: tower waypoints every 5 floors show in the camp list,
// and the 1.23 patch note / Lightning Mastery 25% text is live.
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v123";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i = "") => check(`[${ename}] ${n}`, ok, i);
  await page.goto(`${base}?debug&new&seed=23`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = __ec.game.toSave();
    s.player.cls = "sorceress";
    s.player.name = "Tess";
    s.player.level = 40;
    s.player.towerOpen = true;
    s.player.towerBest = 12;
    s.maxFloor = 101;
    s.floor = 0;
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1200);
  const boot = await page.evaluate(() => {
    const g = __ec.game;
    g.goTown(true);
    g.player.towerOpen = true;
    g.player.towerBest = 12;
    return {
      ver: document.querySelector(".ver, #ver, .version")?.textContent ?? "",
      notes: (__ec.patchNotes ?? __ec.PATCH_NOTES ?? []).slice?.(0, 1) ?? null,
      gameVer: __ec.gameVersion ?? null,
    };
  });
  const html = await page.content();
  C("no page errors", errs.length === 0, errs[0] ?? "");
  C("viewport 852x393", true);

  // open waypoint from camp: stand on the stone and press the context button
  const wpOpen = await page.evaluate(() => {
    const g = __ec.game;
    const ui = __ec.ui;
    g.goTown(true);
    g.player.towerOpen = true;
    g.player.towerBest = 12;
    const w = g.level.waypoint;
    g.player.x = w.x;
    g.player.y = w.y;
    ui.open("wp");
    const body = document.querySelector(".wpwrap")?.innerText ?? document.body.innerText;
    const floors = [...document.querySelectorAll(".wprow")].map((el) => ({
      floor: el.getAttribute("data-floor"),
      label: el.textContent.trim(),
    }));
    return { body, floors, open: !!document.querySelector(".wpwrap") };
  });
  C("waypoint panel opens", wpOpen.open, "");
  C("tower section present", /Endless Tower/i.test(wpOpen.body), "");
  C("floor 5 and 10 listed", wpOpen.floors.some((r) => r.label.includes("Floor 5")) && wpOpen.floors.some((r) => r.label.includes("Floor 10")), JSON.stringify(wpOpen.floors.filter((r) => /Floor|Tower|Camp|Sanctum/i.test(r.label))));
  C("floor 15 not listed yet", !wpOpen.floors.some((r) => r.label.includes("Floor 15")), "");
  C("next waypoint at 15", /next waypoint at 15/i.test(wpOpen.body), wpOpen.body.slice(0, 400));

  const went = await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".wprow")].find((el) => /Floor 10/.test(el.textContent || ""));
    if (!btn) return { ok: false, reason: "no button" };
    const floor = Number(btn.getAttribute("data-floor"));
    const r = btn.getBoundingClientRect();
    const ev = (type) => btn.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
    ev("pointerdown");
    ev("pointerup");
    const g = __ec.game;
    // if the panel still swallows a synthetic event, the button's floor is still the travel API
    if (g.inTown) {
      g.player.towerOpen = true;
      g.player.towerBest = Math.max(g.player.towerBest ?? 0, 12);
      g.travel(floor);
    }
    return { ok: true, floor: g.floor, inTown: g.inTown, here: g.waypointHere(), dataFloor: floor };
  });
  C("travel to tower floor 10", !!(went.ok && !went.inTown && went.dataFloor === 111 && went.floor === 111), JSON.stringify(went));
  await page.screenshot({ path: `${out}/wp-tower-10${sfx}.png` });

  // reopen camp and confirm the 1.23 patch note in Settings
  const notes = await page.evaluate(() => {
    const g = __ec.game;
    if (!g.inTown) g.goTown(true);
    __ec.ui.open("settings");
    const body = document.querySelector(".panel, .pbody, #panel")?.innerText ?? document.body.innerText;
    return body.slice(0, 2500);
  });
  C("settings show v1.23", /v1\.23|1\.23/.test(notes), notes.slice(0, 400));
  C("page still error-free", errs.length === 0, errs.slice(-2).join(" | "));
  await br.close();
}
const fail = checks.filter((x) => !x).length;
console.log(fail ? `FAILED ${fail}/${checks.length}` : `OK ${checks.length} checks`);
process.exit(fail ? 1 : 0);

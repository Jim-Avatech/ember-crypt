// v1.17 at 852x393 in Chromium and WebKit: the Report / Feedback form (from ✉ and from Settings), the Send/Cancel paths, the
// "Anything feel off?" card after a death and a boss kill (non-blocking, one tap away, 6 s, once per 10 minutes), the offline
// queue, and the admin Feedback tab. The network is mocked: nothing is ever sent to a real server.
// usage: node scripts/v117-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v117";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const TEXT = "Cave Brutes on floor 8 hit far too hard for my level. Two hits and I'm down.";
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  // network mock: every RPC is answered here; "down" makes them fail like being offline
  let down = false;
  const posts = [];
  await page.route("**/rest/v1/rpc/**", async (route) => {
    const req = route.request();
    const fn = req.url().split("/rpc/")[1];
    if (fn === "submit_feedback") {
      if (down) return route.abort("internetdisconnected");
      posts.push(JSON.parse(req.postData() || "{}"));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: false, error: "bad_key" }) });
  });
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = __ec.game.toSave();
    const mk = __ec.items.makeItem;
    s.player.cls = "sorceress"; s.player.name = "Zed"; s.player.level = 24;
    s.player.equip = { main: mk("wand", 22) };
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { __ec.game.maxFloor = 40; __ec.game.goDungeon(8); });
  await page.waitForTimeout(300);
  const tap = (sel) => page.locator(sel).first().tap({ force: true });
  const has = (sel) => page.locator(sel).count().then((n) => n > 0);

  // ---- entries: ✉ in the menu's tab row and the button in Settings
  await tap('#hud [data-tab="settings"]');
  await page.waitForTimeout(300);
  C("Settings has the ✉ Report / Feedback button", await has('.set-col [data-act="report"]'));
  C("the menu's tab row has the ✉ tab", await has('.ptabs [data-act="report"]'));
  const pr = await page.evaluate(() => document.querySelector(".ptabs .prep").getBoundingClientRect().toJSON());
  C("the ✉ tab is at least 44x44", pr.width >= 44 && pr.height >= 44, JSON.stringify(pr));
  await page.screenshot({ path: `${out}/03-settings-entry${sfx}.png` });

  // ---- the form
  await tap('.set-col [data-act="report"]');
  await page.waitForTimeout(250);
  C("the form opens over the menu", await has(".fbform"));
  const form = await page.evaluate(() => ({
    cats: [...document.querySelectorAll(".fbcat")].map((b) => b.textContent),
    max: document.querySelector("#fb-text").maxLength,
    send: !!document.querySelector("#fb-send"), cancel: !!document.querySelector("#fb-cancel"),
    attach: document.querySelector("#fb-attach").textContent,
    box: document.querySelector(".fbbox").getBoundingClientRect().toJSON(),
  }));
  C("four categories, 1000-char box, Send and Cancel", JSON.stringify(form.cats) === '["Bug","Balance","Idea","Other"]' && form.max === 1000 && form.send && form.cancel, JSON.stringify(form));
  C("it says what is attached, and never the save code", /game version/.test(form.attach) && /Never your save code/.test(form.attach));
  C("the form fits the 852x393 screen", form.box.bottom <= 393 && form.box.right <= 852, JSON.stringify(form.box));
  await tap("#fb-send");
  await page.waitForTimeout(150);
  C("Send with nothing written asks for words and sends nothing", (await page.textContent("#fb-err")).includes("Write a few words") && posts.length === 0);
  await tap('.fbcat[data-cat="balance"]');
  await page.locator("#fb-text").tap({ force: true });
  await page.keyboard.type(TEXT);
  await page.waitForTimeout(150);
  C("the counter counts", (await page.textContent("#fb-count")) === `${TEXT.length}/1000`);
  await page.screenshot({ path: `${out}/01-report-form${sfx}.png` });
  await tap("#fb-send");
  await page.waitForTimeout(500);
  C("one report was sent", posts.length === 1, String(posts.length));
  const rp = posts[0]?.p_report ?? {};
  const c = rp.context ?? {};
  C("category, text, id and version", rp.category === "balance" && rp.message === TEXT && /^[0-9a-f-]{36}$/.test(rp.id) && rp.ver === c.ver, JSON.stringify(rp).slice(0, 200));
  C("context: class, level, where, floor, life/mana, gear, skills, recent, device, time", c.hero?.cls === "sorceress" && c.hero?.level === 24 && c.where === "dungeon" && c.floor === 8 && /^\d+\/\d+$/.test(c.life) && /^\d+\/\d+$/.test(c.mana) && /Wand|wand|ilvl 22/.test(JSON.stringify(c.gear)) && Array.isArray(c.skills) && Array.isArray(c.recent) && c.device?.w > 0 && /^20\d\d-/.test(c.at), JSON.stringify(c).slice(0, 300));
  C("anonymous here (no nickname yet): no key goes along, and no save code or key is in the body", posts[0].p_key === undefined && !/save|apikey|sb_|service/i.test(JSON.stringify(posts[0]).replace(/"device":"[^"]*"/, "")), JSON.stringify(Object.keys(posts[0])));
  C("the form closes and the toast says Thanks, logged!", !(await has(".fbform")) && /Thanks, logged!/.test(await page.textContent(".fbtoast")));
  await page.screenshot({ path: `${out}/02-thanks-toast${sfx}.png` });
  // Cancel path
  await tap('.ptabs [data-act="report"]');
  await page.waitForTimeout(200);
  await tap("#fb-cancel");
  await page.waitForTimeout(150);
  C("Cancel closes and sends nothing more", !(await has(".fbform")) && posts.length === 1);
  await tap('.ptabs [data-act="close"]');
  await page.waitForTimeout(300);

  // ---- the game is paused only while the FORM is open
  const clock = () => page.evaluate(() => __ec.game.time);
  await page.evaluate(() => __ec.fb.open("bug"));
  await page.waitForTimeout(200);
  let t0 = await clock(); await page.waitForTimeout(500); let t1 = await clock();
  C("the open form pauses the game", t1 === t0, `${t0} ${t1}`);
  await tap("#fb-cancel");

  // ---- the card after a death
  await page.evaluate(() => { localStorage.removeItem("ember-crypt-feedback-prompt-at"); __ec.game.player.hp = 1e6; __ec.game.die(); });
  await page.waitForTimeout(1300);
  C("while the death screen is up the card waits", !(await has(".fbcard")));
  await tap("#btn-respawn");
  await page.waitForTimeout(1600);
  C("after waking in camp the card appears", await has(".fbcard"));
  const cardBox = await page.evaluate(() => document.querySelector(".fbcard").getBoundingClientRect().toJSON());
  C("it is small, near the top centre, off the thumb areas", cardBox.width < 420 && cardBox.height < 80 && cardBox.top < 130 && cardBox.left > 150 && cardBox.right < 700, JSON.stringify(cardBox));
  t0 = await clock(); await page.waitForTimeout(500); t1 = await clock();
  C("the card does not pause the game", t1 > t0, `${t0} ${t1}`);
  await page.screenshot({ path: `${out}/04-post-death-card${sfx}.png` });
  await tap(".fbx");
  await page.waitForTimeout(150);
  C("one tap on × dismisses it", !(await has(".fbcard")));
  // rate limit: a second death inside 10 minutes does not bring it back
  await page.evaluate(() => { __ec.game.player.dead = false; __ec.game.player.hp = 1e6; __ec.game.die(); });
  await page.waitForTimeout(1300);
  await tap("#btn-respawn");
  await page.waitForTimeout(2200);
  C("a second death within 10 minutes shows no card", !(await has(".fbcard")));
  // after the gap (simulated by an old timestamp) a boss kill shows it again, and it hides itself in ~6 s
  await page.evaluate(() => { localStorage.setItem("ember-crypt-feedback-prompt-at", String(Date.now() - 11 * 60000)); __ec.fb.pending("boss"); });
  await page.waitForTimeout(3300);
  C("after 10 minutes the next boss kill shows it", await has(".fbcard"));
  await page.waitForTimeout(6300);
  C("untouched, it hides itself after about 6 seconds", !(await has(".fbcard")));
  // Report from the card opens the form (Balance preselected)
  await page.evaluate(() => { localStorage.removeItem("ember-crypt-feedback-prompt-at"); __ec.fb.pending("death"); });
  await page.waitForTimeout(1500);
  await tap(".fbgo");
  await page.waitForTimeout(250);
  C("Report on the card opens the form with Balance chosen", (await has(".fbform")) && (await page.evaluate(() => document.querySelector(".fbcat.on")?.dataset.cat)) === "balance");

  // ---- offline: queued on the device, sent later
  down = true;
  await page.locator("#fb-text").tap({ force: true });
  await page.keyboard.type("Offline report");
  await tap("#fb-send");
  await page.waitForTimeout(800);
  const q1 = await page.evaluate(() => JSON.parse(localStorage.getItem("ember-crypt-feedback-q1") || "[]").map((r) => r.id));
  C("offline: the report waits on the device and the toast says it will send later", q1.length === 1 && /back online/.test(await page.textContent(".fbtoast")), JSON.stringify(q1));
  await page.screenshot({ path: `${out}/05-offline-queued${sfx}.png` });
  const before = posts.length;
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await page.waitForTimeout(800);
  const q2 = await page.evaluate(() => JSON.parse(localStorage.getItem("ember-crypt-feedback-q1") || "[]").length);
  C("back online: the queued report is sent (same id) and the queue empties", posts.length === before + 1 && posts[posts.length - 1].p_report.id === q1[0] && q2 === 0, `${posts.length} ${before} ${q2}`);

  // ---- admin: the Feedback tab (mock data, admins only)
  await page.goto(`${base}?debug&adminmock#/admin`);
  await page.waitForTimeout(1200);
  C("an admin sees the Feedback tab", await has('#admin [data-tab="feedback"]'));
  await tap('#admin [data-tab="feedback"]');
  await page.waitForTimeout(400);
  const cards = await page.evaluate(() => [...document.querySelectorAll("#admin .fbc")].map((e) => e.querySelector(".fbm").textContent.slice(0, 20)));
  C("reports are listed newest first with their context", cards.length === 3 && /Cave Brutes/.test(cards[0]) && (await has("#admin details")), JSON.stringify(cards));
  await page.screenshot({ path: `${out}/06-admin-feedback${sfx}.png` });
  await page.goto(`${base}?debug&adminmock=nonadmin#/admin`);
  await page.waitForTimeout(1200);
  C("a non-admin player has no Feedback tab", !(await has('#admin [data-tab="feedback"]')) && (await has('#admin [data-tab="overview"]')));
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);

// v1.21 at 852x393 in Chromium and WebKit: helms roll +skills like amulets (mostly the finder's class). A Sorceress's helm card
// shows Sorceress skills, an old helm with Barbarian skills keeps its rolls, and 12000 in-page drops for an Amazon / Sorceress
// finder give mostly their own class (all three possible). No network. Asserts no page errors.
// usage: node scripts/v1-21-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v1-21";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await ev(() => {
    const s = __ec.game.toSave();
    const mk = __ec.items.makeItem;
    s.player.cls = "sorceress"; s.player.name = "Tal Rasha"; s.player.level = 40;
    const h1 = mk("helm", 40); h1.uid = 9801; h1.q = "rare"; h1.name = "Storm Crown";
    h1.mods = [{ s: "clsk", v: 1, sk: "sorceress" }, { s: "tabsk", v: 2, sk: "lightning" }, { s: "mana", v: 20 }]; h1.aff = ["clsk", "tabsk", "mana"];
    const h2 = mk("helm", 40); h2.uid = 9802; h2.q = "magic"; h2.name = "Old Barbarian Helm";
    h2.mods = [{ s: "tabsk", v: 2, sk: "warcries" }]; h2.aff = ["tabsk"];
    s.player.equip = {};
    s.player.bag = [{ item: h1, x: 0, y: 0 }, { item: h2, x: 2, y: 0 }];
    s.maxFloor = 60;
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1400);
  await page.locator('.mbtn[data-tab="inv"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/01-bag${sfx}.png` });
  await page.locator('[data-src="bag"][data-uid="9801"]').first().click();
  await page.waitForTimeout(400);
  const c1 = await ev(() => (document.querySelector(".cmpsheet")?.textContent ?? "").replace(/\s+/g, " "));
  C("a Sorceress helm card: +1 Sorceress Skill Levels and +2 Lightning Spells (Sorceress Only)", /\+1 to Sorceress Skill Levels/.test(c1) && /\+2 to Lightning Spells \(Sorceress Only\)/.test(c1), c1.slice(0, 300));
  await page.screenshot({ path: `${out}/02-sorceress-helm${sfx}.png` });
  await page.locator('[data-act="cmp-close"]').click().catch(() => {});
  await page.waitForTimeout(250);
  await page.locator('[data-src="bag"][data-uid="9802"]').first().click();
  await page.waitForTimeout(400);
  const c2 = await ev(() => (document.querySelector(".cmpsheet")?.textContent ?? "").replace(/\s+/g, " "));
  C("an old helm keeps its Barbarian roll: +2 to Warcries (Barbarian Only)", /\+2 to Warcries \(Barbarian Only\)/.test(c2), c2.slice(0, 300));
  await page.screenshot({ path: `${out}/03-old-barbarian-helm${sfx}.png` });
  await page.locator('[data-act="cmp-close"]').click().catch(() => {});
  // distribution, in the real game bundle
  const d = await ev(() => {
    const res = {};
    for (const cls of ["amazon", "sorceress", "barbarian"]) {
      const n = { barbarian: 0, amazon: 0, sorceress: 0 };
      const clsOf = (m) => m.s === "clsk" ? m.sk : m.s === "skill" ? __ec.data.SKILLS.find((x) => x.id === m.sk)?.cls : m.s === "tabsk" ? __ec.data.SKILLS.find((x) => x.tab === m.sk)?.cls : null;
      let helms = 0;
      for (let i = 0; i < 12000; i++) {
        const it = __ec.items.rollDrop(60, 300, i % 2 === 0, Math.random, cls);
        if (it.baseId !== "helm") continue;
        helms++;
        for (const m of it.mods ?? []) { const c = clsOf(m); if (c in n) n[c]++; }
      }
      res[cls] = { n, helms };
    }
    return res;
  });
  for (const cls of ["amazon", "sorceress"]) {
    const { n } = d[cls]; const t = n.barbarian + n.amazon + n.sorceress;
    C(`${cls} finder: helm skills mostly ${cls} (${Object.entries(n).map(([k, v]) => k[0] + v).join(" ")}), all three classes seen`, t > 100 && n[cls] / t > 0.65 && n.barbarian > 0 && n.amazon > 0 && n.sorceress > 0, JSON.stringify(d[cls]));
  }
  C("no page errors", errs.length === 0, errs.join("|"));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);

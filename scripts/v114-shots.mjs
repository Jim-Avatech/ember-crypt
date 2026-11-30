// v1.14 at 852x393 in Chromium and WebKit: Brann's Craft page is the Inventory layout (worn gear + backpack + weapon sets);
// a tap on an item opens a crafting overlay: Confirm / Cancel, the cost and what it becomes, the added affix shown after,
// reasons (not a dead tap) for potions / full items / no gold, weapon set II, and no moving or equipping from this page.
// usage: node scripts/v114-shots.mjs [baseUrl] [outDir]
import { chromium, webkit } from "@playwright/test";
import { mkdirSync } from "node:fs";
const base = process.argv[2] ?? "http://127.0.0.1:5174/ember-crypt/";
const out = process.argv[3] ?? "screenshots/v114";
mkdirSync(out, { recursive: true });
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, ok ? "" : i); };
const seed = async (page) => {
  await page.goto(`${base}?debug&new&seed=21`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const s = __ec.game.toSave();
    const mk = __ec.items.makeItem;
    s.player.cls = "barbarian"; s.player.name = "Grom"; s.player.level = 30; s.player.base.str = 150; s.player.base.dex = 100;
    s.player.skills = { bash: 1 }; s.player.gold = 30000; s.player.stashGold = 0; s.maxFloor = 12;
    const sw = mk("sword", 20); sw.uid = 8101;
    const pot = mk("hp_potion"); pot.uid = 8102; s.player.hpPots = 99; s.player.mpPots = 99;
    s.player.bag = [{ item: sw, x: 0, y: 0 }, { item: pot, x: 3, y: 0 }];
    s.player.equip.main = mk("axe", 10);
    const helm = mk("helm", 20); helm.uid = 8103; helm.q = "magic"; helm.name = "Plain Helm";
    s.player.equip.head = helm;
    s.player.altSet = { main: mk("mace", 12) };
    localStorage.clear();
    localStorage.setItem("ember-crypt-save-v1#2", JSON.stringify(s));
    localStorage.setItem("ember-crypt-last-slot", "2");
    localStorage.setItem("ember-crypt-settings-v1", JSON.stringify({ tutorialSeen: true }));
  });
  await page.goto(`${base}?debug&slot=2`);
  await page.waitForTimeout(1400);
};
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  const sfx = ename === "webkit" ? "-webkit" : "";
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true, isMobile: ename === "chromium" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  const ev = (f, a) => page.evaluate(f, a);
  const shot = (n) => page.screenshot({ path: `${out}/${n}${sfx}.png` });
  const click = async (sel) => { await page.locator(sel).first().click(); await page.waitForTimeout(350); };
  const ov = () => ev(() => { const o = document.querySelector(".craftov"); return o ? { text: o.innerText, yes: o.querySelector('[data-act="craft-yes"]')?.disabled, h: o.getBoundingClientRect().height, bottom: o.getBoundingClientRect().bottom, top: o.getBoundingClientRect().top } : null; });

  await seed(page);
  await ev(() => { const g = __ec.game, c = g.level.crafter; g.player.x = c.x + 1.6; g.player.y = c.y + 1.2; g.events.changed(); });
  await page.waitForTimeout(600);
  await ev(() => __ec.ui.contextTap());
  await page.waitForTimeout(500);
  C("Craft opens from the Brann button", await ev(() => __ec.ui.openTab === "craft"));
  const lay = await ev(() => ({ doll: !!document.querySelector(".pbody-craft .doll"), grid: !!document.querySelector('.pbody-craft [data-grid="bag"]'), list: !!document.querySelector(".craftlist, .crow"), sets: document.querySelectorAll(".pbody-craft .wset").length, gold: document.querySelector(".pbody-craft .gold")?.textContent ?? "", items: document.querySelectorAll('.pbody-craft [data-src="bag"]').length, worn: document.querySelectorAll('.pbody-craft [data-src="eq"]').length }));
  C("layout: worn-gear doll + backpack grid + weapon sets I/II + gold, no list", lay.doll && lay.grid && !lay.list && lay.sets === 2 && /30,000/.test(lay.gold) && lay.items === 2 && lay.worn >= 2, JSON.stringify(lay));
  await shot("01-craft-page");

  // tap the normal sword in the backpack: overlay with the item, n/4, cost, what it becomes, Confirm / Cancel
  await click('[data-src="bag"][data-uid="8101"]');
  let o = await ov();
  C("tap a bag item: overlay shows the item, 0/4 affixes, 450 gold, Normal (0) → Magic (1), Confirm and Cancel", !!o && /Sword/.test(o.text) && /0\/4 affixes/.test(o.text) && /450 gold/.test(o.text) && /Normal \(0\)/.test(o.text) && /Magic \(1\)/.test(o.text) && /Confirm/.test(o.text) && /Cancel/.test(o.text) && o.yes === false, JSON.stringify(o));
  C("the overlay fits the 852x393 screen", !!o && o.top >= 0 && o.bottom <= 393, JSON.stringify(o));
  await shot("02-craft-overlay");
  await click('[data-act="craft-no"]');
  const cn = await ev(() => ({ ov: !!document.querySelector(".craftov"), q: (__ec.game.bagEntry(8101).item.q ?? "normal"), gold: __ec.game.player.gold }));
  C("Cancel: overlay closed, nothing crafted, no gold spent", !cn.ov && cn.q === "normal" && cn.gold === 30000, JSON.stringify(cn));
  // confirm
  await click('[data-src="bag"][data-uid="8101"]');
  await click('[data-act="craft-yes"]');
  const af = await ev(() => { const it = __ec.game.bagEntry(8101).item; const o = document.querySelector(".craftov"); return { q: it.q, n: it.aff.length, gold: __ec.game.player.gold, text: o?.innerText ?? "", cnew: o?.querySelector(".cnew")?.innerText ?? "" }; });
  C("Confirm: a Magic sword with 1 affix, 450 gold paid, and the overlay shows what was added", af.q === "magic" && af.n === 1 && af.gold === 29550 && /Brann added/.test(af.text) && af.cnew.length > 3 && /1\/4 affixes/.test(af.text), JSON.stringify(af));
  await shot("03-craft-after-confirm");
  await click('[data-act="craft-again"]');
  C("Add another: back to the question for the same item (Magic (1) → Magic (2))", /Add one random affix/.test((await ov())?.text ?? "") && /Magic \(2\)/.test((await ov()).text));
  await click('[data-act="craft-no"]');

  // blocked: a potion, a full item, no gold: the overlay opens with the reason and Confirm disabled
  await click('[data-src="bag"][data-uid="8102"]');
  o = await ov();
  C("potion: opens with the reason, Confirm disabled", !!o && /Potions can't be enchanted/.test(o.text) && o.yes === true, JSON.stringify(o));
  await click('[data-act="craft-yes"]').catch(() => {});
  await click('[data-act="craft-no"]');
  // craft the worn helm up to the 4-affix cap through the overlay itself (Add another x3)
  await click('[data-src="eq"][data-eq="head"]');
  await click('[data-act="craft-yes"]');
  for (let i = 0; i < 3; i++) { await click('[data-act="craft-again"]'); await click('[data-act="craft-yes"]'); }
  C("a worn Helm crafts up to 4 affixes through Add another (rare)", (await ev(() => __ec.game.player.equip.head.q)) === "rare");
  await click('[data-act="craft-done"]');
  await click('[data-src="eq"][data-eq="head"]');
  o = await ov();
  C("worn item with 4 affixes: opens with the reason, Confirm disabled", !!o && /already has 4 affixes/.test(o.text) && /4\/4 affixes/.test(o.text) && o.yes === true, JSON.stringify(o));
  await shot("04-craft-blocked");
  await click('[data-act="craft-no"]');
  await ev(() => { __ec.game.player.gold = 10; __ec.game.events.changed(); __ec.ui.refresh(); });
  await page.waitForTimeout(300);
  await click('[data-src="eq"][data-eq="main"]');
  o = await ov();
  C("not enough gold: opens with the reason, Confirm disabled", !!o && /Not enough gold/.test(o.text) && o.yes === true, JSON.stringify(o));
  await click('[data-act="craft-no"]');
  await ev(() => { __ec.game.player.gold = 30000; __ec.game.events.changed(); __ec.ui.refresh(); });
  await page.waitForTimeout(300);

  // worn item and the other weapon set
  await click('[data-src="eq"][data-eq="main"]');
  await click('[data-act="craft-yes"]');
  C("a worn Axe crafts", (await ev(() => __ec.game.player.equip.main.q)) === "magic");
  await click('[data-act="craft-done"]');
  await click('.wset[data-set="1"]');
  const alt = await ev(() => ({ main: document.querySelector('.pbody-craft [data-src="eq"][data-eq="main"] img')?.alt ?? "", on: document.querySelector(".wset.on")?.dataset.set }));
  C("weapon set II shows the other weapon (a Mace)", /Mace/.test(alt.main) && alt.on === "1", JSON.stringify(alt));
  await click('[data-src="eq"][data-eq="main"]');
  o = await ov();
  C("set II: overlay for the Mace", !!o && /Mace/.test(o.text) && o.yes === false, JSON.stringify(o));
  await click('[data-act="craft-yes"]');
  await click('[data-act="craft-done"]');
  const both = await ev(() => { const g = __ec.game; return { active: g.player.equip.main.baseId, activeQ: g.player.equip.main.q, altQ: g.player.altSet.main.q, altBase: g.player.altSet.main.baseId, viewing: g.viewing }; });
  C("the Mace (set II) is now magic; the Axe in your hands is untouched by that craft and the hands are back", both.altBase === "mace" && both.altQ === "magic" && both.active === "axe" && both.viewing === false, JSON.stringify(both));
  await shot("05-craft-set-ii");
  await click('.wset[data-set="0"]');

  // no equipping / moving from this page: a drag does nothing
  const before = await ev(() => JSON.stringify([__ec.game.player.bag.map((e) => [e.item.uid, e.x, e.y]), __ec.game.player.equip.main.baseId]));
  const a = await page.locator('[data-src="bag"][data-uid="8101"]').boundingBox();
  const d = await page.locator('.slot[data-slot="off"]').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const after = await ev(() => ({ s: JSON.stringify([__ec.game.player.bag.map((e) => [e.item.uid, e.x, e.y]), __ec.game.player.equip.main.baseId]), ghost: !!document.querySelector(".ghost"), ov: !!document.querySelector(".craftov") }));
  C("Craft is not an equip/move page: dragging an item changes nothing", after.s === before && !after.ghost, JSON.stringify(after));
  await click('[data-act="craft-no"]').catch(() => {});
  // Inventory still behaves normally
  await ev(() => __ec.ui.open("inv"));
  await page.waitForTimeout(300);
  await click('[data-src="bag"][data-uid="8101"]');
  C("the Inventory page is unchanged: a tap shows the item sheet, no craft overlay", !!(await ev(() => document.querySelector(".cmpsheet, .idetail .iname"))) && !(await ev(() => document.querySelector(".craftov"))));
  C("no page errors", errs.length === 0, errs.join(" | "));
  await br.close();
}
console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
process.exit(checks.every(Boolean) ? 0 : 1);

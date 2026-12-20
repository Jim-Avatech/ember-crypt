// v1.65: the game-UI kit on Hilde's shop, the town stash, Inventory and Brann's page (the ?kit=1 mock made permanent).
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import swSrc from "../public/sw.js?raw";
import uiSrc from "../src/ui.ts?raw";
import cssSrc from "../src/styles.css?raw";

const fn = (name: string) => uiSrc.match(new RegExp(`private ${name}\\([\\s\\S]*?^  \\}`, "m"))?.[0] ?? "";

describe("v1.65 release", () => {
  it("version 1.65 or newer, dated patch note in plain words, cache v102 or newer, save version unchanged (8)", () => {
    expect(Number(GAME_VERSION)).toBeGreaterThanOrEqual(1.65);
    const n = PATCH_NOTES.find((x) => x.version === "1.65")!;
    expect(n.date).toBe("2026-12-08");
    const t = n.notes.join(" ");
    expect(t).toMatch(/shop/i);
    expect(t).toMatch(/stash/i);
    expect(t).toMatch(/Inventory/);
    expect(t).toMatch(/Brann/);
    expect(t).toMatch(/saves are safe/i);
    expect(n.notes.length).toBeLessThanOrEqual(7);
    expect(swSrc).toMatch(/const SHELL = "ember-crypt-shell-v(?:\d{4}|1[0-9]{2}|[2-9]\d{2})"/);
    expect(Number(swSrc.match(/ember-crypt-shell-v(\d+)/)![1])).toBeGreaterThanOrEqual(102);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("kit panels are permanent (no ?kit=1 switch, no old markup)", () => {
  it("the flag and the old header/hint markup are gone from ui.ts", () => {
    expect(uiSrc).not.toMatch(/get\("kit"\)/);
    expect(uiSrc).not.toMatch(/\bKIT\b/);
    expect(uiSrc).not.toMatch(/class="bagtop/);
    expect(uiSrc).not.toMatch(/sgbtns|class="bagtop sgold|goldTotalHtml/);
    expect(cssSrc).not.toMatch(/^\.bagtop\b/m);
    expect(cssSrc).not.toMatch(/\.sgbtns/);
  });
  it("the shop, stash, inventory and Brann all draw their frames with the kit; shop/stash/inv/craft bodies carry .kit", () => {
    expect(uiSrc).toMatch(/\["shop", "stash", "inv", "craft", "pit", "diff"\]\.includes\(tab\) \? " kit" : ""/);
    for (const f of ["shopHtml", "stashHtml", "invHtml", "brPickHtml"]) expect(fn(f), f).toMatch(/kitHead\(/);
    expect(fn("shopHtml")).toMatch(/kitShopSide\(\)/);
    expect(fn("stashHtml")).toMatch(/kitStashSide\(\)/);
    expect(fn("invHtml")).toMatch(/kitInvSide\(\)/);
  });
  it("shop: gold shows the single total (carried plus stash), no breakdown", () => {
    const shop = fn("shopHtml");
    expect(shop).toMatch(/shopgold" data-total="\$\{g\.respecFunds\(\)\}">\$\{g\.respecFunds\(\)\.toLocaleString\(\)\} gold/);
    expect(shop).not.toMatch(/carried/);
  });
  it("stash: Deposit, Take all and both Sorts live in the right column, not in the grid headers", () => {
    const side = fn("kitStashSide");
    for (const a of ["sg-in", "sg-out", "stash-sort", "bag-sort"]) expect(side, a).toContain(`data-act="${a}"`);
    expect(side).toMatch(/Take all/);
    expect(side).toMatch(/Sort stash/);
    expect(side).toMatch(/Sort backpack/);
    const stash = fn("stashHtml");
    for (const a of ["sg-in", "sg-out", "stash-sort", "bag-sort"]) expect(stash, a).not.toContain(`data-act="${a}"`);
  });
  it("buy back sits in the shop's right column; the trading help is folded; a picked item takes the column over", () => {
    const side = fn("kitShopSide");
    expect(side).toMatch(/gFrame\("Buy back"/);
    expect(side).toMatch(/kit-shop-help/);
    expect(side).toMatch(/gFrame\("Item"/);
  });
  it("bag cells shrink about 9%: shop vendor cell -2, inventory/Brann cells make room for the frame header", () => {
    const lay = fn("layout");
    expect(lay).toMatch(/this\.VC = Math\.max\(14, this\.VC - 2\)/);
    expect(lay).toMatch(/const kitH = this\.itemsTab\(\) \? 26 : 0/);
  });
  it("Brann's page keeps weapon sets I | II in the header and a framed right column", () => {
    const c = fn("brPickHtml");
    expect(c).toMatch(/setTabs\(\)/);
    expect(c).toMatch(/Selected item/);
    expect(fn("invHtml")).toMatch(/setTabs\(\)/);
  });
  it("every button the old panels had still has its handler", () => {
    for (const a of ["sg-in", "sg-out", "stash-sort", "bag-sort", "shop-tab", "buy", "sell", "buyback", "stash-take", "su-acc"]) expect(uiSrc, a).toContain(`"${a}"`);
  });
});

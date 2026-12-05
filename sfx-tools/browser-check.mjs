// sfx v2: check in real browsers that the flag loads + decodes the sprite and that game events play the mapped clips.
import { chromium, webkit } from "@playwright/test";
const base = process.argv[2] ?? "http://127.0.0.1:5180/ember-crypt/";
for (const [name, bt] of [["chromium", chromium], ["webkit", webkit]]) {
  const b = await bt.launch({ args: name === "chromium" ? ["--autoplay-policy=no-user-gesture-required"] : [] });
  const out = {};
  for (const flag of ["", "sfx=v2"]) {
    const ctx = await b.newContext({ viewport: { width: 852, height: 393 } });
    const page = await ctx.newPage();
    const fetched = [];
    page.on("request", (r) => { if (r.url().includes("/sfx/v2/")) fetched.push(r.url().split("/").pop()); });
    await page.addInitScript(() => {
      window.__plays = [];
      const st = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (w, off, dur) { window.__plays.push({ kind: "sample", off, dur }); return st.apply(this, arguments); };
      const os = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function () { window.__plays.push({ kind: "osc" }); return os.apply(this, arguments); };
    });
    await page.goto(base + "?debug" + (flag ? "&" + flag : ""), { waitUntil: "load" });
    await page.waitForTimeout(1500);
    await page.mouse.click(426, 196);
    await page.waitForTimeout(1500);
    const res = await page.evaluate(async () => {
      const ec = window.__ec;
      const v2 = ec.sfx.v2;
      for (let i = 0; i < 40 && v2 && !v2.ready; i++) await new Promise((r) => setTimeout(r, 100));
      window.__plays.length = 0;
      const g = ec.game;
      const names = [["hit", "|sword"], ["crit", ""], ["gold", ""], ["drop", "rare"], ["levelup", ""], ["die_zombie", "skeleton|normal"], ["bolt", "fire_bolt"], ["shout", "battle_orders"], ["click", ""]];
      const got = [];
      for (const [n, c] of names) {
        const before = window.__plays.length;
        ec.sfx.play(n, c);
        await new Promise((r) => setTimeout(r, 80));
        got.push([n, c, window.__plays.slice(before).map((p) => p.kind + (p.off !== undefined ? "@" + p.off.toFixed(2) : "")).join(",")]);
      }
      return { state: ec.sfx.state, v2: !!v2, ready: v2 ? v2.ready : null, got, ctx: g.sfxCtx };
    });
    out[flag || "default"] = { ...res, fetched };
    await ctx.close();
  }
  console.log(name, JSON.stringify(out, null, 1));
  await b.close();
}

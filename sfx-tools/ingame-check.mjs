// sfx v2: cast real skills in the running game and check the context reaches the sound map
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const clips = JSON.parse(readFileSync("src/assets/sfx/sfx.json", "utf8")).clips;
const at = (off) => Object.entries(clips).find(([, [s]]) => Math.abs(s - off) < 0.005)?.[0] ?? `?${off}`;
const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await b.newPage({ viewport: { width: 852, height: 393 } });
await page.addInitScript(() => {
  window.__plays = [];
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (w, off, dur) { if (off !== undefined) window.__plays.push(off); return st.apply(this, arguments); };
});
await page.goto("http://127.0.0.1:5180/ember-crypt/?debug&sfx=v2");
await page.waitForTimeout(1500);
await page.mouse.click(426, 196);
await page.waitForTimeout(2000);
const r = await page.evaluate(async () => {
  const ec = window.__ec;
  const g = ec.game;
  const out = {};
  for (const id of ["howl", "battle_orders", "war_cry", "leap", "frenzy"]) {
    g.player.skills = { [id]: 5 };
    g.player.mana = 999;
    g.player.action = null;
    window.__plays.length = 0;
    out[id] = g.castSkill(id, g.derived());
    await new Promise((res) => setTimeout(res, 1500));
    out[id + ":plays"] = [...window.__plays];
  }
  return out;
});
for (const [k, v] of Object.entries(r)) console.log(k, Array.isArray(v) ? v.map(at).join(" ") : v);
await b.close();

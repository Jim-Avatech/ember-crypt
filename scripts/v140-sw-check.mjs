// v1.40: the service worker caches the sound sprite (a hashed build file) and the game still has its sounds offline.
// usage: node scripts/v140-sw-check.mjs [baseUrl]   (a production build: vite preview, or the live site)
import { chromium, webkit } from "@playwright/test";
const base = process.argv[2] ?? "http://127.0.0.1:5191/ember-crypt/";
const checks = [];
const check = (n, ok, i = "") => { checks.push(ok); console.log(ok ? "PASS" : "FAIL", n, i); };
for (const [engine, ename] of [[chromium, "chromium"], [webkit, "webkit"]].filter(([, n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const br = await engine.launch();
  const ctx = await br.newContext({ viewport: { width: 852, height: 393 } });
  const page = await ctx.newPage();
  const C = (n, ok, i) => check(`[${ename}] ${n}`, ok, i);
  await page.goto(base);
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => {});
  await page.reload();
  await page.waitForTimeout(3000);
  const c = await page.evaluate(async () => {
    const keys = await caches.keys();
    const a = await caches.open("ember-crypt-assets");
    const urls = (await a.keys()).map((r) => r.url.split("/").pop());
    return { keys, mp3: urls.filter((u) => u.endsWith(".mp3")), sw: !!navigator.serviceWorker.controller };
  });
  C("the v77 shell cache is in use and the asset cache holds exactly one sound sprite", c.sw && c.keys.includes("ember-crypt-shell-v77") && c.mp3.length === 1, JSON.stringify(c));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(3000);
  const off = await page.evaluate(async () => {
    const a = await caches.open("ember-crypt-assets");
    const m = (await a.keys()).find((k) => k.url.endsWith(".mp3"));
    const ok = m ? (await (await a.match(m)).arrayBuffer()).byteLength : 0;
    return { app: !!document.querySelector("canvas#view"), mp3Bytes: ok };
  });
  C("offline: the game opens from the cache with its sound sprite", off.app && off.mp3Bytes > 500000, JSON.stringify(off));
  await br.close();
}
console.log(checks.every(Boolean) ? "ALL PASS" : "SOME FAILED");
process.exit(checks.every(Boolean) ? 0 : 1);

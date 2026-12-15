// v1.71 balance guard: a "fully worked" Horadric Cube kit for the sims. Every worn item gets both tempers (Offensive,
// then Defensive; Utility if a category has nothing) and Masterwork rank 5. Seeded, so runs repeat.
// Turn on with CL_CUBE=1 (tests/cls-live.sim.test.ts) or EC_CUBE=1 (tests/ec17*.sim.test.ts).
import type { Item } from "../src/data/items";
import * as C from "../src/data/cube";
import type { CubeCat } from "../src/data/affixes";
/** mode: "1" / "full" = both tempers + Masterwork 5; "t" = both tempers, no Masterwork; "t1" = one temper (no Pyre Core needed) */
export function cubeKit(items: Record<string, Item | undefined>, cls: string, seed = 1, mode = "full") {
  let a = (seed * 2654435761) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const it of Object.values(items)) {
    if (!it || C.cubeBlock(it)) continue;
    for (const want of (mode === "t1" ? ["off"] : ["off", "def"]) as CubeCat[]) {
      const cat = [want, "utl", want === "off" ? "def" : "off"].find((c) => !C.temperBlock(it, c as CubeCat, cls)) as CubeCat | undefined;
      if (cat) C.doTemper(it, cat, r, cls);
    }
    if (mode === "1" || mode === "full") for (let k = 0; k < C.MW_MAX; k++) C.doMasterwork(it, () => 0);
  }
}

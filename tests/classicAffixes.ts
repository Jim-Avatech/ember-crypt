// v1.63 Season 2 retired the +skill affixes (skill, clsk, tabsk) and mana leech from every roll and added "+N to <Tier> Skills".
// The Classic rules are still in the code (dormant) and still read old items, so the tests that pin those rules run them with
// the Classic pool: the retired affixes rolling again and the Season 2 tier affix off. Classic itself is the frozen v1.62 build.
import { afterAll, beforeAll } from "vitest";
import { AFFIX_BY_ID } from "../src/data/affixes";

const RETIRED = ["skill", "clsk", "tabsk", "ml"];
export function useClassicAffixPool() {
  beforeAll(() => {
    for (const id of RETIRED) AFFIX_BY_ID[id].retired = false;
    AFFIX_BY_ID.tiersk.retired = true;
  });
  afterAll(() => {
    for (const id of RETIRED) AFFIX_BY_ID[id].retired = true;
    AFFIX_BY_ID.tiersk.retired = false;
  });
}

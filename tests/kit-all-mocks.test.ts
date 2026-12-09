// art/kit-all-mocks: ?kit=2 is a mock. Without it nothing changes; every added CSS rule hangs on .k2.
import { describe, expect, it } from "vitest";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore node types are not in tsconfig
import { readFileSync } from "node:fs";
const cssSrc = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
import uiSrc from "../src/ui.ts?raw";
import heroesSrc from "../src/heroes.ts?raw";
import kitSrc from "../src/kit2.ts?raw";

describe("?kit=2 mocks", () => {
  it("the flag is only kit=2, and it only adds a class on <html>", () => {
    expect(kitSrc).toMatch(/get\("kit"\) === "2"/);
    expect(kitSrc).toMatch(/classList\.add\("k2"\)/);
  });
  it("every rule in the kit-all block is scoped under .k2 (nothing leaks into today's screens)", () => {
    const i = cssSrc.indexOf("--k2-edge");
    expect(i).toBeGreaterThan(0);
    const block = cssSrc.slice(cssSrc.lastIndexOf("\n", cssSrc.lastIndexOf(".k2 {", i))).split("\n").filter((l: string) => l.trim() && !l.startsWith("/*"));
    const bare = block.filter((l: string) => !/^\.k2\b/.test(l.trim()) && !/^(--k2|\}|\s)/.test(l));
    expect(bare).toEqual([]);
  });
  it("markup changes are conditional on K2 (character frames, death box, hero frame)", () => {
    expect(uiSrc).toMatch(/K2 \? ` <\/div>`|K2 \? `<\/div>`/);
    expect(uiSrc).toMatch(/char-left\$\{K2 \? " k2col" : ""\}/);
    expect(uiSrc).toMatch(/\$\{K2 \? `<div class="death-box">` : ""\}/);
    expect(heroesSrc).toMatch(/hbox\$\{K2 \? " hframe" : ""\}/);
  });
});

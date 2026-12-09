// Settings mocks (art/settings-mocks): patch-note dates and the patch-note bar component.
import { describe, expect, it } from "vitest";
import { PATCH_NOTES } from "../src/data/patchNotes";
import { gDate, gPatchBar } from "../src/gameui";

describe("patch-note dates", () => {
  it("every version has a ship date (YYYY-MM-DD)", () => {
    const missing = PATCH_NOTES.filter((r) => !r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)).map((r) => r.version);
    expect(missing).toEqual([]);
  });
  it("dates never go backwards from newest to oldest", () => {
    for (let i = 1; i < PATCH_NOTES.length; i++) expect(PATCH_NOTES[i].date! <= PATCH_NOTES[i - 1].date!, `${PATCH_NOTES[i].version}`).toBe(true);
  });
  it("formats a Denver day as 'Mon D, YYYY'", () => {
    expect(gDate("2026-12-07")).toBe("Dec 7, 2026");
    expect(gDate("2026-11-25")).toBe("Nov 25, 2026");
  });
});

describe("patch-note bar", () => {
  it("collapsed: a button with aria-expanded=false, version and date, and no body", () => {
    let built = 0;
    const h = gPatchBar("1.62", "2026-12-07", false, () => { built++; return "<p>body</p>"; });
    expect(h).toContain('aria-expanded="false"');
    expect(h).toContain("<button");
    expect(h).toContain("v1.62");
    expect(h).toContain("Dec 7, 2026");
    expect(h).not.toContain("gu-pnc");
    expect(built).toBe(0); // lazy: the body is not built while collapsed
  });
  it("open: builds the body once and sets aria-expanded=true", () => {
    let built = 0;
    const h = gPatchBar("1.62", "2026-12-07", true, () => { built++; return "<p>body</p>"; });
    expect(h).toContain('aria-expanded="true"');
    expect(h).toContain("<p>body</p>");
    expect(built).toBe(1);
  });
});

// v1.20: feedback tracking: source / triaged_at / fixed_in / resolved_at columns, the dashboard's source + fixed_in + Open filter, the lifecycle doc.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { renderFeedback } from "../src/admin";
import swSrc from "../public/sw.js?raw";
import sql from "../supabase/migrations/20261130190500_feedback_tracking.sql?raw";
import adminSrc from "../src/admin.ts?raw";
// @ts-ignore (no @types/node)
import { readFileSync } from "node:fs";

const doc: string = readFileSync("docs/feedback-triage.md", "utf8");
const ITEMS = [
  { id: "a", created_at: new Date().toISOString(), category: "bug", message: "new one", status: "new", source: "in-game", fixed_in: null, nickname: "Tess", cls: "amazon", lvl: 3, ver: "1.19", context: {} },
  { id: "b", created_at: new Date().toISOString(), category: "idea", message: "planned one", status: "planned", source: "chat", fixed_in: null, nickname: "pangolin", context: {} },
  { id: "c", created_at: new Date().toISOString(), category: "balance", message: "fixed one", status: "fixed", source: "chat", fixed_in: "v1.15", nickname: "pangolin", context: {} },
  { id: "d", created_at: new Date().toISOString(), category: "bug", message: "wontfix one", status: "wontfix", source: "discord", fixed_in: null, nickname: null, context: {} },
];
const counts = { new: 1, planned: 1, fixed: 1, wontfix: 1 };
const cards = (html: string) => [...html.matchAll(/class="fbm">([^<]*)</g)].map((m) => m[1]);

describe("v1.20 release", () => {
  it("version, patch note on top, cache v58+, no save change", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2\d|[3-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.20")!;
    expect(n.title).toMatch(/feedback tracking/i);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(58|59|[6-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("the migration", () => {
  it("adds source (in-game / chat / discord), triaged_at, fixed_in (vX.Y), resolved_at", () => {
    expect(sql).toMatch(/add column source\s+text default 'in-game' check \(source in \('in-game', 'chat', 'discord'\)\)/);
    expect(sql).toMatch(/add column triaged_at\s+timestamptz/);
    expect(sql).toMatch(/add column fixed_in\s+text check/);
    expect(sql).toMatch(/\^v\[0-9\]\+\(\\\.\[0-9\]\+\)\+\$/);
    expect(sql).toMatch(/add column resolved_at\s+timestamptz/);
  });
  it("a trigger stamps triaged_at / resolved_at so a plain status UPDATE is enough", () => {
    expect(sql).toMatch(/new\.status = 'triaged' and new\.triaged_at is null/);
    expect(sql).toMatch(/new\.status in \('fixed', 'wontfix'\) and new\.resolved_at is null/);
    expect(sql).toMatch(/before insert or update on public\.feedback/);
  });
  it("admin_feedback returns the new columns; admin_feedback_set takes fixed_in; still admin-only", () => {
    expect(sql).toMatch(/source, triaged_at, fixed_in, resolved_at/);
    expect(sql).toMatch(/admin_feedback_set\(p_key text, p_id uuid, p_status text, p_reply text default null, p_fixed_in text default null\)/);
    expect((sql.match(/not coalesce\(v_pl\.is_admin, false\)/g) ?? []).length).toBe(2);
  });
  it("RLS / grants untouched: no policies, no table grants, no service_role", () => {
    expect(sql).not.toMatch(/create policy/i);
    expect(sql).not.toMatch(/grant (select|insert|update|delete|all) on public\.feedback/i);
    expect(sql).not.toMatch(/service_role/);
    expect(sql).toMatch(/revoke all on function public\.feedback_stamp\(\) from public, anon, authenticated/);
  });
});

describe("the dashboard's Feedback tab", () => {
  it("'Open' = new + triaged + planned; the other chips are unchanged; counts add up", () => {
    const open = renderFeedback({ items: ITEMS, counts }, "open");
    expect(cards(open)).toEqual(["new one", "planned one"]);
    expect(open).toMatch(/data-fbf="open">Open 2</);
    expect(open).toMatch(/data-fbf="">All 4</);
    expect(cards(renderFeedback({ items: ITEMS, counts }, ""))).toHaveLength(4);
    expect(cards(renderFeedback({ items: ITEMS, counts }, "fixed"))).toEqual(["fixed one"]);
    expect(cards(renderFeedback({ items: ITEMS, counts }, "wontfix"))).toEqual(["wontfix one"]);
    expect(open).toMatch(/class="chip on" data-fbf="open"/);
  });
  it("each card shows its source, and 'fixed in vX.Y' when there is one", () => {
    const all = renderFeedback({ items: ITEMS, counts }, "");
    expect(all).toMatch(/t-src">in-game</);
    expect(all).toMatch(/t-src">chat</);
    expect(all).toMatch(/t-src">discord</);
    expect(all).toMatch(/t-fixed">fixed in v1\.15</);
    expect((all.match(/t-fixed/g) ?? []).length).toBe(1);
    expect(all).toMatch(/class="fbfix" data-fid="c"[^>]*value="v1\.15"/);
  });
  it("it opens on Open, and Save sends fixed_in too", () => {
    expect(adminSrc).toMatch(/let fbFilter = "open"/);
    expect(adminSrc).toMatch(/p_fixed_in: fixedIn === undefined \? null : fixedIn\.trim\(\)/);
  });
  it("nothing from the page is trusted as HTML", () => {
    const h = renderFeedback({ items: [{ ...ITEMS[0], source: "<img onerror=x>", fixed_in: "<b>v1</b>", message: "<script>x</script>" }], counts }, "");
    expect(h).not.toMatch(/<img onerror|<script>x|<b>v1/);
  });
});

describe("docs/feedback-triage.md", () => {
  it("has the status lifecycle, the release-checklist line and the source rule", () => {
    expect(doc).toMatch(/new\s+->\s+triaged\s+->\s+planned\s+->\s+fixed \(fixed_in \+ resolved_at\)/);
    expect(doc).toMatch(/wontfix/);
    expect(doc).toMatch(/mark fixed feedback rows with `fixed_in`/);
    expect(doc).toMatch(/James approves it in chat/);
    expect(doc).toMatch(/same release/);
    expect(doc).toMatch(/`source`/);
    expect(doc).toMatch(/chat.*discord|discord.*chat/s);
    expect(doc).not.toMatch(/service_role|sb_secret|invite code/i);
  });
});

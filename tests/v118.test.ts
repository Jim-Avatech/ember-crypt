// v1.18: the feedback form in portrait (viewport fitting) + dictation (feature-detected Web Speech), and the one-time
// "A new version is live" announcement (last-seen version in its own key, queued ahead of the tutorial and the stats prompt).
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES, type PatchNote } from "../src/data/patchNotes";
import { RESPEC_FREE, SAVE_VERSION } from "../src/game";
import { FOOTER, LAST_SEEN_KEY, LEGACY_LAST_SEEN, MAX_VERSIONS, compareVersions, isFirstEverLaunch, notesSince, planAnnouncement } from "../src/announce";
import { appendDictation, createDictation, mergeFinal, speechCtor } from "../src/speech";
import { fitRect, nextPortrait } from "../src/feedbackUi";
import swSrc from "../public/sw.js?raw";
import mainSrc from "../src/main.ts?raw";
import uiSrc from "../src/ui.ts?raw";
import feedbackUiSrc from "../src/feedbackUi.ts?raw";
import speechSrc from "../src/speech.ts?raw";
import announceSrc from "../src/announce.ts?raw";
// @ts-ignore (no @types/node; ?raw CSS imports are empty under vitest)
import { readFileSync } from "node:fs";
import manifest from "../public/manifest.webmanifest?raw";

class Mem {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
}
const cssSrc: string = readFileSync("src/styles.css", "utf8");
const N = (version: string): PatchNote => ({ version, date: "2026-11-30", title: `T${version}`, notes: [`note ${version}`] });
const ALL = ["1.18", "1.17", "1.16", "1.15", "1.14", "1.13", "1.12", "1.11", "1.10", "1.9.2"].map(N);

describe("v1.18 release", () => {
  it("version, patch note on top naming both features, cache v56+, no save change", () => {
    expect(GAME_VERSION).toMatch(/^1\.(1[8-9]|[2-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.18")!;
    expect(n).toBeTruthy();
    const txt = n.notes.join(" ");
    expect(txt).toMatch(/portrait/i);
    expect(txt).toMatch(/🎤/);
    expect(txt).toMatch(/new version is live/i);
    expect(txt).toMatch(/Settings/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(56|5[7-9]|[6-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
    expect(RESPEC_FREE).toBe(true);
    expect(announceSrc).not.toMatch(/SAVE_VERSION|toSave/);
    expect(LAST_SEEN_KEY).toBe("ember-crypt-last-seen-ver");
  });
});

describe("versions and the notes since the last one seen", () => {
  it("compares numerically, segment by segment", () => {
    expect(compareVersions("1.9.2", "1.10")).toBe(-1);
    expect(compareVersions("1.10", "1.9.2")).toBe(1);
    expect(compareVersions("1.18", "1.18")).toBe(0);
    expect(compareVersions("1.10.1", "1.10")).toBe(1);
    expect(compareVersions("2", "1.99")).toBe(1);
  });
  it("one new version = just that one; skipped versions come newest first; capped at 5 with a count of the rest", () => {
    expect(notesSince(ALL, "1.17", "1.18").notes.map((n) => n.version)).toEqual(["1.18"]);
    expect(notesSince(ALL, "1.15", "1.18").notes.map((n) => n.version)).toEqual(["1.18", "1.17", "1.16"]);
    const far = notesSince(ALL, "1.9.2", "1.18");
    expect(far.notes.length).toBe(MAX_VERSIONS);
    expect(far.notes[0].version).toBe("1.18");
    expect(far.more).toBe(4);
    expect(notesSince(ALL, "1.18", "1.18").notes).toEqual([]);
    expect(notesSince(ALL, "1.10", "1.16").notes.map((n) => n.version)).toEqual(["1.16", "1.15", "1.14", "1.13", "1.12"]);
  });
});

describe("planning the announcement", () => {
  it("a brand-new player's first launch: nothing shown, current version remembered silently", () => {
    const s = new Mem();
    expect(planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: true })).toBeNull();
    expect(s.getItem(LAST_SEEN_KEY)).toBe("1.18");
    expect(planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })).toBeNull();
  });
  it("a returning player with an older last-seen sees everything since, once", () => {
    const s = new Mem();
    s.setItem(LAST_SEEN_KEY, "1.15");
    const p = planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })!;
    expect(p.notes.map((n) => n.version)).toEqual(["1.18", "1.17", "1.16"]);
    expect(p.more).toBe(0);
    expect(s.getItem(LAST_SEEN_KEY)).toBe("1.18"); // recorded when shown: opening again does not repeat it
    expect(planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })).toBeNull();
    // next release shows only itself
    expect(planAnnouncement({ store: s, current: "1.19", notes: [N("1.19"), ...ALL], firstEver: false })!.notes.map((n) => n.version)).toEqual(["1.19"]);
  });
  it("a player from before announcements (no key, but they have played) sees the last two releases", () => {
    const s = new Mem();
    expect(LEGACY_LAST_SEEN).toBe("1.16");
    const p = planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })!;
    expect(p.notes.map((n) => n.version)).toEqual(["1.18", "1.17"]);
  });
  it("junk in the key counts as nothing; an older build never re-announces; no storage never throws", () => {
    const s = new Mem();
    s.setItem(LAST_SEEN_KEY, "banana");
    expect(planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })!.notes.length).toBe(2);
    s.setItem(LAST_SEEN_KEY, "1.19");
    expect(planAnnouncement({ store: s, current: "1.18", notes: ALL, firstEver: false })).toBeNull();
    expect(s.getItem(LAST_SEEN_KEY)).toBe("1.19");
    expect(() => planAnnouncement({ store: null, current: "1.18", notes: ALL, firstEver: false })).not.toThrow();
  });
  it("first launch = no last-seen key and no hero save, last slot or settings", () => {
    const s = new Mem();
    expect(isFirstEverLaunch(s)).toBe(true);
    s.setItem("ember-crypt-device", "abc12345");
    s.setItem("ember-crypt-stats-v1", "{}");
    expect(isFirstEverLaunch(s)).toBe(true); // telemetry's own keys don't count
    s.setItem("ember-crypt-save-v1#2", "{}");
    expect(isFirstEverLaunch(s)).toBe(false);
    const t = new Mem();
    t.setItem(LAST_SEEN_KEY, "1.17");
    expect(isFirstEverLaunch(t)).toBe(false);
    expect(isFirstEverLaunch(null)).toBe(false);
  });
  it("the modal has the heading, a big Play button and the Settings note; it scrolls; queueing is wired", () => {
    expect(announceSrc).toMatch(/A new version is live: v/);
    expect(announceSrc).toMatch(/id="ann-play">Play</);
    expect(FOOTER).toBe("All patch notes can be viewed in Settings.");
    expect(cssSrc).toMatch(/\.annscroll \{[^}]*overflow-y: auto/);
    expect(cssSrc).toMatch(/\.annplay \{|\.annfoot \.annplay \{/);
    // only one thing at a time: the announcement pauses the game, holds back the tutorial hint, the stats prompt and the feedback card
    expect(mainSrc).toMatch(/nickPromptOpen\(\) \|\| feedbackOpen\(\) \|\| announcementOpen\(\);/);
    expect(mainSrc).toMatch(/announcementOpen\(\) \|\| feedbackOpen\(\)\) return void setTimeout\(askNickname/);
    expect(mainSrc).toMatch(/if \(announcementOpen\(\)\) return void setTimeout\(tellStats/);
    expect(mainSrc).toMatch(/ui\.showTutorial\(false\);\n  openAnnouncement\(plan, \(\) => ui\.showTutorial\(tutorial\)\)/);
    expect(mainSrc).toMatch(/\.annscroll"/);
    expect(mainSrc).toMatch(/if \(DEBUG && !params\.has\("announce"\)\) return/);
    expect(uiSrc).toMatch(/PATCH_NOTES\.map/); // Settings still lists every note
  });
  it("the update path: a resumed app checks for a new bundle, saves and reloads once, never over a form", () => {
    expect(mainSrc).toMatch(/reloadForNewBuild/);
    expect(mainSrc).toMatch(/cache: "no-store"/);
    expect(mainSrc).toMatch(/ember-crypt-reloaded-for/);
    expect(mainSrc).toMatch(/if \(feedbackOpen\(\) \|\| adminOpen \|\| nickPromptOpen\(\) \|\| heroSelect\.open\) return;/);
    expect(swSrc).toMatch(/skipWaiting/);
    expect(swSrc).toMatch(/clients\.claim/);
  });
});

describe("the form in portrait", () => {
  it("fits the visual viewport (what is above the keyboard), else the window", () => {
    expect(fitRect({ innerWidth: 393, innerHeight: 852, visualViewport: { width: 393, height: 520, offsetTop: 0, offsetLeft: 0 } })).toEqual({ top: 0, left: 0, width: 393, height: 520 });
    expect(fitRect({ innerWidth: 393, innerHeight: 852, visualViewport: { width: 393, height: 500, offsetTop: 120, offsetLeft: 0 } }).top).toBe(120);
    expect(fitRect({ innerWidth: 852, innerHeight: 393, visualViewport: null })).toEqual({ top: 0, left: 0, width: 852, height: 393 });
    expect(fitRect({ innerWidth: 852, innerHeight: 393, visualViewport: { width: 0, height: 0, offsetTop: 0, offsetLeft: 0 } }).width).toBe(852);
  });
  it("orientation only changes when the width does (the keyboard changes the height, not the width)", () => {
    let o = nextPortrait(null, 852, 393);
    expect(o.portrait).toBe(false);
    o = nextPortrait(o, 852, 150); // landscape keyboard
    expect(o.portrait).toBe(false);
    o = nextPortrait(o, 393, 852);
    expect(o.portrait).toBe(true);
    o = nextPortrait(o, 393, 380); // portrait keyboard on a short screen (height ~ width)
    expect(o.portrait).toBe(true);
    o = nextPortrait(o, 393, 300);
    expect(o.portrait).toBe(true);
    o = nextPortrait(o, 852, 393);
    expect(o.portrait).toBe(false);
  });
  it("the box is created once (typed text survives rotation) and the form keeps pausing the game", () => {
    expect(feedbackUiSrc).toMatch(/orient = nextPortrait\(orient, win\.innerWidth, win\.innerHeight\)/);
    expect(feedbackUiSrc).not.toMatch(/innerHTML[^\n]*\n[^\n]*resize/); // rotation only toggles classes, it never rebuilds the form
    expect(cssSrc).toMatch(/\.fbform\.fbp /);
    expect(cssSrc).toMatch(/var\(--fbt, 0px\)/);
    expect(mainSrc).toMatch(/feedbackOpen\(\) \|\| announcementOpen\(\);\n/);
    expect(manifest).toMatch(/"orientation": "landscape"/); // the rest of the game stays landscape-only
  });
});

describe("dictation (Web Speech)", () => {
  class FakeRec {
    static last: FakeRec | null = null;
    lang = ""; continuous = false; interimResults = false; maxAlternatives = 1;
    onresult: ((e: any) => void) | null = null; onerror: ((e: any) => void) | null = null; onend: (() => void) | null = null;
    started = false; stopped = false; aborted = false;
    constructor() { FakeRec.last = this; }
    start() { this.started = true; }
    stop() { this.stopped = true; setTimeout(() => this.onend?.(), 0); }
    abort() { this.aborted = true; }
  }
  const res = (items: [string, boolean][], resultIndex = 0) => ({ resultIndex, results: items.map(([t, f]) => Object.assign([{ transcript: t }], { isFinal: f })) });
  const mk = (win: unknown) => {
    const log: any = { text: [] as string[], interim: [] as string[], state: [] as boolean[], err: [] as any[] };
    const d = createDictation({ win, onText: (t) => log.text.push(t), onInterim: (t) => log.interim.push(t), onState: (s) => log.state.push(s), onError: (k, f) => log.err.push([k, f]) });
    return { d, log };
  };
  it("detects the standard and the webkit-prefixed constructor; none = unsupported, and start() is a harmless no-op", () => {
    expect(speechCtor({ SpeechRecognition: FakeRec })).toBe(FakeRec);
    expect(speechCtor({ webkitSpeechRecognition: FakeRec })).toBe(FakeRec);
    expect(speechCtor({})).toBeNull();
    expect(speechCtor(undefined)).toBeNull();
    const { d, log } = mk({});
    expect(d.supported).toBe(false);
    expect(() => { d.start(); d.stop(); d.dispose(); }).not.toThrow();
    expect(log.state).toEqual([]);
  });
  it("tap to start (listening), interim text, final text, tap to stop", async () => {
    const { d, log } = mk({ webkitSpeechRecognition: FakeRec });
    expect(d.supported).toBe(true);
    d.start();
    const r = FakeRec.last!;
    expect(r.started && r.continuous && r.interimResults).toBe(true);
    expect(d.listening).toBe(true);
    r.onresult!(res([["hello wor", false]]));
    expect(log.interim.at(-1)).toBe("hello wor");
    r.onresult!(res([["hello world", true]]));
    r.onresult!(res([["hello world", true], ["it works", true]], 1));
    expect(log.text).toEqual(["hello world", "it works"]);
    d.stop();
    await new Promise((x) => setTimeout(x, 10));
    expect(r.stopped).toBe(true);
    expect(d.listening).toBe(false);
    expect(log.state).toEqual([true, false]);
  });
  it("cumulative finals (some Android engines) are not added twice", () => {
    expect(mergeFinal("", "hello")).toBe("hello");
    expect(mergeFinal("hello", "hello world")).toBe("world");
    expect(mergeFinal("hello world", "hello world")).toBe("");
    expect(mergeFinal("hello world", "something else")).toBe("something else");
    expect(mergeFinal("a b", "   ")).toBe("");
  });
  it("appending respects the 1000-character cap and spacing", () => {
    expect(appendDictation("", "hi", 1000)).toEqual({ text: "hi", full: false });
    expect(appendDictation("hi", "there", 1000).text).toBe("hi there");
    expect(appendDictation("hi ", "there", 1000).text).toBe("hi there");
    const r = appendDictation("x".repeat(995), "abcdefghij", 1000);
    expect(r.text.length).toBe(1000);
    expect(r.full).toBe(true);
    expect(appendDictation("x".repeat(1000), "more", 1000).text.length).toBe(1000);
  });
  it("a refusal (iOS Home Screen app, or the player said no) is fatal and reported once; hiccups are not; nothing throws", () => {
    const { d, log } = mk({ webkitSpeechRecognition: FakeRec });
    d.start();
    FakeRec.last!.onerror!({ error: "service-not-allowed" });
    FakeRec.last!.onend!();
    expect(log.err).toEqual([["denied", true]]);
    expect(d.listening).toBe(false);
    d.start();
    FakeRec.last!.onerror!({ error: "no-speech" });
    FakeRec.last!.onerror!({ error: "network" });
    FakeRec.last!.onerror!({ error: "aborted" });
    expect(log.err.slice(1)).toEqual([["no-speech", false], ["network", false]]);
    // a constructor that throws, and a start() that throws
    const bad = mk({ SpeechRecognition: class { constructor() { throw new Error("nope"); } } });
    expect(() => bad.d.start()).not.toThrow();
    expect(bad.log.err).toEqual([["unavailable", true]]);
    const bad2 = mk({ SpeechRecognition: class { start() { throw new Error("denied"); } } });
    expect(() => bad2.d.start()).not.toThrow();
    expect(bad2.d.listening).toBe(false);
  });
  it("never stuck listening if the engine forgets to fire end; dispose aborts quietly", async () => {
    class Silent extends FakeRec { stop() { this.stopped = true; } }
    const { d } = mk({ webkitSpeechRecognition: Silent });
    d.start();
    d.stop();
    await new Promise((x) => setTimeout(x, 1600));
    expect(d.listening).toBe(false);
    const m = mk({ webkitSpeechRecognition: FakeRec });
    m.d.start();
    const r = FakeRec.last!;
    m.d.dispose();
    expect(r.aborted).toBe(true);
    expect(r.onresult).toBeNull();
  });
  it("sends no audio anywhere: no fetch, no WebSocket, no MediaRecorder in the speech code; the form says so", () => {
    expect(speechSrc).not.toMatch(/fetch\(|WebSocket|MediaRecorder|getUserMedia|XMLHttpRequest|sendBeacon/);
    expect(feedbackUiSrc).toMatch(/the game never records or sends your voice/);
    expect(feedbackUiSrc).toMatch(/id="fb-mic"/);
    expect(feedbackUiSrc).toMatch(/Use your keyboard's mic key instead|your keyboard's mic key/);
  });
});

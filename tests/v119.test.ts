// v1.19: the 🎤 is not offered in an iPhone / iPad Home Screen app (it froze there); everywhere else it is unchanged.
import { describe, expect, it } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { SAVE_VERSION } from "../src/game";
import { createDictation, isIosStandalone, speechCtor } from "../src/speech";
import swSrc from "../public/sw.js?raw";
import feedbackUiSrc from "../src/feedbackUi.ts?raw";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MACUA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
class Rec { start() {} stop() {} abort() {} }
const win = (nav: Record<string, unknown>, standalone = false, extra: Record<string, unknown> = {}) => ({ navigator: nav, matchMedia: (q: string) => ({ matches: standalone && q === "(display-mode: standalone)" }), ...extra });

describe("v1.19 release", () => {
  it("version, patch note on top, cache v57+, no save change", () => {
    expect(GAME_VERSION).toMatch(/^1\.(19|[2-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.19")!;
    expect(n).toBeTruthy();
    expect(n.notes.join(" ")).toMatch(/freezing/);
    expect(n.notes.join(" ")).toMatch(/Home Screen/);
    expect(n.notes.join(" ")).toMatch(/keyboard's mic key/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(57|5[89]|[6-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("iOS / iPadOS standalone detection", () => {
  it("navigator.standalone === true (iOS only) counts", () => {
    expect(isIosStandalone(win({ userAgent: IPHONE, standalone: true }))).toBe(true);
    expect(isIosStandalone(win({ userAgent: IPHONE, standalone: false }))).toBe(false);
  });
  it("display-mode: standalone on an iPhone / iPad UA counts", () => {
    expect(isIosStandalone(win({ userAgent: IPHONE }, true))).toBe(true);
    expect(isIosStandalone(win({ userAgent: IPHONE.replace("iPhone", "iPad") }, true))).toBe(true);
  });
  it("an iPad that reports as a Mac (with touch) counts, a real Mac doesn't", () => {
    expect(isIosStandalone(win({ userAgent: MACUA, platform: "MacIntel", maxTouchPoints: 5 }, true))).toBe(true);
    expect(isIosStandalone(win({ userAgent: MACUA, platform: "MacIntel", maxTouchPoints: 0 }, true))).toBe(false);
  });
  it("Safari tabs, Chrome Android (even installed), desktop: not iOS standalone", () => {
    expect(isIosStandalone(win({ userAgent: IPHONE }, false))).toBe(false);
    expect(isIosStandalone(win({ userAgent: ANDROID }, true))).toBe(false);
    expect(isIosStandalone(win({ userAgent: ANDROID }, false))).toBe(false);
    expect(isIosStandalone(win({ userAgent: MACUA, platform: "MacIntel", maxTouchPoints: 0 }, false))).toBe(false);
  });
  it("odd environments never throw", () => {
    expect(isIosStandalone({})).toBe(false);
    expect(isIosStandalone(win({ userAgent: IPHONE }, true, { matchMedia: () => { throw new Error("x"); } }))).toBe(false);
    expect(isIosStandalone(undefined)).toBe(false);
  });
});

describe("dictation availability", () => {
  const noop = { onText() {}, onInterim() {}, onState() {}, onError() {} };
  it("in an iPhone Home Screen app it is unsupported even though webkitSpeechRecognition exists (and start() does nothing)", () => {
    const w = win({ userAgent: IPHONE, standalone: true }, true, { webkitSpeechRecognition: Rec });
    expect(speechCtor(w)).toBe(Rec);
    const d = createDictation({ win: w, ...noop });
    expect(d.supported).toBe(false);
    expect(() => { d.start(); d.stop(); d.dispose(); }).not.toThrow();
    expect(d.listening).toBe(false);
  });
  it("in a Safari tab on iPhone, on Android and on desktop it is supported as before", () => {
    expect(createDictation({ win: win({ userAgent: IPHONE }, false, { webkitSpeechRecognition: Rec }), ...noop }).supported).toBe(true);
    expect(createDictation({ win: win({ userAgent: ANDROID }, true, { webkitSpeechRecognition: Rec }), ...noop }).supported).toBe(true);
    expect(createDictation({ win: win({ userAgent: MACUA, platform: "MacIntel", maxTouchPoints: 0 }, false, { SpeechRecognition: Rec }), ...noop }).supported).toBe(true);
  });
  it("the form keeps its fallback: no button and the keyboard-mic hint when unsupported", () => {
    expect(feedbackUiSrc).toMatch(/hasMic \? `<button[^`]*id="fb-mic"/);
    expect(feedbackUiSrc).toMatch(/Tip: your keyboard's mic key can dictate\./);
  });
});

// v1.22: the card's Report / × fire on pointerup (with another finger held), auto mana potion for a held skill / ⚔ after 0.3 s,
// and the audio rebuild (after returning to the app, and Settings → Sound off → on).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_VERSION, PATCH_NOTES } from "../src/data/patchNotes";
import { AUTO_MP_HOLD_S, Game, SAVE_VERSION, type GameEvents } from "../src/game";
import { TAP_DEDUPE_MS, onTap } from "../src/feedbackUi";
import { Sfx } from "../src/audio";
import swSrc from "../public/sw.js?raw";
import mainSrc from "../src/main.ts?raw";
import feedbackUiSrc from "../src/feedbackUi.ts?raw";

const events: GameEvents = { sound() {}, toast() {}, changed() {}, died() {}, levelUp() {}, shake() {} };

describe("v1.22 release", () => {
  it("version, patch note on top, cache v60+, save shape untouched", () => {
    expect(GAME_VERSION).toMatch(/^1\.(2[2-9]|[3-9]\d)/);
    const n = PATCH_NOTES.find((x) => x.version === "1.22")!;
    expect(n.notes.join(" ")).toMatch(/Report/);
    expect(n.notes.join(" ")).toMatch(/0\.3 s/);
    expect(n.notes.join(" ")).toMatch(/Sound off and on/);
    expect(swSrc).toMatch(/ember-crypt-shell-v(?:\d{3}|(?:(60|[6-9][1-9]|[7-9][0-9])))/);
    expect(SAVE_VERSION).toBe(8);
  });
});

describe("(1) the card's buttons fire on finger-lift, once", () => {
  const mk = () => {
    const el = new EventTarget();
    const t = { n: 0, now: 1000 };
    onTap(el, () => t.n++, () => t.now);
    const fire = (type: string) => el.dispatchEvent(new Event(type, { cancelable: true }));
    return { el, t, fire };
  };
  it("pointerdown + pointerup fires with NO click (another finger held: the browser sends none)", () => {
    const { t, fire } = mk();
    fire("pointerdown");
    fire("pointerup");
    expect(t.n).toBe(1);
  });
  it("the click that normally follows is swallowed: one tap, one fire", () => {
    const { t, fire } = mk();
    fire("pointerdown");
    fire("pointerup");
    t.now += 40;
    fire("click");
    expect(t.n).toBe(1);
  });
  it("a click alone (keyboard / assistive tech) still fires, and again after the dedupe window", () => {
    const { t, fire } = mk();
    fire("click");
    expect(t.n).toBe(1);
    t.now += TAP_DEDUPE_MS + 1;
    fire("click");
    expect(t.n).toBe(2);
  });
  it("a pointerup that began elsewhere, or after pointercancel, does nothing", () => {
    const { t, fire } = mk();
    fire("pointerup");
    expect(t.n).toBe(0);
    fire("pointerdown");
    fire("pointercancel");
    fire("pointerup");
    expect(t.n).toBe(0);
  });
  it("the card wires Report, × and the text through it (no bare click handlers left)", () => {
    expect(feedbackUiSrc).toMatch(/onTap\(root\.querySelector\("\.fbgo"\)!/);
    expect(feedbackUiSrc).toMatch(/onTap\(root\.querySelector\("\.fbx"\)!, hide\)/);
    expect(feedbackUiSrc).toMatch(/onTap\(root\.querySelector\("\.fbq"\)!, hide\)/);
    expect(feedbackUiSrc).not.toMatch(/querySelector\("\.(fbx|fbgo|fbq)"\)!\.addEventListener\("click"/);
  });
});

describe("(2) auto mana potion: held for 0.3 s", () => {
  const up = { mx: 0, my: 0, mag: 0, attack: false, skills: [false, false, false] };
  const held = { ...up, skills: [true, false, false] };
  const mkGame = () => {
    const g = new Game(events, null, 9);
    g.goDungeon(1);
    g.monsters = [];
    g.player.skills.howl = 1;
    g.player.slots = ["howl", null, null];
    g.player.mpPots = 3;
    g.player.mana = 0;
    return g;
  };
  const hold = (g: Game, s: number, inp = held) => {
    for (let i = 0; i < Math.round(s * 60); i++) {
      g.player.mana = Math.min(g.player.mana, 0);
      g.update(1 / 60, inp);
    }
  };
  it("the threshold is 0.3 s", () => expect(AUTO_MP_HOLD_S).toBe(0.3));
  it("holding a skill: nothing before 0.3 s, one potion right after, never a second one in the same shortage", () => {
    const g = mkGame();
    hold(g, 0.25);
    expect(g.player.mpPots).toBe(3);
    hold(g, 0.1);
    expect(g.player.mpPots).toBe(2);
    expect(g.player.manaLeft).toBeGreaterThan(0);
    // still holding and (forced) still short: the potion is restoring, so nothing more is drunk
    hold(g, 0.3);
    expect(g.player.mpPots).toBe(2);
  });
  it("released before 0.3 s: no drink, and a later hold starts the clock again", () => {
    const g = mkGame();
    hold(g, 0.2);
    g.update(0.05, up);
    expect(g.player.mpPots).toBe(3);
    for (let i = 0; i < 150; i++) g.update(1 / 60, up); // 2.5 s later: not a "second press within 1.5 s" any more
    hold(g, 0.2);
    expect(g.player.mpPots).toBe(3);
    hold(g, 0.15);
    expect(g.player.mpPots).toBe(2);
  });
  it("a repeating skill (Bash): the potion restores mana, the swings spend it, and the next shortage of the same hold drinks again", () => {
    const g = mkGame();
    g.player.skills.bash = 1;
    g.player.slots = ["bash", null, null];
    hold(g, 0.5);
    expect(g.player.mpPots).toBe(2);
    let max = 0;
    for (let i = 0; i < 60 * 12; i++) { // 12 s of holding, mana now behaves normally
      const before = g.player.mpPots;
      g.update(1 / 60, held);
      max = Math.max(max, before - g.player.mpPots);
    }
    expect(g.player.mpPots).toBeLessThan(2); // drank again for the next shortage
    expect(max).toBe(1); // never two in one go
  });
  it("the Auto mana switch off: nothing is drunk; no potions: nothing happens", () => {
    const g = mkGame();
    g.auto.mp = false;
    hold(g, 1);
    expect(g.player.mpPots).toBe(3);
    const h = mkGame();
    h.player.mpPots = 0;
    hold(h, 1);
    expect(h.player.mpPots).toBe(0);
  });
  it("⚔ with a mana skill on it works the same (castSlot is -1 there)", () => {
    const g = mkGame();
    g.player.mainAtk = "howl";
    hold(g, 0.25, { ...up, attack: true });
    expect(g.player.mpPots).toBe(3);
    hold(g, 0.15, { ...up, attack: true });
    expect(g.player.mpPots).toBe(2);
  });
  it("taps keep working: a second separate press within 1.5 s drinks at once", () => {
    const g = mkGame();
    g.update(0.02, held);
    g.update(0.02, up);
    g.player.mana = 0;
    g.update(0.3, held);
    expect(g.player.mpPots).toBe(2);
  });
});

describe("(3) audio: verify after resume, rebuild when stuck, Settings off → on rebuilds", () => {
  class FakeCtx {
    static all: FakeCtx[] = [];
    static resumeWorks = true;
    state = "suspended";
    closed = false;
    sampleRate = 44100;
    destination = {};
    onstatechange: (() => void) | null = null;
    constructor() { FakeCtx.all.push(this); }
    resume() { if (FakeCtx.resumeWorks) this.state = "running"; return Promise.resolve(); }
    close() { this.closed = true; this.state = "closed"; return Promise.resolve(); }
    createGain() { return { gain: { value: 1 }, connect() { return this; } }; }
    createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
  }
  const G = globalThis as any;
  beforeEach(() => {
    vi.useFakeTimers();
    FakeCtx.all = [];
    FakeCtx.resumeWorks = true;
    G.window = G;
    G.AudioContext = FakeCtx;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete G.AudioContext;
    delete G.window;
  });
  const flush = async (ms = 400) => { await vi.advanceTimersByTimeAsync(ms); };

  it("a normal tap: one context, running, no 'tap for sound'", async () => {
    const s = new Sfx();
    const silent: boolean[] = [];
    s.onSilent = (x) => silent.push(x);
    s.unlock();
    await flush();
    expect(FakeCtx.all.length).toBe(1);
    expect(s.state).toBe("running");
    expect(silent).toEqual([false]);
  });
  it("coming back to the app with a context that won't run: after 0.3 s it is flagged, and the NEXT tap closes it and builds a new one", async () => {
    const s = new Sfx();
    const silent: boolean[] = [];
    s.onSilent = (x) => silent.push(x);
    s.unlock();
    await flush();
    FakeCtx.all[0].state = "interrupted"; // iOS after backgrounding
    FakeCtx.resumeWorks = false;
    s.visibility(true);
    await flush(250);
    expect(silent).toEqual([false]); // not yet: it waits the full 0.3 s
    await flush(100);
    expect(silent).toEqual([false, true]); // "tap for sound" shown
    FakeCtx.resumeWorks = true;
    s.unlock(); // the tap
    expect(FakeCtx.all.length).toBe(2);
    expect(FakeCtx.all[0].closed).toBe(true);
    await flush();
    expect(s.state).toBe("running");
    expect(silent).toEqual([false, true, false]); // hint gone
  });
  it("a context that resumes fine is never rebuilt", async () => {
    const s = new Sfx();
    s.unlock();
    await flush();
    for (let i = 0; i < 5; i++) { s.visibility(true); s.unlock(); await flush(); }
    expect(FakeCtx.all.length).toBe(1);
  });
  it("Settings: Sound off then on rebuilds (new AudioContext, old one closed, running again)", async () => {
    const s = new Sfx();
    s.unlock();
    await flush();
    const first = FakeCtx.all[0];
    s.setEnabled(false);
    expect(s.enabled).toBe(false);
    expect(FakeCtx.all.length).toBe(1); // turning it OFF just stops sounds
    s.setEnabled(true);
    expect(FakeCtx.all.length).toBe(2);
    expect(first.closed).toBe(true);
    await flush();
    expect(s.enabled).toBe(true);
    expect(s.state).toBe("running");
  });
  it("setEnabled(true) while already on does nothing; sound off never shows the hint", async () => {
    const s = new Sfx();
    s.unlock();
    await flush();
    s.setEnabled(true);
    expect(FakeCtx.all.length).toBe(1);
    const silent: boolean[] = [];
    s.onSilent = (x) => silent.push(x);
    s.setEnabled(false);
    FakeCtx.all[0].state = "interrupted";
    FakeCtx.resumeWorks = false;
    s.visibility(true);
    await flush();
    expect(silent).toEqual([false]); // only the "clear" from turning it off
  });
  it("the wiring: Settings uses setEnabled, the hint exists, visibility re-checks", () => {
    expect(mainSrc).toMatch(/sfx\.setEnabled\(settings\.sound\)/);
    expect(mainSrc).toMatch(/Tap for sound/);
    expect(mainSrc).toMatch(/sfx\.onSilent = /);
  });
});

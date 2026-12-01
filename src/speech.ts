/**
 * v1.18: lightweight dictation for the Report / Feedback box, using the browser's own Web Speech API
 * (SpeechRecognition / webkitSpeechRecognition). Free, no servers of ours, no library. The game never records, stores or
 * sends audio: the browser's speech service (Apple's on iOS Safari, Google's in Chrome) turns the voice into text and hands
 * the text to the page. Everything is feature-detected and wrapped: where it is missing or refused, `supported` is false
 * (or a fatal error is reported once) and nothing throws.
 */
export type SpeechErrorKind = "unavailable" | "denied" | "no-speech" | "network" | "audio" | "other";

/** the recognizer class of this browser, if there is one */
export function speechCtor(win: unknown = typeof window !== "undefined" ? window : undefined): (new () => any) | null {
  const w = win as Record<string, unknown> | undefined;
  const c = w?.SpeechRecognition ?? w?.webkitSpeechRecognition;
  return typeof c === "function" ? (c as new () => any) : null;
}

/**
 * Some engines (older Android Chrome) report final results cumulatively ("hello", then "hello world"): add only what is new.
 * `have` is everything this listening session has already added.
 */
export function mergeFinal(have: string, f: string): string {
  const t = f.trim();
  if (!t) return "";
  if (!have) return t;
  const h = have.trim();
  if (t === h || h.endsWith(t)) return ""; // the same thing again
  if (t.startsWith(h)) return t.slice(h.length).trim(); // cumulative
  return t;
}

/** append a dictated piece to the box text with one space between, never past the cap; returns the new text and whether it hit the cap */
export function appendDictation(text: string, piece: string, max: number): { text: string; full: boolean } {
  const p = piece.trim();
  if (!p) return { text, full: text.length >= max };
  const sep = text && !/\s$/.test(text) ? " " : "";
  const out = (text + sep + p).slice(0, max);
  return { text: out, full: out.length >= max };
}

/**
 * v1.19: iPhone / iPad Home Screen apps (standalone). Dictation there froze (it could not be stopped and recorded nothing),
 * so the mic is not offered in that mode; the keyboard's own mic key is the way to dictate. Detected by `navigator.standalone`
 * (iOS only), or display-mode: standalone on an iOS / iPadOS WebKit UA (an iPad that reports itself as a Mac counts: it has touch).
 */
export function isIosStandalone(win: unknown = typeof window !== "undefined" ? window : undefined): boolean {
  try {
    const w = win as { navigator?: any; matchMedia?: (q: string) => { matches: boolean } } | undefined;
    const nav = w?.navigator ?? (typeof navigator !== "undefined" ? navigator : undefined);
    if (!nav) return false;
    if (nav.standalone === true) return true;
    const ua = String(nav.userAgent ?? "");
    const ios = /iPhone|iPad|iPod/.test(ua) || (nav.platform === "MacIntel" && Number(nav.maxTouchPoints) > 1);
    if (!ios) return false;
    const mm = w?.matchMedia ?? (typeof matchMedia !== "undefined" ? matchMedia : undefined);
    return !!mm?.call(w, "(display-mode: standalone)")?.matches;
  } catch {
    return false;
  }
}

export interface DictationOpts {
  /** the window to look in (tests pass a fake) */
  win?: unknown;
  lang?: string;
  /** a finished phrase, already de-duplicated: append it */
  onText(text: string): void;
  /** the phrase still being heard ("" when none) */
  onInterim(text: string): void;
  onState(listening: boolean): void;
  /** `fatal`: this app or browser will never allow it (hide the mic); the rest are one-off hiccups */
  onError(kind: SpeechErrorKind, fatal: boolean): void;
}
export interface Dictation {
  readonly supported: boolean;
  readonly listening: boolean;
  start(): void;
  stop(): void;
  /** drop everything (the form is closing) */
  dispose(): void;
}

export function createDictation(o: DictationOpts): Dictation {
  const Ctor = isIosStandalone(o.win) ? null : speechCtor(o.win); // not offered in an iPhone/iPad Home Screen app
  let rec: any = null;
  let on = false;
  let have = "";
  const setOn = (v: boolean) => {
    if (on === v) return;
    on = v;
    try {
      o.onState(v);
    } catch {
      /* a UI hiccup must not break the recognizer */
    }
  };
  const safe = <T>(f: () => T): T | undefined => {
    try {
      return f();
    } catch {
      return undefined;
    }
  };
  const d: Dictation = {
    supported: !!Ctor,
    get listening() {
      return on;
    },
    start() {
      if (!Ctor || on) return;
      have = "";
      try {
        const r = new Ctor();
        rec = r;
        r.lang = o.lang || (typeof navigator !== "undefined" && navigator.language) || "en-US";
        r.continuous = true;
        r.interimResults = true;
        r.maxAlternatives = 1;
        r.onresult = (e: any) => {
          safe(() => {
            let interim = "";
            for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
              const res = e.results[i];
              const t = String(res?.[0]?.transcript ?? "");
              if (res?.isFinal) {
                const add = mergeFinal(have, t);
                if (add) {
                  have = `${have} ${add}`.trim();
                  o.onText(add);
                }
              } else interim += t;
            }
            o.onInterim(interim.trim());
          });
        };
        r.onerror = (e: any) => {
          const code = String(e?.error ?? "");
          if (code === "aborted") return; // we stopped it ourselves
          const kind: SpeechErrorKind =
            code === "not-allowed" || code === "service-not-allowed" ? "denied" : code === "no-speech" ? "no-speech" : code === "network" ? "network" : code === "audio-capture" ? "audio" : "other";
          // denied = this app/browser refuses (iOS Home Screen apps on older iOS, or the player said no): the mic goes away
          safe(() => o.onError(kind, kind === "denied"));
        };
        r.onend = () => {
          safe(() => o.onInterim(""));
          rec = null;
          setOn(false);
        };
        r.start();
        setOn(true);
      } catch {
        rec = null;
        setOn(false);
        safe(() => o.onError("unavailable", true));
      }
    },
    stop() {
      if (!rec) return setOn(false);
      safe(() => rec.stop()); // lets the last words arrive, then onend
      // some engines never fire onend after stop(): do not stay stuck "listening"
      const r = rec;
      setTimeout(() => {
        if (rec === r) {
          rec = null;
          safe(() => o.onInterim(""));
          setOn(false);
        }
      }, 1500);
    },
    dispose() {
      const r = rec;
      rec = null;
      if (r) {
        r.onresult = r.onerror = r.onend = null;
        safe(() => r.abort());
      }
      on = false;
    },
  };
  return d;
}

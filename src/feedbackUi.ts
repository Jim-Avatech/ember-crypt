/**
 * v1.17: the Report / Feedback form (a modal, like the nickname prompt) and the small "Anything feel off?" card that
 * appears after a death or a boss kill. The card never pauses anything and never covers the controls: one tap on × (or ~6 s)
 * and it is gone.
 */
import { appendDictation, createDictation } from "./speech";
import { ATTACHED_TEXT, FB_CATEGORIES, FB_MAX, PROMPT_SHOW_MS, clampMessage, isFbCategory, type Delivery, type FbCategory } from "./feedback";

let form: HTMLElement | null = null;
let card: HTMLElement | null = null;
let formCleanup: (() => void) | null = null;
export const feedbackOpen = () => !!form;
export const feedbackCardOpen = () => !!card;

export interface ReportFormOpts {
  category?: FbCategory;
  /** sends (or queues) the report */
  submit(category: FbCategory, message: string): Promise<Delivery>;
  done(d: Delivery): void;
  cancelled?(): void;
  /** tests: a fake window (visualViewport, SpeechRecognition) */
  win?: Window;
}

export interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}
/** the part of the screen the form may use: the visual viewport (what is left above the on-screen keyboard), else the window */
export function fitRect(win: { innerWidth: number; innerHeight: number; visualViewport?: { width: number; height: number; offsetTop: number; offsetLeft: number } | null }): Rect {
  const v = win.visualViewport;
  if (v && v.width > 0 && v.height > 0) return { top: Math.max(0, v.offsetTop), left: Math.max(0, v.offsetLeft), width: v.width, height: v.height };
  return { top: 0, left: 0, width: win.innerWidth, height: win.innerHeight };
}
/**
 * Portrait or landscape for the form. The width only changes when the phone is rotated (the on-screen keyboard changes the
 * height), so the orientation is re-decided only when the width changed: opening the keyboard never flips the layout.
 */
export function nextPortrait(prev: { w: number; portrait: boolean } | null, w: number, h: number): { w: number; portrait: boolean } {
  if (!prev || prev.w !== w) return { w, portrait: h > w };
  return prev;
}

export function openReportForm(o: ReportFormOpts) {
  if (form) return;
  hideFeedbackCard();
  const win = (o.win ?? window) as Window;
  const root = document.createElement("div");
  root.className = "fbform";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Report or feedback");
  const cats = FB_CATEGORIES.map(([id, label]) => `<button type="button" class="gbtn fbcat" data-cat="${id}" aria-pressed="false">${label}</button>`).join("");
  const dict = createDictation({
    win: win,
    onText: (t) => addText(t),
    onInterim: (t) => {
      interim = t;
      paintNote();
    },
    onState: (on) => {
      listening = on;
      paintMic();
      paintNote();
    },
    onError: (kind, fatal) => {
      if (fatal) {
        micGone = true;
        note = { kind: "info", text: "Dictation isn't available here. Use your keyboard's mic key instead." };
        paintMic();
      } else if (kind === "no-speech") note = { kind: "info", text: "Didn't hear anything. Tap 🎤 and try again." };
      else if (kind === "network") note = { kind: "err", text: "Dictation needs a connection. You can still type." };
      else if (kind === "audio") note = { kind: "err", text: "No microphone found. You can still type." };
      else note = { kind: "err", text: "Dictation stopped. You can still type." };
      paintNote();
    },
  });
  const hasMic = dict.supported;
  root.innerHTML = `<div class="nbox fbbox">
    <b class="fbtitle">Report / Feedback</b>
    <div class="fbcats" role="group" aria-label="Category">${cats}</div>
    <div class="fbtxt">
      <textarea id="fb-text" maxlength="${FB_MAX}" rows="3" spellcheck="true" placeholder="What happened, or what would you change?" aria-label="Your report"></textarea>
      ${hasMic ? `<button type="button" class="fbmic" id="fb-mic" aria-pressed="false" aria-label="Dictate: tap to speak, tap again to stop" title="Dictate">🎤</button>` : ""}
    </div>
    <div class="fbline"><span class="nerr" id="fb-err" role="alert" data-kind="info"></span><span class="fbcount" id="fb-count">0/${FB_MAX}</span></div>
    <p class="fbattach" id="fb-attach">${ATTACHED_TEXT}${hasMic ? " The 🎤 uses your browser's own speech service; the game never records or sends your voice." : ""}</p>
    <p class="fbattach fbshort">Sends game info, never your save code.</p>
    <div class="nrow"><button id="fb-send" class="gbtn hot" type="button">Send</button><button id="fb-cancel" class="gbtn dim" type="button">Cancel</button></div>
  </div>`;
  document.body.appendChild(root);
  form = root;
  let cat: FbCategory = o.category && isFbCategory(o.category) ? o.category : "bug";
  const text = root.querySelector<HTMLTextAreaElement>("#fb-text")!;
  const err = root.querySelector<HTMLElement>("#fb-err")!;
  const count = root.querySelector<HTMLElement>("#fb-count")!;
  const send = root.querySelector<HTMLButtonElement>("#fb-send")!;
  const mic = root.querySelector<HTMLButtonElement>("#fb-mic");
  let listening = false;
  let micGone = false;
  let interim = "";
  let note: { kind: "info" | "err"; text: string } = { kind: "info", text: hasMic ? "" : "Tip: your keyboard's mic key can dictate." };
  const paintNote = () => {
    if (listening) {
      err.dataset.kind = "live";
      err.textContent = interim ? `● ${interim.slice(-70)}` : "● Listening… tap 🎤 to stop";
    } else {
      err.dataset.kind = note.kind;
      err.textContent = note.text;
    }
  };
  const paintMic = () => {
    if (!mic) return;
    mic.hidden = micGone;
    mic.classList.toggle("on", listening);
    mic.setAttribute("aria-pressed", String(listening));
    mic.textContent = listening ? "⏹" : "🎤";
    root.classList.toggle("listening", listening);
  };
  const paintCount = () => (count.textContent = `${text.value.length}/${FB_MAX}`);
  function addText(piece: string) {
    const r = appendDictation(text.value, piece, FB_MAX);
    text.value = r.text;
    paintCount();
    text.scrollTop = text.scrollHeight;
    if (r.full) {
      note = { kind: "info", text: `That's the ${FB_MAX}-character limit.` };
      dict.stop();
    }
  }
  paintNote();
  const paint = () => {
    root.querySelectorAll<HTMLElement>(".fbcat").forEach((b) => {
      const on = b.dataset.cat === cat;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  };
  paint();
  root.querySelectorAll<HTMLElement>(".fbcat").forEach((b) =>
    b.addEventListener("click", () => {
      if (isFbCategory(b.dataset.cat)) cat = b.dataset.cat;
      paint();
    }),
  );
  mic?.addEventListener("click", () => {
    note = { kind: "info", text: "" };
    if (dict.listening) dict.stop();
    else {
      text.blur(); // keeps the keyboard out of the way while talking
      dict.start();
    }
  });
  text.addEventListener("input", () => {
    paintCount();
    if (!listening && note.text && note.kind === "err") {
      note = { kind: "info", text: "" };
      paintNote();
    }
    if (err.textContent && err.dataset.kind === "err" && !listening) paintNote();
  });
  // typing must never reach the game's key handlers
  for (const ev of ["keydown", "keyup"] as const) text.addEventListener(ev, (e) => e.stopPropagation());

  // ---- layout: portrait gets a tall box; the form always fits what is above the keyboard
  let orient: { w: number; portrait: boolean } | null = null;
  const fit = () => {
    const r = fitRect(win as never);
    root.style.setProperty("--fbt", `${r.top}px`);
    root.style.setProperty("--fbl", `${r.left}px`);
    root.style.setProperty("--fbw", `${r.width}px`);
    root.style.setProperty("--fbh", `${r.height}px`);
    orient = nextPortrait(orient, win.innerWidth, win.innerHeight);
    root.classList.toggle("fbp", orient.portrait);
    // the keyboard is up when the visible height is well under the layout height (or the box has focus on a short screen)
    const kb = r.height < win.innerHeight - 60 || (document.activeElement === text && r.height < (orient.portrait ? 520 : 260));
    root.classList.toggle("fbkb", kb);
  };
  fit();
  const vv = win.visualViewport;
  const onRot = () => setTimeout(fit, 250);
  vv?.addEventListener("resize", fit);
  vv?.addEventListener("scroll", fit);
  win.addEventListener("resize", fit);
  win.addEventListener("orientationchange", onRot);
  text.addEventListener("focus", () => {
    fit();
    setTimeout(fit, 350); // iOS animates the keyboard in
  });
  text.addEventListener("blur", () => setTimeout(fit, 100));
  formCleanup = () => {
    vv?.removeEventListener("resize", fit);
    vv?.removeEventListener("scroll", fit);
    win.removeEventListener("resize", fit);
    win.removeEventListener("orientationchange", onRot);
    dict.dispose();
  };

  const close = () => {
    formCleanup?.();
    formCleanup = null;
    root.remove();
    form = null;
  };
  let busy = false;
  const go = async () => {
    if (busy) return;
    dict.stop();
    const msg = clampMessage(text.value);
    if (!msg) {
      note = { kind: "err", text: "Write a few words first." };
      paintNote();
      text.focus();
      return;
    }
    busy = true;
    send.disabled = true;
    note = { kind: "info", text: "Sending…" };
    paintNote();
    let d: Delivery = "queued";
    try {
      d = await o.submit(cat, msg);
    } finally {
      busy = false;
      send.disabled = false;
    }
    close();
    o.done(d);
  };
  send.addEventListener("click", () => void go());
  root.querySelector("#fb-cancel")!.addEventListener("click", () => {
    if (busy) return;
    close();
    o.cancelled?.();
  });
}

export function closeReportForm() {
  formCleanup?.();
  formCleanup = null;
  form?.remove();
  form = null;
}

// ---------------------------------------------------------------------------------------------------------------- the card
export type CardKind = "death" | "boss";
export interface CardOpts {
  kind: CardKind;
  onReport(): void;
  onClose?(): void;
  showMs?: number;
}
export function showFeedbackCard(o: CardOpts) {
  if (card || form) return;
  const root = document.createElement("div");
  root.className = "fbcard";
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Feedback");
  root.innerHTML = `<div class="fbq">Anything feel off?<small>Sends game info, never your save.</small></div>
    <button type="button" class="gbtn hot fbgo" data-act="fb-report">Report</button>
    <button type="button" class="fbx" data-act="fb-close" aria-label="Dismiss">×</button>`;
  document.body.appendChild(root);
  card = root;
  const timer = setTimeout(() => hide(), o.showMs ?? PROMPT_SHOW_MS);
  const hide = () => {
    clearTimeout(timer);
    if (card !== root) return;
    root.remove();
    card = null;
    o.onClose?.();
  };
  // v1.22: fire on finger-lift, not on "click": a browser sends no click when another finger is still down (holding the
  // attack button with one thumb and tapping Report with the other did nothing). The click that follows is ignored.
  onTap(root.querySelector(".fbx")!, hide);
  onTap(root.querySelector(".fbgo")!, () => {
    hide();
    o.onReport();
  });
  // the whole card is tiny: a tap anywhere on its text also dismisses it
  onTap(root.querySelector(".fbq")!, hide);
}
export function hideFeedbackCard() {
  const b = card?.querySelector<HTMLElement>(".fbx");
  if (b) b.click();
  else {
    card?.remove();
    card = null;
  }
}

/**
 * v1.22: run `fn` once per tap: on pointerup after a pointerdown on the same element (works with another finger held down),
 * or on a plain click (keyboard, assistive tech, a mouse without pointer events); the click that a pointerup tap is followed
 * by is swallowed, so it never fires twice. A drag off the element (pointercancel / pointerup elsewhere) does nothing.
 */
export const TAP_DEDUPE_MS = 800;
export function onTap(el: EventTarget, fn: () => void, now: () => number = () => Date.now()) {
  let down = false;
  let firedAt = -1e9;
  el.addEventListener("pointerdown", () => {
    down = true;
  });
  el.addEventListener("pointercancel", () => {
    down = false;
  });
  el.addEventListener("pointerup", () => {
    if (!down) return;
    down = false;
    firedAt = now();
    fn();
  });
  el.addEventListener("click", (e) => {
    if (now() - firedAt < TAP_DEDUPE_MS) {
      (e as Event).preventDefault?.();
      return;
    }
    fn();
  });
}

let toastEl: HTMLElement | null = null;
let toastTimer = 0;
/** "Thanks, logged!": its own toast, above everything (the game's toast sits under open panels) */
export function showFeedbackToast(text: string, ms = 3200) {
  if (!toastEl) {
    toastEl = document.createElement("div");
    toastEl.className = "fbtoast";
    toastEl.setAttribute("role", "status");
    document.body.appendChild(toastEl);
  }
  const el = toastEl;
  el.textContent = text;
  el.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("on"), ms);
}

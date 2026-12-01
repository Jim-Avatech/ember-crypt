/**
 * v1.17: the Report / Feedback form (a modal, like the nickname prompt) and the small "Anything feel off?" card that
 * appears after a death or a boss kill. The card never pauses anything and never covers the controls: one tap on × (or ~6 s)
 * and it is gone.
 */
import { ATTACHED_TEXT, FB_CATEGORIES, FB_MAX, PROMPT_SHOW_MS, clampMessage, isFbCategory, type Delivery, type FbCategory } from "./feedback";

let form: HTMLElement | null = null;
let card: HTMLElement | null = null;
export const feedbackOpen = () => !!form;
export const feedbackCardOpen = () => !!card;

export interface ReportFormOpts {
  category?: FbCategory;
  /** sends (or queues) the report */
  submit(category: FbCategory, message: string): Promise<Delivery>;
  done(d: Delivery): void;
  cancelled?(): void;
}

export function openReportForm(o: ReportFormOpts) {
  if (form) return;
  hideFeedbackCard();
  const root = document.createElement("div");
  root.className = "fbform";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Report or feedback");
  const cats = FB_CATEGORIES.map(([id, label]) => `<button type="button" class="gbtn fbcat" data-cat="${id}" aria-pressed="false">${label}</button>`).join("");
  root.innerHTML = `<div class="nbox fbbox">
    <b>Report / Feedback</b>
    <div class="fbcats" role="group" aria-label="Category">${cats}</div>
    <textarea id="fb-text" maxlength="${FB_MAX}" rows="3" spellcheck="true" placeholder="What happened, or what would you change?" aria-label="Your report"></textarea>
    <div class="fbline"><span class="nerr" id="fb-err" role="alert"></span><span class="fbcount" id="fb-count">0/${FB_MAX}</span></div>
    <p class="fbattach" id="fb-attach">${ATTACHED_TEXT}</p>
    <div class="nrow"><button id="fb-send" class="gbtn hot" type="button">Send</button><button id="fb-cancel" class="gbtn dim" type="button">Cancel</button></div>
  </div>`;
  document.body.appendChild(root);
  form = root;
  let cat: FbCategory = o.category && isFbCategory(o.category) ? o.category : "bug";
  const text = root.querySelector<HTMLTextAreaElement>("#fb-text")!;
  const err = root.querySelector<HTMLElement>("#fb-err")!;
  const count = root.querySelector<HTMLElement>("#fb-count")!;
  const send = root.querySelector<HTMLButtonElement>("#fb-send")!;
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
  text.addEventListener("input", () => {
    count.textContent = `${text.value.length}/${FB_MAX}`;
    if (err.textContent) err.textContent = "";
  });
  // typing must never reach the game's key handlers
  for (const ev of ["keydown", "keyup"] as const) text.addEventListener(ev, (e) => e.stopPropagation());
  const close = () => {
    root.remove();
    form = null;
  };
  let busy = false;
  const go = async () => {
    if (busy) return;
    const msg = clampMessage(text.value);
    if (!msg) {
      err.textContent = "Write a few words first.";
      text.focus();
      return;
    }
    busy = true;
    send.disabled = true;
    err.textContent = "Sending…";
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
  root.querySelector(".fbx")!.addEventListener("click", hide);
  root.querySelector(".fbgo")!.addEventListener("click", () => {
    hide();
    o.onReport();
  });
  // the whole card is tiny: a tap anywhere on its text also dismisses it
  root.querySelector(".fbq")!.addEventListener("click", hide);
}
export function hideFeedbackCard() {
  const b = card?.querySelector<HTMLElement>(".fbx");
  if (b) b.click();
  else {
    card?.remove();
    card = null;
  }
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

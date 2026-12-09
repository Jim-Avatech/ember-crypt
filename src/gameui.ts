/**
 * Ember Crypt game-UI kit (art/settings-mocks). A handful of small HTML-string builders that match how the rest of ui.ts renders
 * (innerHTML + data-act taps), styled in styles.css under .gu-*: dark stone/leather frames, gold trim, ember accents, serif
 * headers, 44 px touch targets. No framework, no runtime cost beyond a few hundred bytes of strings.
 */
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** a framed panel with a serif header and a gold rule: the building block of every settings screen */
export function gFrame(title: string, inner: string, o: { icon?: string; cls?: string; id?: string } = {}): string {
  return `<section class="gu-frame ${o.cls ?? ""}"${o.id ? ` id="${o.id}"` : ""}><header class="gu-fh">${o.icon ? `<i>${o.icon}</i>` : ""}<span>${title}</span></header><div class="gu-fb">${inner}</div></section>`;
}

/** an on/off row: label, one-line note, and a lever that says ON / OFF in words (not only by colour) */
export function gToggle(label: string, note: string, on: boolean, act: string, key = ""): string {
  return `<button class="gu-row gu-toggle ${on ? "on" : ""}" data-act="${act}"${key ? ` data-key="${key}"` : ""} role="switch" aria-checked="${on}">
    <span class="gu-tl">${label}${note ? `<small>${note}</small>` : ""}</span><span class="gu-sw"><b>${on ? "ON" : "OFF"}</b><i></i></span></button>`;
}

/** a value picker: − [notches] +  (every notch is tappable too) */
export function gStepper(label: string, value: number, min: number, max: number, step: number, o: { actStep: string; actSet: string; off?: boolean }): string {
  const n = Math.round((max - min) / step) + 1;
  const cells = Array.from({ length: n }, (_, i) => {
    const v = min + i * step;
    return `<button class="gu-notch ${v <= value ? "on" : ""}" data-act="${o.actSet}" data-v="${v}" aria-label="${v}%"></button>`;
  }).join("");
  return `<div class="gu-row gu-step ${o.off ? "off" : ""}"><span class="gu-tl">${label}</span>
    <button class="gbtn" data-act="${o.actStep}" data-d="${-step}" aria-label="Lower">−</button>
    <span class="gu-notches">${cells}</span>
    <button class="gbtn" data-act="${o.actStep}" data-d="${step}" aria-label="Higher">+</button><b class="gu-val">${value}%</b></div>`;
}

/** a collapsible row (state lives in the caller, the tap is data-act="su-acc") */
export function gAcc(key: string, title: string, open: boolean, body: string, sub = ""): string {
  return `<div class="gu-acc ${open ? "open" : ""}"><button class="gu-acch" data-act="su-acc" data-k="${key}" aria-expanded="${open}"><span>${title}${sub ? ` <em>${sub}</em>` : ""}</span><i>${open ? "▾" : "▸"}</i></button>${open ? `<div class="gu-accb">${body}</div>` : ""}</div>`;
}

/** a danger-zone row; the tap asks, a red box then spells out what happens and needs a second, different button */
export function gDanger(key: string, title: string, desc: string, btn: string, ask: boolean, okBtn: string, okAct = "su-ok"): string {
  if (ask)
    return `<div class="gu-confirm" role="alertdialog"><b>${title}?</b><p>${desc}</p><div class="gu-btns"><button class="gu-dbtn hot" data-act="${okAct}" data-k="${key}">${okBtn}</button><button class="gbtn dim" data-act="su-no">Keep playing</button></div></div>`;
  return `<div class="gu-row gu-drow"><span class="gu-tl">${title}<small>${desc}</small></span><button class="gu-dbtn" data-act="su-ask" data-k="${key}">${btn}</button></div>`;
}

/** "2026-12-07" → "Dec 7, 2026" (the string is already a Denver calendar day, so no time zone maths here) */
export function gDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] ?? "";
  return `${mon} ${d}, ${y}`;
}

/** one patch note as a gold-trimmed bar: chevron, version, date. The body is only built when the bar is open. */
export function gPatchBar(version: string, date: string | undefined, open: boolean, body: () => string): string {
  const k = `pn-${version}`;
  const when = date ? gDate(date) : "";
  return `<div class="gu-pn ${open ? "open" : ""}"><button class="gu-pnb" data-act="su-pn" data-k="${k}" aria-expanded="${open}" aria-controls="${k}-b">
      <i class="gu-chev" aria-hidden="true">▸</i><b class="gu-pnv">v${esc(version)}</b>${when ? `<time class="gu-pnd" datetime="${esc(date ?? "")}">${when}</time>` : ""}
    </button>${open ? `<div class="gu-pnc" id="${k}-b">${body()}</div>` : ""}</div>`;
}

/**
 * v1.11: the one-time "choose a nickname" prompt. Sharing play stats is part of playing, so this is the only step:
 * a nickname (no invite code, no email). It can be skipped for now ("Not now": it asks again on a later launch),
 * and the nickname can be changed in Settings → Play stats.
 */
export interface NickPromptOpts {
  /** null = joined, otherwise the message to show */
  submit(nickname: string): Promise<string | null>;
  later(): void;
  done(): void;
}
let el: HTMLElement | null = null;
export const nickPromptOpen = () => !!el;

export function openNickPrompt(o: NickPromptOpts) {
  if (el) return;
  const root = document.createElement("div");
  root.className = "nickprompt";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Choose a nickname");
  root.innerHTML = `<div class="nbox">
    <b>Choose a nickname</b>
    <p>Playing Ember Crypt shares your play stats (time played, floors, deaths, kills, gear and skills) with the developer, under this nickname, to help balance the game. No email, name or location. You can change it, stop sharing or delete your data in Settings → Play stats.</p>
    <input id="np-nick" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="Nickname (2–20 characters)" aria-label="Nickname"/>
    <div class="nerr" id="np-err" role="alert"></div>
    <div class="nrow"><button id="np-ok" class="gbtn hot">Start</button><button id="np-later" class="gbtn dim">Not now</button></div>
  </div>`;
  document.body.appendChild(root);
  el = root;
  const input = root.querySelector<HTMLInputElement>("#np-nick")!;
  const err = root.querySelector<HTMLElement>("#np-err")!;
  const ok = root.querySelector<HTMLButtonElement>("#np-ok")!;
  const close = () => {
    root.remove();
    el = null;
  };
  let busy = false;
  const go = async () => {
    if (busy) return;
    const nick = input.value.trim();
    if (!nick) {
      err.textContent = "Enter a nickname.";
      return;
    }
    busy = true;
    ok.disabled = true;
    err.textContent = "Working…";
    const m = await o.submit(nick);
    busy = false;
    ok.disabled = false;
    if (m) err.textContent = m;
    else {
      close();
      o.done();
    }
  };
  ok.addEventListener("click", () => void go());
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") void go();
  });
  root.querySelector("#np-later")!.addEventListener("click", () => {
    close();
    o.later();
  });
}

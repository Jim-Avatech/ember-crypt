/**
 * v1.10: the developer's stats dashboard. Loaded on demand (its own chunk), phone-first.
 *
 * The page only draws what the server returns. The server decides who may read: every admin_* function checks that the
 * caller's key belongs to a player marked is_admin (set only by the developer, in SQL). A normal player opening this page
 * just sees "Locked", and the server would refuse their requests anyway. No third-party code or analytics.
 */
import { BASE_BY_ID } from "./data/items";
import type { Mod } from "./data/items";
import { modText } from "./data/affixes";
import { SKILL_BY_ID } from "./data/skills";

export interface AdminApi {
  /** what this device knows (the server has the final say) */
  who(): { joined: boolean; admin: boolean; nickname: string };
  /** ask the server who we are. state: admin | notadmin | offline | unjoined (no account here, or the server no longer knows the key) | error */
  refresh(): Promise<{ state: "admin" | "notadmin" | "offline" | "unjoined" | "error"; detail: string }>;
  call(fn: "admin_overview" | "admin_players" | "admin_hero" | "admin_balance", args?: Record<string, unknown>): Promise<{ ok: true; data: any } | { ok: false; error: string }>;
}
export interface AdminDeps {
  api: AdminApi | null;
  onClose(): void;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);
const fmt = (n: unknown) => num(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const dur = (s: unknown) => {
  const x = Math.round(num(s));
  if (x < 60) return `${x}s`;
  if (x < 3600) return `${Math.round(x / 60)}m`;
  const h = Math.floor(x / 3600);
  return `${h}h ${String(Math.round((x % 3600) / 60)).padStart(2, "0")}m`;
};
const pct = (a: unknown, b: unknown) => (num(b) > 0 ? `${((num(a) / num(b)) * 100).toFixed(num(a) / num(b) < 0.1 ? 1 : 0)}%` : "–");
const ago = (iso: unknown) => {
  const t = Date.parse(String(iso ?? ""));
  if (!Number.isFinite(t)) return "–";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 2 ? "now" : m < 90 ? `${m}m ago` : m < 2880 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
const CLS: Record<string, string> = { barbarian: "Barbarian", amazon: "Amazon", sorceress: "Sorceress" };
const clsName = (c: unknown) => CLS[String(c)] ?? String(c ?? "–");

const CSS = `
#admin{position:fixed;inset:0;z-index:300;background:#0d0a07;color:#d8ccb0;font:14px/1.35 var(--serif);display:flex;flex-direction:column;padding:var(--sat) var(--sar) var(--sab) var(--sal);touch-action:pan-y;user-select:text;-webkit-user-select:text}
#admin *{touch-action:pan-y;user-select:text;-webkit-user-select:text}
#admin .ah{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid #3a2e1e;background:#14100c;flex:none}
#admin .ah h1{margin:0;font:normal 16px var(--serif);color:var(--gold2);flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#admin .ah h1 small{color:#9a8c70;font-size:12px;margin-left:6px}
#admin button,#admin select{font:14px var(--serif);color:var(--gold2);background:#1f1810;border:1px solid #5a4a32;border-radius:5px;padding:6px 10px;min-height:34px}
#admin button.on{background:#3a2c18;border-color:var(--gold)}
#admin .tabs{display:flex;gap:6px;padding:6px 10px;flex:none;overflow-x:auto;border-bottom:1px solid #2a2014}
#admin .body{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:8px 10px 16px}
#admin .kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px;margin-bottom:10px}
#admin .kpi{background:#14100c;border:1px solid #3a2e1e;border-radius:6px;padding:6px 8px}
#admin .kpi b{display:block;font:normal 20px var(--serif);color:var(--gold2)}
#admin .kpi span{font-size:12px;color:#9a8c70}
#admin h2{font:normal 15px var(--serif);color:var(--gold);margin:12px 0 4px}
#admin h2 small{color:#8a7c60;font-size:12px;margin-left:6px}
#admin table{border-collapse:collapse;width:100%;font-size:13px}
#admin th,#admin td{padding:4px 6px;text-align:right;border-bottom:1px solid #261d12;white-space:nowrap}
#admin th:first-child,#admin td:first-child{text-align:left}
#admin th{color:#9a8c70;font-weight:normal;position:sticky;top:0;background:#0d0a07}
#admin tr.tap{cursor:pointer}
#admin tr.tap:active{background:#2a2014}
#admin .scroll{overflow-x:auto}
#admin .bar{display:inline-block;height:8px;background:#b0502c;border-radius:2px;vertical-align:middle;min-width:1px}
#admin .bar.g{background:#8a7a3a}
#admin .muted{color:#8a7c60;font-size:inherit}
#admin .lock{max-width:560px;margin:24px auto;text-align:center;padding:16px;border:1px solid #3a2e1e;border-radius:8px;background:#14100c}
#admin .lock b{font:normal 22px var(--serif);color:var(--gold2);display:block;margin-bottom:6px}
#admin .days{display:flex;align-items:flex-end;gap:3px;height:70px;margin:4px 0 2px}
#admin .days i{flex:1;background:#8a7a3a;min-height:1px;border-radius:2px 2px 0 0;position:relative}
#admin .days i.d{background:#b0502c}
#admin .dl{display:flex;gap:3px;font-size:10px;color:#8a7c60}
#admin .dl span{flex:1;text-align:center}
#admin .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:640px){#admin .row2{grid-template-columns:1fr}}
#admin .modal{position:absolute;inset:0;background:#0d0a07;display:flex;flex-direction:column;z-index:2}
#admin .kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px 12px}
#admin .kv div{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #261d12;padding:1px 0}
#admin .item{padding:3px 0;border-bottom:1px solid #261d12}
#admin .item b{font-weight:normal;color:#8ab4ff}
#admin .item b.n{color:#e8d9a0}
#admin .item i{display:block;font-style:normal;font-size:12px;color:#9ab;margin-left:8px}
#admin .err{color:#e08060}
`;

type Tab = "overview" | "players" | "balance";

export function openAdmin(deps: AdminDeps) {
  if (document.getElementById("admin")) return;
  if (!document.getElementById("admin-css")) {
    const st = document.createElement("style");
    st.id = "admin-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement("div");
  root.id = "admin";
  document.body.appendChild(root);
  const api = deps.api;
  let tab: Tab = "overview";
  let ver = "";
  let versions: string[] = [];
  let busy = false;
  let err = "";
  let ov: any = null;
  let pl: any = null;
  let bal: any = null;
  let plFilter = "";
  let sort = "level";
  let isAdmin = false;
  let locked: "none" | "join" | "notadmin" | "offline" | "error" = "none";
  /** what the server (or this device) actually said, shown on the Locked page so a refusal can be debugged */
  let why = "";
  let checkedAt = "";
  const argsVer = () => (ver ? { p_ver: ver } : {});

  const close = () => {
    root.remove();
    deps.onClose();
  };

  function head(sub = "") {
    return `<div class="ah"><h1>📊 Ember Crypt stats<small>${esc(sub)}</small></h1>${
      isAdmin ? `<select id="ad-ver" aria-label="Game version"><option value="">All versions</option>${versions.map((v) => `<option ${v === ver ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><button id="ad-ref" aria-label="Refresh">⟳</button>` : ""
    }<button id="ad-x" aria-label="Close">✕</button></div>`;
  }

  function drawLocked() {
    const nick = api?.who().nickname ?? "";
    const msg =
      locked === "join"
        ? "Not joined on this device. If you joined in another browser or the Home Screen app, open the dashboard there (each keeps its own data). Otherwise join with your invite code in Settings → Play stats."
        : locked === "offline"
          ? "Couldn't reach the stats server. Check your connection and try again."
          : locked === "error"
            ? "The stats server gave an unexpected answer."
            : "This page is for the developer. The server says this account isn't an admin, so it won't show any stats. If you were just made an admin, tap Try again.";
    root.innerHTML = `${head("locked")}<div class="body"><div class="lock"><b>🔒 Locked</b><p>${esc(msg)}</p><p class="muted">${esc([nick ? `Account: ${nick}` : "No account on this device", checkedAt ? `checked ${checkedAt}` : "", why ? `server: ${why}` : ""].filter(Boolean).join(" · "))}</p><button id="ad-retry">Try again</button></div></div>`;
    wire();
  }

  const stamp = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" });

  async function load(force = false) {
    if (!api) {
      locked = "join";
      return drawLocked();
    }
    if (busy) return;
    busy = true;
    err = "";
    if (!isAdmin || force) {
      root.innerHTML = `${head("loading…")}<div class="body muted">Loading…</div>`;
      wire();
      const w = api.who();
      if (!w.joined) {
        busy = false;
        locked = "join";
        why = "no account";
        checkedAt = stamp();
        return drawLocked();
      }
      const who = await api.refresh();
      checkedAt = stamp();
      why = who.detail;
      isAdmin = who.state === "admin";
      if (!isAdmin) {
        busy = false;
        locked = who.state === "offline" ? "offline" : who.state === "unjoined" ? "join" : who.state === "error" ? "error" : "notadmin";
        return drawLocked();
      }
    }
    locked = "none";
    root.innerHTML = `${head("loading…")}<div class="body muted">Loading…</div>`;
    wire();
    const [a, b, c] = await Promise.all([api.call("admin_overview", argsVer()), api.call("admin_players", argsVer()), api.call("admin_balance", argsVer())]);
    busy = false;
    if (!a.ok || !b.ok || !c.ok) {
      const e = (!a.ok && a.error) || (!b.ok && (b as any).error) || (!c.ok && (c as any).error);
      if (e === "forbidden") {
        isAdmin = false;
        locked = "notadmin";
        why = "forbidden";
        checkedAt = stamp();
        return drawLocked();
      }
      err = e === "offline" ? "Couldn't reach the stats server." : `The server said: ${e}`;
    } else {
      ov = a.data;
      pl = b.data;
      bal = c.data;
      versions = (ov.versions as string[]) ?? [];
    }
    draw();
  }

  function draw() {
    if (locked !== "none") return drawLocked();
    const nick = api?.who().nickname ?? "";
    let body = "";
    if (err) body = `<p class="err">${esc(err)}</p>`;
    else if (tab === "overview") body = overview();
    else if (tab === "players") body = players();
    else body = balance();
    const tabs = (["overview", "players", "balance"] as Tab[]).map((t) => `<button data-tab="${t}" class="${t === tab ? "on" : ""}">${t === "overview" ? "Overview" : t === "players" ? "Players" : "Balance"}</button>`).join("");
    const keep = root.querySelector<HTMLElement>(".body")?.scrollTop ?? 0;
    root.innerHTML = `${head(nick)}<div class="tabs">${tabs}</div><div class="body">${body}</div>`;
    const b = root.querySelector<HTMLElement>(".body");
    if (b) b.scrollTop = keep;
    wire();
  }

  // ------------------------------------------------------------------ overview
  function overview() {
    const o = ov;
    const k = (v: string, l: string) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`;
    const days: any[] = o.days ?? [];
    const maxP = Math.max(1, ...days.map((d) => num(d.play_s)));
    const maxD = Math.max(1, ...days.map((d) => num(d.deaths)));
    const lbl = days.map((d) => `<span>${esc(String(d.day).slice(8))}</span>`).join("");
    return `<div class="kpis">
        ${k(fmt(o.players), "players")}${k(fmt(o.active_7d), "active, 7 days")}${k(fmt(o.heroes), "characters")}${k(fmt(o.sessions), "sessions")}
        ${k(dur(o.play_s), "play time")}${k(dur(o.play_today_s), "played today")}${k(fmt(o.deaths), "deaths")}${k(fmt(o.kills), "kills")}
      </div>
      <div class="row2"><div><h2>Play time per day<small>last 14 days</small></h2>
        <div class="days">${days.map((d) => `<i title="${esc(d.day)}: ${esc(dur(d.play_s))}" style="height:${Math.max(1, (num(d.play_s) / maxP) * 100)}%"></i>`).join("")}</div><div class="dl">${lbl}</div></div>
      <div><h2>Deaths per day<small>last 14 days</small></h2>
        <div class="days">${days.map((d) => `<i class="d" title="${esc(d.day)}: ${num(d.deaths)}" style="height:${Math.max(1, (num(d.deaths) / maxD) * 100)}%"></i>`).join("")}</div><div class="dl">${lbl}</div></div></div>
      ${num(o.players) === 0 ? `<p class="muted">No players yet. Friends join with the invite code in Settings → Play stats.</p>` : ""}`;
  }

  // ------------------------------------------------------------------ players and characters
  function players() {
    const P: any[] = pl.players ?? [];
    let H: any[] = (pl.heroes ?? []).slice();
    if (plFilter) H = H.filter((h) => h.player === plFilter);
    const key: Record<string, (h: any) => number> = {
      level: (h) => num(h.level), play: (h) => num(h.play_total_s), today: (h) => num(h.play_today_s), floor: (h) => num(h.max_floor),
      deaths: (h) => num(h.deaths), updated: (h) => Date.parse(h.updated) || 0,
    };
    H.sort((a, b) => key[sort](b) - key[sort](a));
    const prow = P.map((p) => `<tr class="tap" data-p="${esc(p.player)}"><td>${esc(p.nickname)}</td><td>${dur(p.play_today_s)}</td><td>${dur(p.play_total_s)}</td><td>${fmt(p.sessions)}</td><td>${fmt(p.heroes)}</td><td>${ago(p.last_seen)}</td></tr>`).join("");
    const hrow = H.map(
      (h) => `<tr class="tap" data-h="${esc(h.hid)}" data-p="${esc(h.player)}"><td>${esc(h.nickname)} · ${esc(h.name || "?")}</td><td>${clsName(h.cls)}</td><td>${fmt(h.level)}</td><td>${dur(h.play_today_s)}</td><td>${dur(h.play_total_s)}</td><td>${fmt(h.max_floor)}</td><td>${fmt(h.tower_best)}</td><td>${fmt(h.bosses)}</td><td>${fmt(h.deaths)}</td><td>${fmt(h.crafts)}</td><td>${fmt(h.gold_spent)}</td></tr>`,
    ).join("");
    const so = (v: string, l: string) => `<option value="${v}" ${sort === v ? "selected" : ""}>${l}</option>`;
    return `<h2>Players<small>${P.length} · tap one to filter</small></h2>
      <div class="scroll"><table><thead><tr><th>Nickname</th><th>Today</th><th>Total</th><th>Sessions</th><th>Chars</th><th>Seen</th></tr></thead><tbody>${prow || `<tr><td colspan="6" class="muted">No players yet</td></tr>`}</tbody></table></div>
      <h2>Characters<small>${H.length}${plFilter ? " · filtered" : ""} · tap one to inspect</small>
        <select id="ad-sort" aria-label="Sort">${so("level", "Level")}${so("play", "Play time")}${so("today", "Played today")}${so("floor", "Max floor")}${so("deaths", "Deaths")}${so("updated", "Last seen")}</select>
        ${plFilter ? `<button id="ad-all">Show all</button>` : ""}</h2>
      <div class="scroll"><table><thead><tr><th>Player · hero</th><th>Class</th><th>Lv</th><th>Today</th><th>Total</th><th>Floor</th><th>Tower</th><th>Bosses</th><th>Deaths</th><th>Crafts</th><th>Gold spent</th></tr></thead><tbody>${hrow || `<tr><td colspan="11" class="muted">No characters yet</td></tr>`}</tbody></table></div>`;
  }

  async function inspect(player: string, hid: string) {
    if (!api) return;
    const m = document.createElement("div");
    m.className = "modal";
    m.innerHTML = `<div class="ah"><h1>Character</h1><button id="ad-mx" aria-label="Close">✕</button></div><div class="body muted">Loading…</div>`;
    root.appendChild(m);
    m.querySelector("#ad-mx")!.addEventListener("click", () => m.remove());
    const r = await api.call("admin_hero", { p_player: player, p_hid: hid });
    const body = m.querySelector<HTMLElement>(".body")!;
    body.classList.remove("muted");
    if (!r.ok) {
      body.innerHTML = `<p class="err">${esc(r.error === "not_found" ? "That character has no snapshot yet." : r.error)}</p>`;
      return;
    }
    body.innerHTML = hero(r.data);
    m.querySelector("h1")!.textContent = `${r.data.nickname} · ${r.data.hero.name || "?"}`;
  }

  const slotName: Record<string, string> = { head: "Head", chest: "Chest", gloves: "Gloves", boots: "Boots", belt: "Belt", ring1: "Ring 1", ring2: "Ring 2", amulet: "Amulet", main: "Main hand", off: "Off hand" };
  const itemHtml = (slot: string, it: any) => {
    if (!it) return "";
    const base = BASE_BY_ID[it.b]?.name ?? it.b;
    const mods: Mod[] = Array.isArray(it.m) ? it.m.map((x: any[]) => ({ s: x[0], v: x[1], ...(x[2] ? { sk: x[2] } : {}) })) : [];
    return `<div class="item"><span class="muted">${esc(slotName[slot] ?? slot)}:</span> <b class="${it.n ? "n" : ""}">${esc(it.n ? `${it.n} (${base})` : base)}</b> <span class="muted">${esc(it.q ?? "normal")}${it.l ? ` · ilvl ${it.l}` : ""}</span>${mods.map((m) => `<i>${esc(modText(m))}</i>`).join("")}</div>`;
  };
  function hero(d: any) {
    const s = d.snapshot ?? {};
    const h = d.hero ?? {};
    const st = s.stats ?? {};
    const g = (l: string, v: unknown) => `<div><span class="muted">${l}</span><span>${esc(v ?? "–")}</span></div>`;
    const res = s.res ?? {};
    const skills = Object.entries((s.skills ?? {}) as Record<string, number>).filter(([, v]) => num(v) > 0).sort((a, b) => num(b[1]) - num(a[1]));
    const eq = Object.entries((s.equip ?? {}) as Record<string, any>);
    const alt = Object.entries((s.alt ?? {}) as Record<string, any>);
    const life = s.life ?? {};
    return `<div class="kv">${g("Class", clsName(h.cls))}${g("Level", h.level)}${g("Max floor", h.max_floor)}${g("Tower best", h.tower_best)}${g("Game version", h.ver)}${g("Snapshot", ago(h.snapshot_at))}</div>
      <h2>Stats</h2><div class="kv">${g("Strength", st.str)}${g("Dexterity", st.dex)}${g("Vitality", st.vit)}${g("Energy", st.ene)}${g("Life", s.hp)}${g("Mana", s.mana)}${g("Defense", s.def)}${g("Attack rating", s.ar)}${g("Damage", Array.isArray(s.dmg) ? `${fmt(s.dmg[0])}–${fmt(s.dmg[1])}` : "–")}${g("DPS", fmt(s.dps))}${g("Fire / Cold", `${num(res.fire)} / ${num(res.cold)}`)}${g("Light / Poison", `${num(res.light)} / ${num(res.poison)}`)}${g("Magic find", s.mf)}${g("Gold find", s.gf)}${g("Unspent points", `${num(s.stat_points)} stat · ${num(s.skill_points)} skill`)}${g("Gold", `${fmt(s.gold)} (+${fmt(s.stash_gold)} stash)`)}</div>
      <h2>Lifetime</h2><div class="kv">${g("Kills", fmt(s.kills))}${g("Deaths", fmt(life.deaths))}${g("Boss kills", fmt(life.bossKills))}${g("Crafts", fmt(life.crafts))}${g("Gold spent", fmt(life.goldSpent))}</div>
      <div class="row2"><div><h2>Skills<small>${skills.length}</small></h2>${skills.map(([id, lv]) => `<div class="item">${esc(SKILL_BY_ID[id]?.name ?? id)} <span class="muted">level ${num(lv)}</span></div>`).join("") || `<span class="muted">none</span>`}</div>
      <div><h2>Equipment</h2>${eq.map(([k, v]) => itemHtml(k, v)).join("") || `<span class="muted">nothing</span>`}${alt.length ? `<h2>Other weapon set</h2>${alt.map(([k, v]) => itemHtml(k, v)).join("")}` : ""}</div></div>
      <div class="row2"><div><h2>Recent deaths</h2>${((d.recent_deaths ?? []) as any[]).map((x) => `<div class="item">Floor ${num(x.floor)} · Lv ${num(x.lvl)} · ${esc(x.cause ?? "?")}${x.elem ? ` <span class="muted">(${esc(x.elem)})</span>` : ""} <span class="muted">${ago(x.ts)}</span></div>`).join("") || `<span class="muted">none</span>`}</div>
      <div><h2>Play time<small>by day</small></h2>${((d.play_by_day ?? []) as any[]).slice(-10).reverse().map((x) => `<div class="item">${esc(x.day)} <span class="muted">${dur(x.s)}</span></div>`).join("") || `<span class="muted">none</span>`}</div></div>`;
  }

  // ------------------------------------------------------------------ balance
  const bars = (v: number, max: number, cls = "") => `<span class="bar ${cls}" style="width:${Math.max(1, Math.round((v / Math.max(max, 1e-9)) * 80))}px"></span>`;
  function balance() {
    const b = bal;
    const floors = new Map<number, { entries: number; deaths: number; cls: Record<string, { e: number; d: number }> }>();
    for (const r of (b.deaths_by_floor ?? []) as any[]) {
      const f = floors.get(num(r.floor)) ?? { entries: 0, deaths: 0, cls: {} };
      f.entries += num(r.entries);
      f.deaths += num(r.deaths);
      f.cls[r.cls ?? "?"] = { e: num(r.entries), d: num(r.deaths) };
      floors.set(num(r.floor), f);
    }
    const fl = [...floors.entries()].sort((a, b) => a[0] - b[0]);
    const maxRate = Math.max(0.01, ...fl.map(([, f]) => f.deaths / Math.max(1, f.entries)));
    const classes = ["barbarian", "amazon", "sorceress"];
    const deathRows = fl.map(([f, x]) => `<tr><td>${f}</td><td>${fmt(x.entries)}</td><td>${fmt(x.deaths)}</td><td>${bars(x.deaths / Math.max(1, x.entries), maxRate)} ${pct(x.deaths, x.entries)}</td>${classes.map((c) => `<td>${x.cls[c] ? pct(x.cls[c].d, x.cls[c].e) : "–"}</td>`).join("")}</tr>`).join("");
    const clear: any[] = b.clear_times ?? [];
    const maxClear = Math.max(1, ...clear.map((r) => num(r.p90_s)));
    const clearRows = clear.map((r) => `<tr><td>${num(r.floor)}</td><td>${fmt(r.n)}</td><td>${dur(r.median_s)}</td><td>${bars(num(r.median_s), maxClear, "g")} ${dur(r.p90_s)}</td></tr>`).join("");
    const ksf: any[] = b.kill_speed_floor ?? [];
    const maxK = Math.max(1, ...ksf.map((r) => num(r.kpm)));
    const ksfRows = ksf.map((r) => `<tr><td>${num(r.floor)}</td><td>${fmt(r.kills)}</td><td>${bars(num(r.kpm), maxK, "g")} ${num(r.kpm)}</td></tr>`).join("");
    const ksl: any[] = b.kill_speed_level ?? [];
    const maxL = Math.max(1, ...ksl.map((r) => num(r.kpm)));
    const kslRows = ksl.map((r) => `<tr><td>${num(r.band)}–${num(r.band) + 4}</td><td>${fmt(r.kills)}</td><td>${bars(num(r.kpm), maxL, "g")} ${num(r.kpm)}</td></tr>`).join("");
    const ev: any[] = b.early_by_ver ?? [];
    const evRows = ev.map((r) => `<tr><td>v${esc(r.ver)}</td><td>${fmt(r.entries)}</td><td>${fmt(r.deaths)}</td><td>${bars(num(r.deaths) / Math.max(1, num(r.entries)), 0.5)} ${pct(r.deaths, r.entries)}</td></tr>`).join("");
    const ed: any[] = (b.early_by_day ?? []).slice(-14);
    const edRows = ed.map((r) => `<tr><td>${esc(r.day)}</td><td>${fmt(r.entries)}</td><td>${fmt(r.deaths)}</td><td>${bars(num(r.deaths) / Math.max(1, num(r.entries)), 0.5)} ${pct(r.deaths, r.entries)}</td></tr>`).join("");
    const bo = ((b.bosses ?? []) as any[]).map((r) => `<tr><td>${esc(r.boss)}</td><td>${fmt(r.kills)}</td><td>${r.median_ttk_s == null ? "–" : dur(r.median_ttk_s)}</td></tr>`).join("");
    const empty = (cols: number) => `<tr><td colspan="${cols}" class="muted">No data yet</td></tr>`;
    const tbl = (h: string, rows: string, cols: number) => `<div class="scroll"><table><thead><tr>${h}</tr></thead><tbody>${rows || empty(cols)}</tbody></table></div>`;
    return `<h2>Deaths by floor and class<small>deaths ÷ times a floor was entered</small></h2>${tbl("<th>Floor</th><th>Entered</th><th>Deaths</th><th>Death rate</th><th>Barb</th><th>Ama</th><th>Sorc</th>", deathRows, 7)}
      <h2>Time to clear a floor<small>median, then 90th percentile</small></h2>${tbl("<th>Floor</th><th>Clears</th><th>Median</th><th>Slowest 10%</th>", clearRows, 4)}
      <div class="row2"><div><h2>Kill speed by floor<small>kills per active minute</small></h2>${tbl("<th>Floor</th><th>Kills</th><th>Per min</th>", ksfRows, 3)}</div>
      <div><h2>Kill speed by level<small>hero level band</small></h2>${tbl("<th>Level</th><th>Kills</th><th>Per min</th>", kslRows, 3)}</div></div>
      <div class="row2"><div><h2>Early game (floors 1–10) by version<small>death rate</small></h2>${tbl("<th>Version</th><th>Entered</th><th>Deaths</th><th>Rate</th>", evRows, 4)}</div>
      <div><h2>Early game by day<small>last 14 days</small></h2>${tbl("<th>Day</th><th>Entered</th><th>Deaths</th><th>Rate</th>", edRows, 4)}</div></div>
      <h2>Bosses<small>kills and median time to kill</small></h2>${tbl("<th>Boss</th><th>Kills</th><th>Median</th>", bo, 3)}`;
  }

  // ------------------------------------------------------------------ events
  function wire() {
    root.querySelector("#ad-x")?.addEventListener("click", close);
    root.querySelector("#ad-ref")?.addEventListener("click", () => void load(true));
    root.querySelector("#ad-retry")?.addEventListener("click", () => void load(true));
    root.querySelector<HTMLSelectElement>("#ad-ver")?.addEventListener("change", (e) => {
      ver = (e.target as HTMLSelectElement).value;
      void load();
    });
    root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) =>
      b.addEventListener("click", () => {
        tab = b.dataset.tab as Tab;
        draw();
      }),
    );
    root.querySelector<HTMLSelectElement>("#ad-sort")?.addEventListener("change", (e) => {
      sort = (e.target as HTMLSelectElement).value;
      draw();
    });
    root.querySelector("#ad-all")?.addEventListener("click", () => {
      plFilter = "";
      draw();
    });
    root.querySelectorAll<HTMLElement>("tr[data-p]").forEach((r) =>
      r.addEventListener("click", () => {
        if (r.dataset.h) void inspect(r.dataset.p!, r.dataset.h);
        else {
          plFilter = r.dataset.p!;
          draw();
        }
      }),
    );
  }
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  void load(true); // always ask the server on open: an admin flag set a moment ago counts
}

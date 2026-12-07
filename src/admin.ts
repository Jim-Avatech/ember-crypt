/**
 * The stats dashboard (v1.10, redesigned v1.11). Loaded on demand (its own chunk), phone-first, no third-party code.
 *
 * Since v1.11 every player with a nickname can read it (the server only needs a valid player key; writes stay per player).
 * Layout: a full-screen sheet with a big navigation rail (landscape: left; portrait: bottom bar) that holds the tabs and a
 * large Close button, so nothing important sits in a corner. The nav is never re-rendered, so a tap can't be lost to a
 * redraw; tabs switch at once and load their data in the background. Safe areas (notch, home indicator) come from the
 * --sat/--sab/--sal/--sar variables in styles.css; heights use dvh so the iPhone toolbar can come and go.
 */
import { BASE_BY_ID } from "./data/items";
import type { Mod } from "./data/items";
import { modText } from "./data/affixes";
import { SKILL_BY_ID } from "./data/skills";

export interface AdminApi {
  /** what this device knows (the server has the final say) */
  who(): { joined: boolean; nickname: string; admin?: boolean };
  /** ask the server whether this account's key is still known. state: ok | offline | unjoined (no account, or the server no longer knows the key) | error */
  refresh(): Promise<{ state: "ok" | "offline" | "unjoined" | "error"; detail: string; admin?: boolean }>;
  call(fn: "admin_overview" | "admin_players" | "admin_hero" | "admin_balance" | "admin_feedback" | "admin_feedback_set", args?: Record<string, unknown>): Promise<{ ok: true; data: any } | { ok: false; error: string }>;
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
const CLS: Record<string, string> = { barbarian: "Barbarian", amazon: "Amazon", sorceress: "Sorceress", wizard: "Wizard", berserker: "Berserker", wildlance: "Wildlance" };
const clsName = (c: unknown) => CLS[String(c)] ?? String(c ?? "–");

const CSS = `
#admin{position:fixed;left:0;top:0;right:0;bottom:0;height:100vh;height:100dvh;z-index:300;background:#0d0a07;color:#d8ccb0;font:15px/1.4 var(--serif);display:flex;flex-direction:column;overflow:hidden;touch-action:pan-x pan-y;-webkit-text-size-adjust:100%}
#admin *{box-sizing:border-box}
#admin button,#admin select{font:16px var(--serif);color:var(--gold2);background:#1f1810;border:1px solid #5a4a32;border-radius:8px;padding:0 14px;min-height:48px;touch-action:manipulation;-webkit-user-select:none;user-select:none;cursor:pointer}
#admin button:active{background:#3a2c18}
#admin .main{flex:1 1 auto;min-height:0;min-width:0;display:flex;flex-direction:column;padding-left:var(--sal);padding-right:var(--sar)}
#admin .top{flex:none;display:flex;align-items:center;gap:8px;padding:calc(var(--sat) + 6px) 10px 6px;border-bottom:1px solid #3a2e1e;background:#14100c}
#admin .top h1{margin:0;font:normal 18px var(--serif);color:var(--gold2);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#admin .top h1 small{color:#9a8c70;font-size:13px;margin-left:8px}
#admin select{-webkit-appearance:none;appearance:none;padding-right:30px;background:#1f1810 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23e0c070' stroke-width='2'/%3E%3C/svg%3E") no-repeat right 10px center;color:var(--gold2)}
#admin .top select{max-width:46%}
#admin .body{flex:1 1 auto;min-height:0;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-x pan-y;padding:8px 12px calc(var(--sab) + 24px);-webkit-user-select:text;user-select:text}
#admin .nav{flex:none;display:flex;flex-direction:row;background:#14100c;border-top:1px solid #3a2e1e;padding:4px calc(var(--sar) + 6px) calc(var(--sab) + 4px) calc(var(--sal) + 6px);gap:6px;z-index:2}
#admin .nav button{flex:1 1 0;min-width:0;min-height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px 2px;font-size:13px;border-color:#3a2e1e;background:#1a140d}
#admin .nav button i{font-style:normal;font-size:20px;line-height:1}
#admin .nav button.on{background:#3a2c18;border-color:var(--gold);color:#fff3c8}
#admin .nav button.x{flex:1.1 1 0;border-color:#7a3a2a;color:#f0b8a0}
@media (orientation:landscape) and (max-height:560px){
  #admin{flex-direction:row}
  #admin .nav{order:-1;flex-direction:column;width:calc(128px + var(--sal));border-top:0;border-right:1px solid #3a2e1e;padding:calc(var(--sat) + 4px) 6px calc(var(--sab) + 4px) calc(var(--sal) + 6px);justify-content:flex-start;overflow:hidden}
  #admin .nav button{flex:0 0 auto;min-height:52px;flex-direction:row;justify-content:flex-start;gap:8px;padding:0 8px;font-size:14px}
  #admin .nav button.x{order:-1;flex:0 0 auto;margin-bottom:6px}
  #admin .main{padding-left:0}
  #admin .top{padding-top:calc(var(--sat) + 4px);padding-bottom:4px}
}
#admin .kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-bottom:10px}
#admin .kpi{background:#14100c;border:1px solid #3a2e1e;border-radius:8px;padding:8px 10px}
#admin .kpi b{display:block;font:normal 22px var(--serif);color:var(--gold2)}
#admin .kpi span{font-size:13px;color:#9a8c70}
#admin h2{font:normal 16px var(--serif);color:var(--gold);margin:14px 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#admin h2 small{color:#8a7c60;font-size:12px}
#admin h2 select,#admin h2 button{min-height:40px;font-size:14px}
#admin table{border-collapse:collapse;width:100%;font-size:14px}
#admin th,#admin td{padding:9px 8px;text-align:right;border-bottom:1px solid #261d12;white-space:nowrap}
#admin th:first-child,#admin td:first-child{text-align:left}
#admin th{color:#9a8c70;font-weight:normal;background:#0d0a07}
#admin tr.tap{cursor:pointer}
#admin tr.tap:active{background:#2a2014}
#admin .scroll{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y}
#admin .bar{display:inline-block;height:9px;background:#b0502c;border-radius:2px;vertical-align:middle;min-width:1px}
#admin .bar.g{background:#8a7a3a}
#admin .muted{color:#8a7c60;font-size:inherit}
#admin .lock{max-width:560px;margin:24px auto;text-align:center;padding:18px;border:1px solid #3a2e1e;border-radius:10px;background:#14100c}
#admin .lock b{font:normal 22px var(--serif);color:var(--gold2);display:block;margin-bottom:6px}
#admin .days{display:flex;align-items:flex-end;gap:3px;height:80px;margin:4px 0 2px}
#admin .days i{flex:1;background:#8a7a3a;min-height:1px;border-radius:2px 2px 0 0}
#admin .days i.d{background:#b0502c}
#admin .dl{display:flex;gap:3px;font-size:10px;color:#8a7c60}
#admin .dl span{flex:1;text-align:center}
#admin .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media (max-width:640px){#admin .row2{grid-template-columns:1fr}}
#admin .sheet{position:absolute;left:0;top:0;right:0;bottom:0;background:#0d0a07;display:flex;flex-direction:column;z-index:5;padding-left:var(--sal);padding-right:var(--sar)}
#admin .sheet .top button{flex:none}
#admin .kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:2px 14px}
#admin .kv div{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid #261d12;padding:3px 0}
#admin .item{padding:4px 0;border-bottom:1px solid #261d12}
#admin .item b{font-weight:normal;color:#8ab4ff}
#admin .item b.n{color:#e8d9a0}
#admin .item i{display:block;font-style:normal;font-size:13px;color:#9ab;margin-left:8px}
#admin .err{color:#e08060}
#admin .chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}
#admin .chip{min-height:40px;padding:0 12px;font-size:14px}
#admin .chip.on{background:#5a3a14;border-color:var(--gold2);color:#fff0c0}
#admin .fbc{border:1px solid #3a2e1e;border-radius:10px;padding:8px 10px;margin:0 0 10px;background:#14100c}
#admin .fbh{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
#admin .fbh .muted{font-size:13px;flex:1;min-width:140px}
#admin .fbh select{min-height:40px;font-size:14px}
#admin .tag{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;background:#2a2016;color:#d8ccb0}
#admin .t-bug{background:#4a1c14;color:#ffb8a0}
#admin .t-balance{background:#3a3010;color:#ffe08a}
#admin .t-idea{background:#14323a;color:#a0e0f0}
#admin .fbm{margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px}
#admin details summary{cursor:pointer;color:#a89a7c;min-height:32px;display:flex;align-items:center}
#admin .fblog,#admin .fbua{font-size:12px;overflow-wrap:anywhere;margin:4px 0}
#admin .fbr{display:flex;gap:8px;margin-top:6px}
#admin .t-src{background:#1c2430;color:#a8c4e8}
#admin .t-fixed{background:#16341c;color:#a8e8b0}
#admin .fbfix{width:110px;flex:none;min-height:44px;font:15px var(--serif);background:#0a0705;color:#e8d9a0;border:1px solid #5a4a32;border-radius:8px;padding:0 10px}
#admin .fbreply{flex:1;min-width:0;min-height:44px;font:15px var(--serif);background:#0a0705;color:#e8d9a0;border:1px solid #5a4a32;border-radius:8px;padding:0 10px}
#admin .err button{margin-top:8px}
`;

function renderOverview(o: any) {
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
      ${num(o.players) === 0 ? `<p class="muted">No players yet.</p>` : ""}`;
  }


function renderPlayers(pl: any, plFilter: string, sort: string) {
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


const slotName: Record<string, string> = { head: "Head", chest: "Chest", gloves: "Gloves", boots: "Boots", belt: "Belt", ring1: "Ring 1", ring2: "Ring 2", amulet: "Amulet", main: "Main hand", off: "Off hand" };
const itemHtml = (slot: string, it: any) => {
    if (!it) return "";
    const base = BASE_BY_ID[it.b]?.name ?? it.b;
    const mods: Mod[] = Array.isArray(it.m) ? it.m.map((x: any[]) => ({ s: x[0], v: x[1], ...(x[2] ? { sk: x[2] } : {}) })) : [];
    return `<div class="item"><span class="muted">${esc(slotName[slot] ?? slot)}:</span> <b class="${it.n ? "n" : ""}">${esc(it.n ? `${it.n} (${base})` : base)}</b> <span class="muted">${esc(it.q ?? "normal")}${it.l ? ` · ilvl ${it.l}` : ""}</span>${mods.map((m) => `<i>${esc(modText(m))}</i>`).join("")}</div>`;
  };
function renderHero(d: any) {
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


const bars = (v: number, max: number, cls = "") => `<span class="bar ${cls}" style="width:${Math.max(1, Math.round((v / Math.max(max, 1e-9)) * 80))}px"></span>`;
function renderBalance(b: any) {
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
    const classes = ["barbarian", "amazon", "sorceress", "wizard", "berserker", "wildlance"];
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
    return `<h2>Deaths by floor and class<small>deaths ÷ times a floor was entered</small></h2>${tbl("<th>Floor</th><th>Entered</th><th>Deaths</th><th>Death rate</th><th>Barb</th><th>Ama</th><th>Sorc</th><th>Wiz</th><th>Bzk</th>", deathRows, 9)}
      <h2>Time to clear a floor<small>median, then 90th percentile</small></h2>${tbl("<th>Floor</th><th>Clears</th><th>Median</th><th>Slowest 10%</th>", clearRows, 4)}
      <div class="row2"><div><h2>Kill speed by floor<small>kills per active minute</small></h2>${tbl("<th>Floor</th><th>Kills</th><th>Per min</th>", ksfRows, 3)}</div>
      <div><h2>Kill speed by level<small>hero level band</small></h2>${tbl("<th>Level</th><th>Kills</th><th>Per min</th>", kslRows, 3)}</div></div>
      <div class="row2"><div><h2>Early game (floors 1–10) by version<small>death rate</small></h2>${tbl("<th>Version</th><th>Entered</th><th>Deaths</th><th>Rate</th>", evRows, 4)}</div>
      <div><h2>Early game by day<small>last 14 days</small></h2>${tbl("<th>Day</th><th>Entered</th><th>Deaths</th><th>Rate</th>", edRows, 4)}</div></div>
      <h2>Bosses<small>kills and median time to kill</small></h2>${tbl("<th>Boss</th><th>Kills</th><th>Median</th>", bo, 3)}`;
  }


type Tab = "overview" | "players" | "balance" | "feedback";
type Slot = { state: "idle" | "loading" | "ready" | "error"; data?: any; err?: string };
const TABS: { id: Tab; icon: string; label: string; fn: "admin_overview" | "admin_players" | "admin_balance" | "admin_feedback" }[] = [
  { id: "overview", icon: "📈", label: "Overview", fn: "admin_overview" },
  { id: "players", icon: "🧙", label: "Players", fn: "admin_players" },
  { id: "balance", icon: "⚖️", label: "Balance", fn: "admin_balance" },
  // v1.17: player reports. Shown to admins only (the server refuses everyone else too).
  { id: "feedback", icon: "✉", label: "Feedback", fn: "admin_feedback" },
];

const FB_STATUS = ["new", "triaged", "planned", "fixed", "wontfix"];
/** v1.20: "open" = not resolved yet */
const FB_OPEN = ["new", "triaged", "planned"];
/** v1.17: the Feedback tab: reports newest first, each with what the game attached */
export function renderFeedback(d: any, filter: string) {
  const all: any[] = Array.isArray(d?.items) ? d.items : [];
  const counts: Record<string, number> = d?.counts ?? {};
  const isOpen = (r: any) => FB_OPEN.includes(r.status);
  const items = filter === "open" ? all.filter(isOpen) : filter ? all.filter((r) => r.status === filter) : all;
  const chip = (id: string, label: string, n: number) => `<button class="chip ${filter === id ? "on" : ""}" data-fbf="${id}">${esc(label)} ${n}</button>`;
  const openN = FB_OPEN.reduce((n, s) => n + num(counts[s]), 0);
  const chips = `<div class="chips">${chip("open", "Open", openN)}${chip("", "All", all.length)}${FB_STATUS.map((s) => chip(s, s, num(counts[s]))).join("")}</div>`;
  const card = (r: any) => {
    const c = r.context ?? {};
    const gear = Object.entries((c.gear ?? {}) as Record<string, string>).map(([k, v]) => `<div><span class="muted">${esc(slotName[k] ?? k)}</span><span>${esc(v)}</span></div>`).join("");
    const rec = ((c.recent ?? []) as any[]).map((e) => `${num(e.s)}s ago · ${esc(e.type)}${Object.entries(e).filter(([k]) => k !== "s" && k !== "type").map(([k, v]) => ` ${esc(k)}=${esc(v)}`).join("")}`).join("<br>");
    const dv = c.device ?? {};
    const dth = c.death ? `<div><span class="muted">Last death</span><span>${esc(Object.entries(c.death).map(([k, v]) => `${k}=${v}`).join(" "))}</span></div>` : "";
    const where = c.where === "town" ? "town" : c.where === "tower" ? `tower ${num(c.tower_floor)}` : `act ${num(c.act)} · level ${num(c.level)} · floor ${num(c.floor)}`;
    return `<div class="fbc" data-fid="${esc(r.id)}">
      <div class="fbh"><span class="tag t-${esc(r.category)}">${esc(r.category)}</span><b>${esc(r.nickname || "anonymous")}</b><span class="tag t-src">${esc(r.source || "in-game")}</span>${r.fixed_in ? `<span class="tag t-fixed">fixed in ${esc(r.fixed_in)}</span>` : ""}<span class="muted">${esc(clsName(r.cls))} L${num(r.lvl)} · v${esc(r.ver)} · ${esc(where)} · ${ago(r.created_at)}</span>
        <select class="fbs" data-fid="${esc(r.id)}" aria-label="Status">${FB_STATUS.map((s) => `<option ${s === r.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
      <p class="fbm">${esc(r.message)}</p>
      <details><summary>Attached context</summary>
        <div class="kv"><div><span class="muted">Life / mana</span><span>${esc(c.life)} · ${esc(c.mana)}</span></div><div><span class="muted">Skills</span><span>${esc(((c.skills ?? []) as string[]).join(", ") || "–")}</span></div>${dth}${gear}
        <div><span class="muted">Device</span><span>${esc(dv.w)}×${esc(dv.h)} @${esc(dv.dpr)}</span></div></div>
        <p class="muted fbua">${esc(dv.ua)}</p>
        <p class="fblog">${rec || '<span class="muted">no recent moments</span>'}</p>
      </details>
      <div class="fbr"><input class="fbfix" data-fid="${esc(r.id)}" maxlength="12" placeholder="fixed in v1.xx" aria-label="Fixed in version" value="${esc(r.fixed_in ?? "")}"/><input class="fbreply" data-fid="${esc(r.id)}" maxlength="1000" placeholder="Reply (kept for a later “thanks” message)" value="${esc(r.reply ?? "")}"/><button data-a="fb-save" data-fid="${esc(r.id)}">Save</button></div>
    </div>`;
  };
  return `${chips}${items.length ? items.map(card).join("") : `<p class="muted">${all.length ? "No reports with this status." : "No reports yet."}</p>`}`;
}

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
  let plFilter = "";
  let sort = "level";
  /** bumped whenever the filter changes or a refresh is asked, so a slow answer for the old filter is ignored */
  let gen = 0;
  const slots: Record<Tab, Slot> = { overview: { state: "idle" }, players: { state: "idle" }, balance: { state: "idle" }, feedback: { state: "idle" } };
  const scrollAt: Record<Tab, number> = { overview: 0, players: 0, balance: 0, feedback: 0 };
  /** v1.17: the Feedback tab exists for admins only */
  let canReadFeedback = false;
  let fbFilter = "open";
  const tabs = () => TABS.filter((t) => t.id !== "feedback" || canReadFeedback);
  let sheet: HTMLElement | null = null;
  let sheetGen = 0;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    root.remove();
    deps.onClose();
  };
  const args = (t?: Tab) => (ver && t !== "feedback" ? { p_ver: ver } : {});

  // ------------------------------------------------------------------ the shell (drawn once; only .body changes)
  function drawLocked(kind: "join" | "offline" | "error" | "unavailable", detail = "") {
    const msg =
      kind === "unavailable"
        ? "The stats server isn't in this build, so the dashboard can't load player data. The button is still here so you can get in; a release built with the game's stats settings will show the numbers."
        : kind === "join"
          ? "Choose a nickname first (Settings → Play stats → Choose a nickname). The dashboard is open to every player with a nickname. Each browser and the Home Screen app keep their own data, so a nickname chosen in one doesn't carry to the other."
          : kind === "offline"
            ? "Couldn't reach the stats server. Check your connection and try again."
            : "The stats server gave an unexpected answer.";
    const title = kind === "unavailable" ? "Can't load" : kind === "join" ? "Choose a nickname" : "Can't load";
    root.innerHTML = `<div class="main"><div class="top"><h1>📊 Ember Crypt stats</h1></div><div class="body"><div class="lock"><b>${title}</b><p>${esc(msg)}</p>${detail ? `<p class="muted">${esc(detail)}</p>` : ""}${kind === "join" || kind === "unavailable" ? "" : `<p><button data-a="retry-open">Try again</button></p>`}</div></div></div>
      <div class="nav"><button class="x" data-a="close"><i>✕</i><span>Close</span></button></div>`;
  }

  function drawShell() {
    const nick = api?.who().nickname ?? "";
    root.innerHTML = `<div class="main">
        <div class="top"><h1>📊 Ember Crypt stats<small>${esc(nick)}</small></h1>
          <select id="ad-ver" aria-label="Game version"></select><button data-a="refresh" aria-label="Refresh">⟳</button></div>
        <div class="body" id="ad-body"></div>
      </div>
      <div class="nav" role="tablist">${tabs().map((t) => `<button role="tab" data-tab="${t.id}" class="${t.id === tab ? "on" : ""}"><i>${t.icon}</i><span>${t.label}</span></button>`).join("")}<button class="x" data-a="close"><i>✕</i><span>Close</span></button></div>`;
    fillVersions();
  }
  function fillVersions() {
    const sel = root.querySelector<HTMLSelectElement>("#ad-ver");
    if (!sel) return;
    sel.innerHTML = `<option value="">All versions</option>${versions.map((v) => `<option ${v === ver ? "selected" : ""}>${esc(v)}</option>`).join("")}`;
  }
  const bodyEl = () => root.querySelector<HTMLElement>("#ad-body");

  function html(t: Tab): string {
    const sl = slots[t];
    if (sl.state === "ready") return t === "overview" ? renderOverview(sl.data) : t === "players" ? renderPlayers(sl.data, plFilter, sort) : t === "feedback" ? renderFeedback(sl.data, fbFilter) : renderBalance(sl.data);
    if (sl.state === "error") return `<div class="err"><p>${esc(sl.err)}</p><button data-a="retry">Try again</button></div>`;
    return `<p class="muted">Loading…</p>`;
  }
  /** paint a tab's current state into .body (the nav is untouched) */
  function paint(t: Tab, keepScroll: boolean) {
    const b = bodyEl();
    if (!b || t !== tab) return;
    b.innerHTML = html(t);
    b.scrollTop = keepScroll ? scrollAt[t] : 0;
  }

  // ------------------------------------------------------------------ loading (never blocks a tab switch)
  async function load(t: Tab, force = false) {
    const sl = slots[t];
    if (sl.state === "loading" || (sl.state === "ready" && !force)) return;
    const mine = gen;
    sl.state = "loading";
    const r = await api!.call(TABS.find((x) => x.id === t)!.fn, args(t));
    if (mine !== gen || closed) return;
    if (!r.ok) {
      if (r.error === "bad_key" || (r.error === "forbidden" && t !== "feedback")) {
        drawLocked("join", "the server doesn't recognise this account");
        return;
      }
      sl.state = "error";
      sl.err = r.error === "offline" ? "Couldn't reach the stats server." : r.error === "forbidden" ? "Only admins can read reports." : `The server said: ${r.error}`;
    } else {
      sl.state = "ready";
      sl.data = r.data;
      if (Array.isArray(r.data.versions) && r.data.versions.length) {
        const same = r.data.versions.join() === versions.join();
        versions = r.data.versions;
        if (!same) fillVersions();
      }
    }
    if (t === tab) paint(t, false);
  }
  async function prefetch() {
    for (const t of tabs()) {
      if (closed) return;
      await load(t.id);
    }
  }
  function reload() {
    gen++;
    for (const t of TABS) slots[t.id] = { state: "idle" };
    paint(tab, false);
    void load(tab).then(() => prefetch());
  }

  function show(t: Tab) {
    scrollAt[tab] = bodyEl()?.scrollTop ?? 0;
    tab = t;
    root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
    paint(t, true); // instant: what we have, or "Loading…"
    if (slots[t].state === "idle" || slots[t].state === "error") void load(t, true);
  }

  // ------------------------------------------------------------------ inspect (a full sheet with its own big Back)
  async function inspect(player: string, hid: string) {
    if (!api || sheet) return;
    const m = document.createElement("div");
    m.className = "sheet";
    m.innerHTML = `<div class="top"><button data-a="back" aria-label="Back">‹ Back</button><h1>Character</h1></div><div class="body"><p class="muted">Loading…</p></div>`;
    root.appendChild(m);
    sheet = m;
    const mine = ++sheetGen;
    const r = await api.call("admin_hero", { p_player: player, p_hid: hid });
    if (mine !== sheetGen || !sheet) return;
    const body = m.querySelector<HTMLElement>(".body")!;
    if (!r.ok) {
      body.innerHTML = `<p class="err">${esc(r.error === "not_found" ? "That character has no snapshot yet." : r.error)}</p>`;
      return;
    }
    body.innerHTML = renderHero(r.data);
    m.querySelector("h1")!.textContent = `${r.data.nickname} · ${r.data.hero.name || "?"}`;
  }
  function back() {
    sheetGen++;
    sheet?.remove();
    sheet = null;
  }

  // ------------------------------------------------------------------ one delegated listener (nothing is re-wired on redraw)
  root.addEventListener("click", (e) => {
    const el = e.target as HTMLElement;
    const tabBtn = el.closest<HTMLElement>("[data-tab]");
    if (tabBtn) return show(tabBtn.dataset.tab as Tab);
    const fbf = el.closest<HTMLElement>("[data-fbf]");
    if (fbf) {
      fbFilter = fbf.dataset.fbf ?? "";
      return paint("feedback", true);
    }
    const act = el.closest<HTMLElement>("[data-a]")?.dataset.a;
    if (act === "fb-save") return void saveFeedback(el.closest<HTMLElement>("[data-fid]")!.dataset.fid!, root.querySelector<HTMLSelectElement>(`.fbs[data-fid="${el.closest<HTMLElement>("[data-fid]")!.dataset.fid}"]`)?.value, root.querySelector<HTMLInputElement>(`.fbreply[data-fid="${el.closest<HTMLElement>("[data-fid]")!.dataset.fid}"]`)?.value, el, root.querySelector<HTMLInputElement>(`.fbfix[data-fid="${el.closest<HTMLElement>("[data-fid]")!.dataset.fid}"]`)?.value);
    if (act === "close") return close();
    if (act === "back") return back();
    if (act === "refresh") return reload();
    if (act === "retry") return void load(tab, true);
    if (act === "retry-open") return void start();
    if (el.closest("#ad-all")) {
      plFilter = "";
      return paint("players", true);
    }
    const row = el.closest<HTMLElement>("tr[data-p]");
    if (row) {
      if (row.dataset.h) return void inspect(row.dataset.p!, row.dataset.h);
      plFilter = row.dataset.p!;
      return paint("players", false);
    }
  });
  root.addEventListener("change", (e) => {
    const t = e.target as HTMLElement;
    if (t.id === "ad-ver") {
      ver = (t as HTMLSelectElement).value;
      reload();
    } else if (t.classList.contains("fbs")) {
      void saveFeedback(t.dataset.fid!, (t as HTMLSelectElement).value, undefined, t);
    } else if (t.id === "ad-sort") {
      sort = (t as HTMLSelectElement).value;
      paint("players", false);
    }
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") sheet ? back() : close();
  });

  /** v1.17: change a report's status and/or reply (the server checks admin again) */
  async function saveFeedback(id: string, status: string | undefined, reply: string | undefined, btn: HTMLElement, fixedIn?: string) {
    if (!api) return;
    const b = btn as HTMLButtonElement;
    b.disabled = true;
    const r = await api.call("admin_feedback_set", { p_id: id, p_status: status ?? null, p_reply: reply ?? null, p_fixed_in: fixedIn === undefined ? null : fixedIn.trim() });
    b.disabled = false;
    if (closed) return;
    const it = (slots.feedback.data?.items as any[] | undefined)?.find((x) => x.id === id);
    if (r.ok && it) {
      if (status) it.status = status;
      if (reply !== undefined) it.reply = reply.trim() || null;
      if (fixedIn !== undefined) it.fixed_in = fixedIn.trim() || null;
    }
    if (btn.tagName === "BUTTON") {
      const old = btn.textContent;
      btn.textContent = r.ok ? "Saved ✓" : "Failed";
      setTimeout(() => (btn.textContent = old), 1400);
    }
  }

  async function start() {
    if (!api) return drawLocked("unavailable");
    if (!api.who().joined) return drawLocked("join");
    root.innerHTML = `<div class="main"><div class="top"><h1>📊 Ember Crypt stats</h1></div><div class="body"><p class="muted">Loading…</p></div></div>`;
    const who = await api.refresh();
    if (closed) return;
    if (who.state === "unjoined") return drawLocked("join", who.detail);
    if (who.state === "offline") return drawLocked("offline", "offline");
    if (who.state === "error") return drawLocked("error", who.detail);
    canReadFeedback = who.admin === true || api.who().admin === true;
    gen++;
    drawShell();
    paint(tab, false);
    void load(tab, true).then(() => prefetch());
  }
  void start();
}

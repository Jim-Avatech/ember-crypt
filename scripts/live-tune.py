#!/usr/bin/env python3
"""Run the live-enemy sim on top of the v1.68 baseline with extra knobs. usage: live-tune.py tag '{bal}' '{wl_x}' [keys]"""
import json, os, subprocess, sys
V168_BAL = {"wlFieldTrue": 1, "wlFxMax": 1, "wlSplinterSurge": 0, "wlSplinterN": 3, "wlThrowJav": 1.1, "wlWardShieldIas": 0.05, "wlWardShieldDef": 1.5, "steadyShove": 0, "steadyChill": 0.5}
V168_X = {"falloutPct": [15, 1]}
V168_BASES = {"javelin": {"speed": 0.45, "dmgMul": 1.25}}
ARCH4 = ["A1-thrower", "A2-reaver", "A3-warden", "A4-rh-tempest"]
def run(tag, bal=None, x=None, keys=None, bases=None):
    env = dict(os.environ, WL_TAG="-" + tag, WL_KEYS=",".join(keys or ARCH4),
               WL_BAL=json.dumps({**V168_BAL, **(bal or {})}), WL_X=json.dumps({**V168_X, **(x or {})}), WL_BASES=json.dumps({**V168_BASES, **(bases or {})}))
    env.pop("WL_PROP", None)
    r = subprocess.run(["npx", "vitest", "run", "tests/wl-live.sim.test.ts"], env=env, capture_output=True, text=True, cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    if "1 passed" not in r.stdout: print(r.stdout[-2000:], r.stderr[-2000:]); return None
    return json.load(open(f"balance-results/wl-live-current-{tag}.json"))
def show(tag, d):
    ks = [k for k in ARCH4 if k in d]
    out = [tag]
    worst = 0
    for L in ["30", "50", "70"]:
        m = sum(d[k][L]["eff"] for k in ks) / len(ks)
        devs = {k: 100 * (d[k][L]["eff"] - m) / m for k in ks}
        worst = max(worst, max(abs(v) for v in devs.values()))
        out.append(f" L{L} mean {m:.0f}: " + " ".join(f"{k.split('-')[1][:5]} {d[k][L]['eff']:.0f}({devs[k]:+.0f}%)" for k in ks) + "  " + " ".join(f"{k.split('-')[1][:3]}:{'/'.join(f'{d[k][L]['sc'][s]['t']:.1f}' for s in ['pack','champ','boss'])} p{d[k][L]['refills']:.1f}" for k in ks))
    out.append(f" worst ±{worst:.0f}%")
    print("\n".join(out)); sys.stdout.flush()
    return worst
if __name__ == "__main__":
    tag = sys.argv[1]; bal = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}; x = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}
    keys = sys.argv[4].split(",") if len(sys.argv) > 4 else None
    d = run(tag, bal, x, keys)
    if d: show(tag, d)

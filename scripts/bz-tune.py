# Dec 11 2026: level-wise tuner for the Berserker archetypes (balance/bz-archetypes).
# Each step scales a group of lin(a,b) knobs per level (L30/L50/L70 = skill level 7/11/15) until the archetype hits the target time,
# then re-fits (a, b) per knob by least squares so one straight line per skill covers all three levels.
# usage: python3 scripts/bz-tune.py plan.json   plan = {"T": {"30":s,"50":s,"70":s}, "X": {...}, "tag": "-t", "seeds": 10,
#        "steps": [[archetype_key, [knob names], iterations]]}   knobs must be {name: [a, b]} in X (the start values).
import json, os, subprocess, sys, math
POOL = {"30": 81, "50": 116, "70": 151}  # the sim hero's own +% damage: a hit is weapon x (1 + pool + skill%), so skill % is ADDED to it
BUFF = {"wrathDmg", "shoutPct", "ragePct", "bleedCleavePct", "aftershockPct", "shockwavePct", "widePct", "moreBladesDmg_"}  # percentages of a hit or multiplier buffs (not part of the additive pool)
MULT = {"earthbreakerMul", "tremorsMul", "heavyMul", "crushingMul"}  # plain multipliers (1.25 = x1.25): scaled x100 internally
LV = ["30", "50", "70"]; SK = {"30": 7, "50": 11, "70": 15}
def run(X, key, seeds, tag):
    env = dict(os.environ, CL_X=json.dumps(X), CL_KEYS=key, CL_SEEDS=str(seeds), CL_TAG=tag)
    subprocess.run(["npx", "vitest", "run", "tests/cls-live.sim.test.ts"], env=env, capture_output=True, timeout=900)
    return json.load(open(f"balance-results/cls-live-current{tag}.json"))
def fit(vals):  # least squares line through (lv-1, value) at lv 7/11/15
    xs = [SK[L] - 1 for L in LV]; n = 3; mx = sum(xs) / n; my = sum(vals) / n
    b = sum((x - mx) * (v - my) for x, v in zip(xs, vals)) / sum((x - mx) ** 2 for x in xs); return [my - b * mx, b]
def tune(plan, key, knobs, iters):
    X = plan["X"]; T = plan.get("TT", {}).get(key, plan["T"]); seeds = plan.get("seeds", 10); tag = plan.get("tag", "-t")
    base = lambda k, L: 0 if (k in BUFF or k in MULT) else 100 + POOL[L]
    sc = lambda k: 100 if k in MULT else 1
    f0 = {k: [base(k, L) + sc(k) * (X[k][0] + X[k][1] * (SK[L] - 1)) for L in LV] for k in knobs}  # total multiplier (%)
    m = [1.0, 1.0, 1.0]
    for it in range(iters):
        d = run(X, key, seeds, tag)[key]; r = [d[L]["eff"] / T[L] for L in LV]
        print(f"  {key} it{it} eff " + " ".join(f"{d[L]['eff']:.1f}" for L in LV) + " ratio " + " ".join(f"{x:.3f}" for x in r), flush=True)
        if max(abs(x - 1) for x in r) < 0.025: break
        m = [mi * min(1.5, max(0.67, ri ** 1.1)) for mi, ri in zip(m, r)]
        for k in knobs:
            a, b = fit([f0[k][i] * m[i] - base(k, LV[i]) for i in range(3)]); X[k] = [round(a / sc(k), 3), round(b / sc(k), 4)]
    d = run(X, key, seeds, tag)[key]
    print(f"  {key} FINAL eff " + " ".join(f"{d[L]['eff']:.1f}" for L in LV) + " " + json.dumps({k: X[k] for k in knobs}), flush=True)
if __name__ == "__main__":
    plan = json.load(open(sys.argv[1]))
    for key, knobs, iters in plan["steps"]: tune(plan, key, knobs, iters)
    print("FINAL_X", json.dumps(plan["X"]))

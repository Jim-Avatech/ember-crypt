# Dec 9 2026: tune one knob per archetype toward a target seconds-per-floor (proposal work, balance/wz-bz-proposal).
# usage: python3 scripts/cls-tune.py  (edits nothing; prints the scales; reads/writes balance-results/)
import json, os, subprocess, math, sys
LV = ["30", "50", "70"]
TAG = "-tune"
def run(X, keys, seeds=10, tag=None):
    tag = tag or TAG
    env = dict(os.environ, CL_X=json.dumps(X), CL_KEYS=",".join(keys), CL_SEEDS=str(seeds), CL_TAG=tag)
    subprocess.run(["npx", "vitest", "run", "tests/cls-live.sim.test.ts"], env=env, capture_output=True, timeout=900)
    return json.load(open(f"balance-results/cls-live-current{tag}.json"))
def score(d, k, T):  # mean ratio to target over the levels (geometric)
    return math.exp(sum(math.log(d[k][L]["eff"] / T[L]) for L in LV) / len(LV))
def tune(X, key, knobs, T, lo=0.3, hi=4.0, it=7):
    """scale every knob in `knobs` ({name: [a,b(,cap)] | {"sg":[k,g]}}) by one factor so `key` hits T"""
    def put(s):
        for knob, base in knobs.items():
            if isinstance(base, dict): X[knob] = {"sg": [base["sg"][0] * s, base["sg"][1]]}
            else: X[knob] = [base[0] * s, base[1] * s] + base[2:]
    a, b = lo, hi
    for _ in range(it):
        m = math.sqrt(a * b); put(m)
        r = score(run(X, [key]), key, T)
        print(f"  {key} x{m:.3f} -> {r:.3f}", flush=True)
        if r > 1: a = m
        else: b = m
    put(math.sqrt(a * b)); return math.sqrt(a * b)
if __name__ == "__main__":
    plan = json.loads(sys.argv[1]); T = plan["T"]; X = plan.get("X", {}); TAG = plan.get("tag", TAG)
    for key, knobs in plan["steps"]:
        s = tune(X, key, knobs, T); print(key, f"x{s:.3f}", json.dumps({k: X[k] for k in knobs}), flush=True)
    print("FINAL", json.dumps(X))

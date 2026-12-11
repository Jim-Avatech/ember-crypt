# before/after table: python3 scripts/bz-cmp.py before.json after.json key1,key2,...
import json, sys
b = json.load(open(sys.argv[1])); a = json.load(open(sys.argv[2])); keys = sys.argv[3].split(",")
LV = ["30", "50", "70"]
def row(d, k):
    return [d[k][L]["eff"] for L in LV], [d[k][L]["sc"]["boss"]["t"] for L in LV], [d[k][L]["sc"]["pack"]["t"] for L in LV]
for k in keys:
    if k not in a: continue
    ea, ba, pa = row(a, k)
    if k in b: eb, bb, pb = row(b, k)
    else: eb = bb = pb = [float("nan")] * 3
    print(f"{k:20s} floor s  " + "  ".join(f"{x:5.1f}>{y:5.1f}" for x, y in zip(eb, ea)) + "  | boss s " + " ".join(f"{x:4.1f}>{y:4.1f}" for x, y in zip(bb, ba)) + "  | pack s " + " ".join(f"{x:3.1f}>{y:3.1f}" for x, y in zip(pb, pa)))
def spread(d, ks):
    out = []
    for L in LV:
        v = [d[k][L]["eff"] for k in ks if k in d]
        out.append((max(v) / min(v), min(v), max(v)))
    return out
ks = sys.argv[4].split(",") if len(sys.argv) > 4 else keys
for name, d in (("before", b), ("after", a)):
    sp = spread(d, [k for k in ks if k in d])
    print(name, "spread (slowest/fastest) " + "  ".join(f"L{L} x{s[0]:.2f} ({s[1]:.1f}-{s[2]:.1f}s)" for L, s in zip(LV, sp)))

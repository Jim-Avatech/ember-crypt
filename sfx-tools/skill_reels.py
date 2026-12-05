"""Per-class skill reels: replay what each skill really triggers in game (sfx-tools/trace.json) through the v2 rules."""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from dsp import *
from rules import R, SYSTEM
from recipes import GROUPS
sys.path.insert(0, ".")
MEDIA = "/workspace/side-projects/ember-crypt-sfx-media"
trace = json.load(open(os.path.join(os.path.dirname(__file__), "trace.json")))
# skills the dummy trace can't cast (need corpses / throwing weapons): the events they make in game
EXTRA = {"barbarian:double_throw": ["swing@double_throw|throw", "hit@double_throw|axe"], "barbarian:find_potion": ["howl@find_potion"],
         "barbarian:find_item": ["howl@find_item"], "barbarian:grim_ward": ["howl@grim_ward"]}
def resolve(name, ctx):
    parts = [p for p in ctx.split("|") if p]
    for p in parts:
        if f"{name}@{p}" in R: return R[f"{name}@{p}"]
        if name not in SYSTEM and f"*@{p}" in R: return R[f"*@{p}"]
    return R.get(name)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
names = json.load(open("/tmp/ec_skill_names.json"))
out, report = {}, {}
for cls in ["barbarian", "amazon", "sorceress", "wizard", "berserker"]:
    seq, t, rows = [silence(0.4)], 0.4, []
    for key, ev in trace.items():
        if not key.startswith(cls + ":"): continue
        evs = EXTRA.get(key) or [e for e in ev if e != "(cast failed)"]
        groups = []
        for e in evs:
            n, c = e.split("@", 1)
            g = resolve(n, c)
            if g and g not in groups: groups.append(g)
        sid = key.split(":")[1]
        report[key] = {"name": names.get(sid, sid), "events": evs, "groups": groups}
        if not groups: continue
        rows.append({"t": round(t, 2), "skill": names.get(sid, sid), "groups": groups})
        for g in groups[:3]:
            x = S(f"{MEDIA}/clips/{g}_1.wav", trim=False) * GROUPS[g]["vol"]
            seq += [x, silence(0.25)]; t += len(x) / SR + 0.25
        seq.append(silence(0.8)); t += 0.8
    y = np.concatenate(seq)
    write_wav("/tmp/ec_sk.wav", y)
    nm = f"reel-skills-{cls}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/ec_sk.wav", "-c:a", "libmp3lame", "-b:a", "128k", f"{MEDIA}/reels/{nm}.mp3"], check=True)
    out[nm] = {"seconds": round(len(y) / SR, 1), "rows": rows}
json.dump(report, open(f"{MEDIA}/skill-coverage.json", "w"), indent=1)
with open(f"{MEDIA}/reels/REEL-TIMESTAMPS.md", "a") as f:
    for nm, v in out.items():
        f.write(f"## {nm}.mp3 ({v['seconds']} s): each skill's cast sound, then its impact sound if it has one\n\n")
        for r in v["rows"]:
            m, s = divmod(r["t"], 60)
            f.write(f"- {int(m)}:{s:04.1f}  {r['skill']}  ({' + '.join(GROUPS[g]['label'] for g in r['groups'][:3])})\n")
        f.write("\n")
for k, v in report.items(): print(f"{k:32s} {' + '.join(v['groups'])}")

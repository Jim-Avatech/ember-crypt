# usage: python3 scripts/bz-view.py balance-results/cls-live-<label>.json [keys...]  -- prints the table used on the Page
import json, sys
d = json.load(open(sys.argv[1])); keys = sys.argv[2:] or list(d)
SHORT = {"bzk_frenzy": "Frenzy", "bzk_leap": "Leap", "bzk_whirlwind": "WW", "bzk_hammer": "Hammer", "bzk_bash": "Bash", "bzk_cleave": "Cleave", "bzk_quake": "Quake", "bzk_wrath": "Wrath", "bzk_chains": "Chains", "bzk_stomp": "Stomp", "other": "other"}
for k in keys:
    if k not in d: continue
    print(k)
    for L in ["30", "50", "70"]:
        x = d[k][L]; sc = x["sc"]
        sh = " ".join(f"{SHORT.get(a, a)}{v:.0f}" for a, v in sorted(x["share"].items(), key=lambda t: -t[1]) if v >= 1)
        print(f"  L{L} eff {x['eff']:.1f} fight {x['fight']:.1f} pots {x['refills']:.1f} die {x['deaths']:.2f} | pack {sc['pack']['t']:.1f} champ {sc['champ']['t']:.1f} boss {sc['boss']['t']:.1f} | stk {x['stacks']:.1f} wrath {x['wrathUp']*100:.0f}% | {sh}")

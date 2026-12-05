import json, os
SOURCES = {
 "kenney_rpg": ("Kenney — RPG Audio", "https://kenney.nl/assets/rpg-audio"),
 "kenney_impact": ("Kenney — Impact Sounds", "https://kenney.nl/assets/impact-sounds"),
 "kenney_scifi": ("Kenney — Sci-fi Sounds (explosions only)", "https://kenney.nl/assets/sci-fi-sounds"),
 "oga_creature": ("rubberduck — 80 CC0 creature SFX (OpenGameArt)", "https://opengameart.org/content/80-cc0-creature-sfx"),
 "oga_80rpg": ("rubberduck — 80 CC0 RPG SFX (OpenGameArt)", "https://opengameart.org/content/80-cc0-rpg-sfx"),
 "oga_bfh": ("rubberduck — 75 CC0 breaking / falling / hit SFX (OpenGameArt)", "https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx"),
 "oga_100": ("rubberduck — 100 CC0 SFX (OpenGameArt)", "https://opengameart.org/content/100-cc0-sfx"),
 "oga_rpgpack": ("artisticdude — RPG Sound Pack (OpenGameArt)", "https://opengameart.org/content/rpg-sound-pack"),
 "oga_swishes": ("artisticdude — Swishes Sound Pack (OpenGameArt)", "https://opengameart.org/content/swishes-sound-pack"),
 "oga_freeze_spell": ("artisticdude — Freeze Spell (OpenGameArt)", "https://opengameart.org/content/freeze-spell-0"),
 "oga_fire_crackling": ("AntumDeluge — Fire Crackling (OpenGameArt)", "https://opengameart.org/content/fire-crackling"),
 "oga_catching_fire": ("themightyglider — Catching Fire (OpenGameArt)", "https://opengameart.org/content/catching-fire"),
 "oga_air_whoosh": ("pyranostudios — Air Whoosh (OpenGameArt)", "https://opengameart.org/content/air-whoosh"),
 "oga_energy_drain": ("qubodup — Energy Drain (OpenGameArt)", "https://opengameart.org/content/energy-drain"),
 "oga_ghost_breath": ("qubodup — Ghost Breath (OpenGameArt)", "https://opengameart.org/content/ghost-breath"),
 "synth": ("Ember Crypt in-house synthesis (sfx-tools/dsp.py: noise, plucked string, bells, horn, thunder, zaps)", ""),
}
def key_of(s):
    s = s.split(" ")[0]
    return {"oga_swishes": "oga_swishes", "kenney_rpg": "kenney_rpg"}.get(s, s)
if __name__ == "__main__":
    import sys
    sys.path.insert(0, os.path.dirname(__file__))
    from recipes import GROUPS
    used = {}
    for gid, g in GROUPS.items():
        for s in g["src"]:
            k = key_of(s)
            assert k in SOURCES, (gid, s)
            used.setdefault(k, []).append(gid)
    out = ["# Ember Crypt sfx v2 (prototype) — sound credits and licenses", "",
           "Every recorded source below is **CC0 1.0 (public domain dedication)**: free for commercial use, no attribution required",
           "(we credit them anyway). Everything else is synthesized in-house. The packs were downloaded on 2026-12-04;",
           "each pack's own License.txt / OpenGameArt page states CC0.", "",
           "| Source | License | Link | Used in |", "|---|---|---|---|"]
    for k, (name, url) in SOURCES.items():
        if k not in used: continue
        lic = "own work" if k == "synth" else "CC0 1.0"
        out.append(f"| {name} | {lic} | {url} | {', '.join(sorted(set(used[k])))} |")
    txt = "\n".join(out) + "\n"
    root = os.path.join(os.path.dirname(__file__), "..")
    open(os.path.join(root, "src/assets/sfx/CREDITS.md"), "w").write(txt)
    open("/workspace/side-projects/ember-crypt-sfx-media/CREDITS.md", "w").write(txt)
    print(len(used), "sources used")

"""reel-0: the current (v1 synth) sound, then the proposed v2 sound, for the most common events."""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(__file__))
from dsp import *
MEDIA = "/workspace/side-projects/ember-crypt-sfx-media"

def osc(kind, ph):
    if kind == "sine": return np.sin(ph)
    if kind == "square": return np.sign(np.sin(ph))
    if kind == "sawtooth": return 2 * ((ph / (2 * np.pi)) % 1) - 1
    return 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
def tone(f, d, kind, vol, slide=0, delay=0):
    n = int(d * SR); t = np.arange(n) / SR
    fr = f * (np.exp(np.log(max(20, f * slide) / f) * t / d) if slide else np.ones(n))
    x = osc(kind, 2 * np.pi * np.cumsum(fr) / SR) * vol * np.exp(np.log(0.001 / vol) * t / d)
    return (x, delay)
def hiss(d, vol, f, q=1, kind="bandpass", slide=0, delay=0):
    n = int(d * SR); t = np.arange(n) / SR
    x = noise(d)
    fm = f * (slide ** 0.5 if slide else 1)
    x = filt(x, lp=fm) if kind == "lowpass" else filt(x, bp=fm, q=max(0.5, q))
    x = x / (np.abs(x).max() + 1e-9) * vol * np.exp(np.log(0.001 / vol) * t / d)
    return (x, delay)
OLD = {
 "swing": [hiss(0.16, 0.25, 900, 0.8, "bandpass", 2.5)], "hit": [tone(140, 0.12, "square", 0.18, 0.4), hiss(0.08, 0.3, 1800, 1)],
 "crit": [tone(110, 0.2, "sawtooth", 0.22, 0.3), hiss(0.12, 0.35, 2500, 1)], "hurt": [tone(220, 0.15, "sawtooth", 0.18, 0.5)],
 "die_zombie": [tone(90, 0.5, "sawtooth", 0.2, 0.4), hiss(0.3, 0.15, 400, 1, "lowpass")], "die_fallen": [tone(520, 0.25, "square", 0.12, 0.35)],
 "drop": [tone(1200, 0.08, "triangle", 0.15), tone(900, 0.12, "triangle", 0.12, 1, 0.06)], "gold": [tone(1600, 0.06, "square", 0.08), tone(2100, 0.08, "square", 0.07, 1, 0.05)],
 "pickup": [tone(400, 0.08, "triangle", 0.2, 1.6)], "potion": [tone(300 + i * 60, 0.09, "sine", 0.18, 1.4, i * 0.08) for i in range(3)],
 "levelup": [tone(f, 0.35, "triangle", 0.18, 1, i * 0.1) for i, f in enumerate([523, 659, 784, 1046])], "land": [tone(70, 0.3, "sine", 0.4, 0.5), hiss(0.2, 0.25, 300, 1, "lowpass")],
 "howl": [tone(160, 0.6, "sawtooth", 0.2, 1.8), tone(120, 0.6, "sawtooth", 0.15, 2)], "shout": [tone(200, 0.4, "sawtooth", 0.2, 1.4)],
 "bolt": [tone(700, 0.18, "sawtooth", 0.1, 0.5), hiss(0.15, 0.12, 1400, 1)], "chill": [tone(1400, 0.2, "triangle", 0.08, 0.6)],
 "nova": [tone(90, 0.6, "sawtooth", 0.25, 0.4), hiss(0.5, 0.3, 900, 1, "lowpass")], "boss": [tone(60, 1.2, "sawtooth", 0.3, 0.5)],
 "artifact": [tone(f, 0.5, "triangle", 0.16, 1, i * 0.09) for i, f in enumerate([392, 523, 659, 784, 1046, 1318])],
 "click": [tone(800, 0.04, "square", 0.06)], "death": [tone(200, 1.2, "sawtooth", 0.25, 0.25)],
}
PAIRS = [("swing", "swing_light_1", "Sword swing"), ("hit", "hit_blade_1", "Hit"), ("crit", "crit_1", "Critical hit"), ("hurt", "hurt_1", "You get hit"),
         ("die_zombie", "die_undead_1", "Zombie dies"), ("die_fallen", "die_small_1", "Fallen dies"), ("land", "land_1", "Leap landing"),
         ("howl", "howl_1", "Howl"), ("shout", "war_horn_1", "Shout / Battle Orders"), ("bolt", "fire_bolt_1", "Fire Bolt (was the shared 'bolt')"),
         ("bolt", "zap_1", "Charged Bolt (was the shared 'bolt')"), ("chill", "frost_nova_1", "Frost Nova (was 'chill')"), ("nova", "fire_burst_1", "Explosion (was 'nova')"),
         ("drop", "drop_rare_1", "Rare item drops"), ("gold", "gold_1", "Gold"), ("pickup", "pickup_1", "Pick up gear"), ("potion", "potion_1", "Drink potion"),
         ("artifact", "artifact_1", "Artifact found"), ("levelup", "levelup_1", "Level up"), ("boss", "boss_toll_1", "Boss appears"), ("death", "death_1", "You die"), ("click", "click_1", "Menu tap")]
seq, t, rows = [silence(0.4)], 0.4, []
for old, new, label in PAIRS:
    a = mix(*OLD[old]) * 0.6
    b = S(f"{MEDIA}/clips/{new}.wav", trim=False)
    rows.append((t, label)); seq += [a, silence(0.45), b, silence(1.1)]
    t += len(a) / SR + 0.45 + len(b) / SR + 1.1
y = np.concatenate(seq)
write_wav("/tmp/ec_cmp.wav", y)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "/tmp/ec_cmp.wav", "-c:a", "libmp3lame", "-b:a", "128k", f"{MEDIA}/reels/reel-0-before-after.mp3"], check=True)
with open(f"{MEDIA}/reels/REEL-TIMESTAMPS.md", "a") as f:
    f.write(f"## reel-0-before-after.mp3 ({len(y) / SR:.1f} s): current sound first, then the new one\n\n")
    for tt, label in rows:
        m, s = divmod(tt, 60); f.write(f"- {int(m)}:{s:04.1f}  {label}\n")
print("ok", len(y) / SR)

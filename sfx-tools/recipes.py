"""Ember Crypt sfx v2: every sound group, how it is made, and why. Source of truth for the sprite, the runtime map,
the sample reels and the Page. Sources are CC0 packs (see CREDITS) layered with in-house synthesis (dsp.py)."""
from dsp import *

KI = "kenney_impact-sounds/Audio/"; KR = "kenney_rpg-audio/Audio/"; KS = "kenney_sci-fi-sounds/Audio/"
KN = "kenney_interface-sounds/Audio/"; OC = "oga_80-CC0-creature-SFX_0/"; OR = "oga_80-CC0-RPG-SFX/"
OB = "oga_sfx_breaking_and_falling/"; O1 = "oga_100-CC0-SFX_0/"; O2 = "oga_sfx_100_v2/"; OP = "oga_rpgpack/"; OS = "oga_swishes/swishes/"

GROUPS = {}
def G(gid, cat, label, desc, src, variants, vol=1.0, max=3, gap=40, pj=0.04, prio=5, target=-18, wet=0.12, t60=0.8):
    GROUPS[gid] = dict(id=gid, cat=cat, label=label, desc=desc, src=src, variants=variants, vol=vol, max=max, gap=gap, pj=pj, prio=prio, target=target, wet=wet, t60=t60)

# ------------------------------------------------------------------ shared building blocks
def sw(i, p=1.0, g=0.0, **k): return S(OS + f"swish-{i}.wav", pitch=p, gain=g, **k)
def swing_light(i, p): return mix(sw(i, p), (S(KR + f"cloth{1 + i % 4}.ogg", pitch=1.1, gain=-14, dur=0.2), 0.0))
def swing_heavy(i, p): return mix(sw(i, p, lp=2600), (whoosh(0.32, 260, 700, 1.5) * 0.45, 0.0), (S(KR + f"cloth{1 + i % 4}.ogg", pitch=0.8, gain=-10, dur=0.25), 0.0))
def twang(f, br=0.45): return pluck(f, 0.35, br, 0.993) * 0.55
def bow(i, f=98):
    return mix(twang(f * [1, 1.06, 0.94][i % 3]), (S(KR + f"creak{1 + i % 3}.ogg", pitch=1.8, gain=-18, dur=0.12), 0.0), (sw(3 + i, 1.4, -6), 0.02), (filt(noise(0.03), bp=2400, q=3) * env_exp(1323, 0.03) * 0.3, 0.0))
def flesh(i, g=0.0): return mix(S(KI + f"impactPunch_medium_00{i}.ogg", gain=g), (S(KR + ("knifeSlice.ogg" if i % 2 else "knifeSlice2.ogg"), gain=-12 + g, dur=0.18), 0.0), (thump(85, 0.18) * 0.5 * db(g), 0.0))
def blunt(i, g=0.0): return mix(S(KI + f"impactPunch_heavy_00{i}.ogg", gain=g), (S(OB + f"bfh1_hit_0{i + 1}.ogg", gain=-6 + g, lp=3000, dur=0.35), 0.0), (thump(62, 0.25) * 0.7 * db(g), 0.0))
def pierce(i): return mix(S(KI + f"impactWood_light_00{i}.ogg", pitch=0.8, gain=-4), (S(KI + f"impactSoft_medium_00{i % 3 + 1}.ogg", gain=-2), 0.0), (S(KR + "knifeSlice2.ogg", pitch=1.2, gain=-14, dur=0.12), 0.0))
def fire_whoosh(d=0.45, f0=400, f1=1100): return mix(whoosh(d, f0, f1, 1.0) * 0.6, fire_roar(d, 1400) * 0.7, crackle(d, 45, 1800) * 0.25)
def fire_burst(big=1.0):
    return mix(S(KS + f"explosionCrunch_00{rng.integers(0, 5)}.ogg", lp=6000 if big > 1 else 4500), (S(KS + "lowFrequency_explosion_000.ogg", gain=-4 + 3 * (big - 1), dur=1.0 * big), 0.0),
               (fire_roar(0.9 * big, 1100) * 0.5, 0.05), (crackle(1.0 * big, 60, 1800) * 0.3, 0.1))
def ice_tink(p=1.3): return S(KI + f"impactGlass_light_00{rng.integers(1, 5)}.ogg", pitch=p * rng.uniform(0.9, 1.15), gain=-4)
def ice_shatter(i, g=0): return mix(S(KI + f"impactGlass_heavy_00{[0, 3, 4][i % 3]}.ogg", gain=g), (S(OB + f"bfh1_glass_breaking_0{i % 6 + 1}.ogg", gain=-6 + g, dur=0.5), 0.02), (crackle(0.3, 90, 5000) * 0.25, 0.0))
def frost_air(d=0.35): return mix(whoosh(d, 1500, 4000, 1.4) * 0.5, crackle(d, 120, 4500) * 0.35)
def zz(d=0.2, k=1.0, b=90): return zap(d, k, b)
def gas(d=0.7): return mix(filt(noise(d), bp=3200, q=0.8) * env_exp(int(d * SR), d) * 0.35, (S(OR + f"creature_slime_0{rng.integers(1, 5)}.ogg", gain=-6, pitch=0.8), 0.0))
def ground_slam(big=1.0):
    return mix(S(KI + f"impactMining_00{rng.integers(0, 5)}.ogg", pitch=0.7, gain=0), (thump(48, 0.6 * big, 0.45, 0.6), 0.0), (S(OB + f"bfh1_rock_falling_0{rng.integers(1, 10)}.ogg", gain=-8, dur=0.8 * big), 0.03), (rumble(0.9 * big, 150) * 0.6, 0.0))

# ================================================================== COMBAT
G("swing_light", "combat", "Swing (sword, knife, wand)", "Quick airy blade swish with a bit of cloth.", ["oga_swishes", "kenney_rpg"],
  [lambda i=i: swing_light(i, p) for i, p in ((1, 1.05), (4, 1.0), (8, 1.1))], target=-22, gap=50, pj=0.06, prio=3, wet=0.05)
G("swing_heavy", "combat", "Swing (axe, mace, 2-hander, staff)", "Lower, heavier swoosh with a body-weight push.", ["oga_swishes", "kenney_rpg", "synth"],
  [lambda i=i, p=p: swing_heavy(i, p) for i, p in ((2, 0.72), (6, 0.68), (9, 0.75))], target=-21, gap=50, pj=0.05, prio=3, wet=0.05)
G("thrust", "combat", "Thrust (spear, javelin melee)", "Short forward hiss + a hint of metal.", ["oga_swishes", "kenney_rpg"],
  [lambda: mix(sw(11, 1.2), (S(KR + "drawKnife1.ogg", pitch=1.3, gain=-16, dur=0.15), 0.0)), lambda: mix(sw(13, 1.1), (S(KR + "drawKnife2.ogg", pitch=1.3, gain=-16, dur=0.15), 0.0))],
  target=-22, gap=50, pj=0.06, prio=3, wet=0.05)
G("throw", "combat", "Throw (javelin, axe)", "A heavy object leaving the hand: low swish + cloth.", ["oga_swishes", "kenney_rpg"],
  [lambda: mix(sw(7, 0.85), (S(KR + "cloth2.ogg", gain=-10, dur=0.2), 0.0)), lambda: mix(sw(9, 0.8), (S(KR + "cloth3.ogg", gain=-10, dur=0.2), 0.0))], target=-21, gap=60, prio=3, wet=0.05)
G("bow", "combat", "Bow shot", "Plucked bowstring twang, creak of the limbs, arrow hiss.", ["synth (plucked string)", "kenney_rpg", "oga_swishes"],
  [lambda i=i: bow(i) for i in range(3)], target=-21, gap=45, pj=0.05, prio=4, wet=0.06)
G("hit_blade", "combat", "Hit (blade)", "Meaty punch + short flesh slice + low body thump.", ["kenney_impact", "kenney_rpg", "synth"],
  [lambda i=i: flesh(i) for i in (0, 1, 2)], target=-17, gap=35, max=4, pj=0.07, prio=6, wet=0.06)
G("hit_blunt", "combat", "Hit (mace, staff, fist)", "Heavy crunch + wooden/bone knock + deep thump.", ["kenney_impact", "oga_bfh", "synth"],
  [lambda i=i: blunt(i) for i in (2, 3, 4)], target=-17, gap=35, max=4, pj=0.07, prio=6, wet=0.06)
G("hit_pierce", "combat", "Hit (arrow, javelin)", "Arrowhead thunk into flesh/wood.", ["kenney_impact", "kenney_rpg"],
  [lambda i=i: pierce(i) for i in (0, 1, 2)], target=-18, gap=35, max=4, pj=0.07, prio=6, wet=0.06)
G("crit", "combat", "Critical hit", "Bigger, heavier crunch with a metallic ring and a sub thump, a touch of room.", ["kenney_impact", "synth"],
  [lambda: sat(mix(blunt(3, 2), (S(KI + "impactMetal_heavy_001.ogg", gain=-8, lp=5000), 0.0), (thump(50, 0.4, 0.4, 0.8), 0.0)), 1.6),
   lambda: sat(mix(flesh(1, 2), (S(KI + "impactMetal_heavy_002.ogg", gain=-8, lp=5000), 0.0), (thump(55, 0.4, 0.4, 0.8), 0.0)), 1.6)], target=-14, gap=50, max=2, prio=7, wet=0.12)
G("miss", "combat", "Miss", "Thin fast swish that clearly connects with nothing.", ["oga_swishes"],
  [lambda: sw(12, 1.35, hp=900), lambda: sw(10, 1.3, hp=900)], target=-27, gap=60, max=2, prio=2, wet=0.03)
G("dodge", "combat", "Dodge / Avoid / Evade / monster miss", "Soft cloth flick: you slipped the blow.", ["kenney_rpg"],
  [lambda: S(KR + "cloth1.ogg", pitch=1.2, dur=0.25), lambda: S(KR + "cloth4.ogg", pitch=1.2, dur=0.25)], target=-25, gap=80, max=2, prio=2, wet=0.03)
G("hurt", "combat", "Player hurt", "Body blow + armour rattle (no voice so it never gets annoying).", ["kenney_impact", "oga_rpgpack"],
  [lambda: mix(S(KI + "impactSoft_heavy_000.ogg"), (S(OP + "inventory/chainmail1.wav", gain=-10, dur=0.25), 0.02), (thump(75, 0.2) * 0.4, 0.0)),
   lambda: mix(S(KI + "impactSoft_heavy_004.ogg"), (S(OP + "inventory/chainmail2.wav", gain=-10, dur=0.25), 0.02), (thump(70, 0.2) * 0.4, 0.0)),
   lambda: mix(S(KI + "impactPunch_medium_002.ogg", lp=2500), (S(OP + "inventory/armor-light.wav", gain=-10, dur=0.25), 0.02))], target=-19, gap=120, max=2, prio=7, wet=0.05)
G("death", "combat", "Player death", "Heavy collapse in armour, then a low mournful drone fading into the crypt.", ["kenney_impact", "oga_bfh", "synth"],
  [lambda: mix(S(KI + "impactPunch_heavy_004.ogg"), (S(OB + "bfh1_metal_falling_03.ogg", gain=-4), 0.15), (thump(45, 0.8, 0.4, 0.5), 0.15), (drone(55, 2.4) * 0.5, 0.2), (drone(41.2, 2.6) * 0.35, 0.35))],
  target=-16, max=1, prio=10, wet=0.35, t60=1.8)
G("heartbeat", "combat", "Low-life heartbeat", "Muffled lub-dub, felt more than heard.", ["synth"],
  [lambda: mix(filt(thump(58, 0.18, 0.7, 0.2), lp=300), (filt(thump(50, 0.16, 0.7, 0.1), lp=260) * 0.7, 0.22))], target=-20, max=1, gap=300, pj=0.0, prio=8, wet=0.0)
G("no_resource", "combat", "Not enough mana / Arcane / Fury, bag full", "Dull hollow knock + a breathy fizzle: 'can't'.", ["kenney_impact", "synth"],
  [lambda: mix(S(KI + "impactWood_light_002.ogg", pitch=0.6, lp=1500), (filt(noise(0.2), bp=900, q=1) * env_exp(8820, 0.2) * 0.2, 0.03))], target=-24, gap=250, max=1, pj=0.0, prio=4, wet=0.05)

# ================================================================== ELEMENTS (shared by many skills)
G("fire_cast", "fire", "Fire cast", "Ignition whoomp: a flame catching.", ["oga_80rpg (spell_fire)", "oga_catching_fire"],
  [lambda: S(OR + "spell_fire_01.ogg", dur=0.7), lambda: mix(S("oga_flame.ogg"), (S(OR + "spell_fire_07.ogg", gain=-4, dur=0.6), 0.02))], target=-19, gap=60, prio=5)
G("fire_bolt", "fire", "Fire missile (Fire Bolt, Ember Bolt)", "Flame whoosh with crackle, travelling.", ["oga_catching_fire", "synth"],
  [lambda: mix(fire_whoosh(0.4), (S("oga_flame.ogg", gain=-3), 0.0)), lambda: mix(fire_whoosh(0.38, 500, 1300), (S(OR + "spell_fire_07.ogg", gain=-6, dur=0.4), 0.0))], target=-19, gap=60, pj=0.06, prio=5)
G("fire_ball", "fire", "Fire Ball throw", "Bigger, rounder fire roar leaving the hands.", ["oga_80rpg (spell_fire)", "synth"],
  [lambda: mix(S(OR + "spell_fire_05.ogg", dur=0.8), (fire_whoosh(0.6, 250, 700) * 0.6, 0.0))], target=-17, gap=80, prio=6)
G("fire_burst", "fire", "Fire explosion (Fire Ball, Exploding/Immolation Arrow, Meteor)", "Crunchy blast + sub boom + fire tail crackling out.", ["kenney_scifi (explosionCrunch, lowFrequency_explosion)", "synth"],
  [lambda: fire_burst(1.0), lambda: fire_burst(1.0)], target=-15, gap=70, max=3, prio=7, wet=0.18, t60=1.2)
G("meteor_fall", "fire", "Meteor called (falling)", "A burning rock whistling down from the sky (plays at cast, lands with the impact).", ["synth"],
  [lambda: mix(fire_whoosh(0.9, 1600, 300) * 0.8, whoosh(0.9, 3000, 800, 4) * 0.25)], target=-19, gap=300, max=2, prio=6, wet=0.15)
G("meteor", "fire", "Meteor impact", "Huge impact: blast, rocks, fire.", ["kenney_scifi", "oga_bfh", "synth"],
  [lambda: mix(fire_burst(1.4), (S(OB + "bfh1_rock_falling_03.ogg", gain=-6), 0.05), (thump(42, 0.7, 0.4, 0.6), 0.0))], target=-14, gap=200, max=2, prio=8, wet=0.2, t60=1.4)
G("fire_hit", "fire", "Fire missile hits", "Small fiery pop and sizzle.", ["oga_80rpg (spell_fire)", "synth"],
  [lambda: mix(S(OR + "spell_fire_07.ogg", dur=0.35, pitch=1.2), (crackle(0.3, 90, 2000) * 0.4, 0.02), (thump(110, 0.12) * 0.4, 0.0)), lambda: mix(S("oga_flame.ogg", pitch=1.3), (crackle(0.3, 90, 2000) * 0.4, 0.02))],
  target=-21, gap=50, max=3, pj=0.07, prio=5, wet=0.08)
G("fire_wall", "fire", "Fire Wall / Inferno / Blaze / Rain of Fire", "Wide roaring flame bed with dense crackle.", ["oga_fire_crackling", "oga_80rpg", "synth"],
  [lambda: mix(S("oga_fire-1.wav", start=0.3, dur=1.1), (fire_roar(1.1, 900) * 0.8, 0.0), (S(OR + "spell_fire_03.ogg", gain=-4, dur=1.0), 0.0)),
   lambda: mix(S("oga_fire-1.wav", start=1.3, dur=1.0), (fire_roar(1.0, 1000) * 0.8, 0.0), (S(OR + "spell_fire_04.ogg", gain=-4, dur=1.0), 0.0))], target=-17, gap=150, max=2, prio=6)
G("burn", "fire", "Burning tick (monster on fire)", "Short soft crackle.", ["synth"],
  [lambda: crackle(0.25, 70, 2000) * 0.8], target=-27, gap=200, max=1, prio=1, wet=0.0)
G("hydra", "fire", "Hydra", "Serpent hiss rising out of a flame burst.", ["oga_creature (spit)", "oga_80rpg"],
  [lambda: mix(S(OC + "spit_01.ogg", pitch=0.7), (S(OR + "spell_fire_02.ogg", gain=-3, dur=0.7), 0.05))], target=-18, gap=200, max=1, prio=6)
G("familiar", "fire", "Familiar (Wizard)", "A small fire spirit chirps into being.", ["oga_80rpg", "oga_creature"],
  [lambda: mix(S(OR + "spell_fire_07.ogg", dur=0.6), (S(OC + "cute_03.ogg", pitch=1.3, gain=-8, dur=0.35), 0.1))], target=-19, gap=300, max=1, prio=5)
G("enchant", "fire", "Enchant", "Blade drawn through flame: steel ring + fire breath.", ["oga_rpgpack (sword-unsheathe)", "oga_80rpg"],
  [lambda: mix(S(OP + "battle/sword-unsheathe2.wav", gain=-4), (S(OR + "spell_fire_06.ogg", gain=-2, dur=0.8), 0.05))], target=-18, gap=300, max=1, prio=5)

G("ice_cast", "cold", "Cold cast", "Frosty inhale: air crystallising.", ["oga_freeze_spell", "synth"],
  [lambda: mix(S("oga_freeze.wav", dur=0.7), (frost_air(0.4) * 0.5, 0.0))], target=-19, gap=60, prio=5)
G("ice_bolt", "cold", "Ice missile (Ice Bolt, Frost Bolt, Ice Blast, cold arrows)", "Thin icy whistle with tiny crystal tinks.", ["kenney_impact (glass)", "synth"],
  [lambda: mix(frost_air(0.35), (ice_tink(1.4), 0.0), (ice_tink(1.6) * 0.6, 0.08)), lambda: mix(frost_air(0.32), (ice_tink(1.3), 0.0), (ice_tink(1.7) * 0.6, 0.1))], target=-20, gap=60, pj=0.06, prio=5)
G("ice_shatter", "cold", "Ice hit / freeze / shatter", "Glass-like crack and shatter.", ["kenney_impact (glass)", "oga_bfh (glass breaking)"],
  [lambda i=i: ice_shatter(i) for i in range(3)], target=-18, gap=50, max=3, pj=0.07, prio=6, wet=0.12)
G("frost_nova", "cold", "Frost Nova / Ice Wall burst", "Cold air bursting outward, crystals crackling everywhere.", ["oga_freeze_spell", "kenney_impact", "synth"],
  [lambda: mix(whoosh(0.6, 3000, 700, 1.0) * 0.6, (S("oga_freeze.wav", start=0.4, dur=0.8, gain=-2), 0.0), (sprinkle(lambda: ice_tink(1.5), 8, 0.5), 0.05), (ice_shatter(1, -4), 0.0))], target=-16, gap=120, max=2, prio=7, wet=0.18)
G("blizzard", "cold", "Blizzard / Hail / Frost Orb", "Howling wind with ice pellets rattling down.", ["oga_air_whoosh", "kenney_impact", "synth"],
  [lambda: mix(S("oga_whoosh2_0.wav", start=0.5, dur=1.4, lp=2500), (sprinkle(lambda: ice_tink(1.2), 14, 1.2), 0.1), (frost_air(1.2) * 0.4, 0.0))], target=-17, gap=200, max=2, prio=6, wet=0.15)
G("glacial", "cold", "Glacial Spike", "Deep ice crack, like a frozen lake splitting.", ["kenney_impact", "oga_bfh"],
  [lambda: mix(S(KI + "impactGlass_heavy_003.ogg", pitch=0.65), (S(OB + "bfh1_rock_breaking_01.ogg", gain=-6), 0.0), (thump(60, 0.3) * 0.5, 0.0))], target=-16, gap=100, prio=7, wet=0.18)
G("ice_armor", "cold", "Frozen / Shiver / Chilling Armor", "Frost creeping over chainmail.", ["oga_freeze_spell", "oga_rpgpack (chainmail)"],
  [lambda: mix(S("oga_freeze.wav", start=0.2, dur=0.9, gain=-2), (S(OP + "inventory/chainmail2.wav", gain=-6), 0.1), (crackle(0.8, 80, 4000) * 0.3, 0.0))], target=-19, gap=400, max=1, prio=5)
G("chill_hit", "cold", "You are chilled", "Short frosty crackle on your body.", ["synth", "kenney_impact"],
  [lambda: mix(crackle(0.25, 150, 5000) * 0.6, (ice_tink(1.2) * 0.5, 0.0))], target=-24, gap=250, max=1, prio=3, wet=0.0)

G("zap", "lightning", "Small zap (Charged Bolt, Spark, Lightning Fury bolts)", "Crackly electric snap with a buzzing arc.", ["synth"],
  [lambda: zz(0.18, 1.0, 110), lambda: zz(0.2, 1.0, 95), lambda: zz(0.16, 0.8, 130)], target=-20, gap=45, max=4, pj=0.08, prio=5, wet=0.08)
G("bolt_crack", "lightning", "Lightning bolt (Lightning, Lightning Bolt javelin, Power/Charged Strike)", "Sharp crack + short thunder tail.", ["synth"],
  [lambda: mix(zz(0.35, 1.3, 70), (thunder(0.7) * 0.5, 0.03)), lambda: mix(zz(0.32, 1.2, 80), (thunder(0.6) * 0.5, 0.03))], target=-16, gap=60, max=3, prio=6, wet=0.15)
G("chain", "lightning", "Chain Lightning", "Three zaps leaping target to target, then a crack.", ["synth"],
  [lambda: mix(zz(0.18, 1.2, 90), (zz(0.16, 1.0, 110) * 0.8, 0.09), (zz(0.15, 0.9, 120) * 0.65, 0.17), (thunder(0.6) * 0.4, 0.05))], target=-16, gap=80, max=2, prio=6, wet=0.15)
G("thunder", "lightning", "Thunder strike (Thunder Storm, Thunderstorm)", "Bolt from above: crack + rolling thunder.", ["synth"],
  [lambda: thunder(1.5), lambda: thunder(1.3)], target=-15, gap=150, max=2, prio=7, wet=0.2, t60=1.5)
G("static", "lightning", "Static Field / Lightning Nova", "Air charging with a hum, then everything snaps at once.", ["synth", "oga_energy_drain"],
  [lambda: mix(S("oga_qubodup-PowerDrain.ogg", dur=0.45, pitch=1.4, gain=-6), (zz(0.4, 1.4, 60), 0.2), (whoosh(0.4, 800, 3000) * 0.4, 0.22))], target=-16, gap=120, max=2, prio=6, wet=0.12)
G("teleport", "lightning", "Teleport", "Air sucked in, a pop, a fizz where you reappear.", ["synth"],
  [lambda: mix(whoosh(0.3, 400, 2500, 1.2)[::-1] * 0.7, (thump(90, 0.12, 0.6, 0.6), 0.27), (zz(0.12, 0.6, 140) * 0.6, 0.28))], target=-19, gap=150, max=1, prio=6)
G("ward", "lightning", "Energy Shield / Energy Ward", "Low humming barrier swelling up around you.", ["oga_energy_drain", "synth"],
  [lambda: mix(S("oga_qubodup-PowerDrain.ogg", dur=1.0, rev=True, gain=-2), (filt(drone(73.4, 1.0), lp=500) * 0.4, 0.0), (zz(0.1, 0.5, 150) * 0.3, 0.8))], target=-19, gap=400, max=1, prio=5)
G("telekinesis", "lightning", "Telekinesis", "Invisible force: a deep whump.", ["synth"],
  [lambda: mix(thump(60, 0.35, 0.5, 0.2), whoosh(0.3, 200, 600) * 0.5)], target=-18, gap=150, max=1, prio=5)

G("poison", "poison", "Poison cloud (Poison/Plague Javelin, poisoned)", "Wet gurgle + hissing gas.", ["oga_80rpg (slime)", "synth"],
  [lambda: gas(0.7), lambda: gas(0.6)], target=-20, gap=150, max=2, prio=4, wet=0.08)

# ================================================================== BARBARIAN / BERSERKER
G("bash_hit", "barbarian", "Bash / Stun / Concussion impact", "Skull-rattling crunch with a dull ring: you feel the stagger.", ["kenney_impact", "oga_rpgpack (metal-ringing)", "synth"],
  [lambda: mix(blunt(4, 2), (S(OP + "inventory/metal-ringing.wav", gain=-12, dur=0.5, lp=3000), 0.0)), lambda: mix(blunt(2, 2), (S(KI + "impactBell_heavy_001.ogg", gain=-18, pitch=0.8, dur=0.6), 0.0))], target=-15, gap=60, max=2, prio=7, wet=0.1)
G("frenzy", "barbarian", "Frenzy / Double Swing", "Two fast cloth-and-steel whooshes, urgent.", ["oga_swishes", "kenney_rpg"],
  [lambda: mix(swing_light(5, 1.15), (swing_light(3, 1.2) * 0.8, 0.09)), lambda: mix(swing_light(6, 1.1), (swing_light(1, 1.2) * 0.8, 0.08))], target=-21, gap=50, pj=0.05, prio=4, wet=0.04)
G("cleave", "barbarian", "Cleave / Concentrate / Berserk", "One wide, heavy arc with a ripping edge.", ["oga_swishes", "kenney_rpg", "synth"],
  [lambda: mix(swing_heavy(2, 0.62), (whoosh(0.45, 180, 900, 1.2) * 0.4, 0.0), (S(KR + "knifeSlice.ogg", pitch=0.7, gain=-14), 0.12))], target=-19, gap=70, prio=5, wet=0.06)
G("whirlwind", "barbarian", "Whirlwind", "A spinning storm of blade swishes rising in pitch.", ["oga_swishes", "synth"],
  [lambda: mix(*[(sw(1 + k % 13, 0.75 + k * 0.05) * (0.6 + 0.08 * k), k * 0.1) for k in range(6)], (whoosh(0.7, 300, 900, 0.8) * 0.4, 0.0))], target=-19, gap=250, max=1, prio=5, wet=0.06)
G("leap", "barbarian", "Leap / Leap Attack (take-off)", "Heavy cloth and air rushing upward.", ["kenney_rpg", "synth"],
  [lambda: mix(whoosh(0.45, 300, 1400, 1.0) * 0.7, S(OP + "inventory/cloth-heavy.wav", gain=-4))], target=-20, gap=200, max=1, prio=5)
G("land", "barbarian", "Landing / Ground Stomp / Hammer slam", "Ground slam: stone crunch, deep boom, debris.", ["kenney_impact (mining)", "oga_bfh (rock falling)", "synth"],
  [lambda: ground_slam(1.0), lambda: ground_slam(1.0)], target=-14, gap=120, max=2, prio=8, wet=0.15, t60=1.0)
G("quake", "barbarian", "Earthquake", "Long rolling rumble with rocks tumbling.", ["oga_bfh", "synth"],
  [lambda: mix(rumble(2.0, 130) * 0.9, (S(OB + "bfh1_rock_falling_05.ogg", gain=-4), 0.2), (S(OB + "bfh1_rock_falling_08.ogg", gain=-6), 0.9), (ground_slam(1.0) * 0.7, 0.0))], target=-14, gap=400, max=1, prio=7, wet=0.2, t60=1.4)
G("hammer", "barbarian", "Hammer of the Ancients", "A giant hammer coming down: a bell-like clang over a ground slam.", ["kenney_impact (bell, mining)", "synth"],
  [lambda: mix(swing_heavy(6, 0.55), (ground_slam(1.2), 0.22), (S(KI + "impactBell_heavy_004.ogg", pitch=0.6, gain=-6), 0.22))], target=-14, gap=200, max=1, prio=8, wet=0.2, t60=1.2)
G("howl", "barbarian", "Howl", "Wolf-like howl that sends monsters running.", ["oga_rpgpack (wolfman)", "oga_creature (howl)"],
  [lambda: mix(S(OP + "NPC/misc/wolfman.wav", pitch=0.85), (S(OC + "howl.ogg", pitch=0.8, gain=-6), 0.05))], target=-17, gap=400, max=1, prio=6, wet=0.25, t60=1.2)
G("taunt", "barbarian", "Taunt", "Low, provoking growl.", ["oga_creature (troll)"],
  [lambda: S(OC + "troll_02.ogg", pitch=0.85)], target=-18, gap=400, max=1, prio=6, wet=0.15)
G("battle_cry", "barbarian", "Battle Cry / War Shout (Berserker)", "Bestial roar that weakens the pack.", ["oga_rpgpack (giant/ogre)", "oga_creature (roar)"],
  [lambda: mix(S(OP + "NPC/giant/giant1.wav", pitch=0.95), (S(OC + "roar_02.ogg", pitch=0.8, gain=-8), 0.03))], target=-16, gap=400, max=1, prio=7, wet=0.25, t60=1.2)
G("war_horn", "barbarian", "Shout / Battle Orders / Battle Command", "A war horn blast: the classic rally call.", ["synth (horn)"],
  [lambda: horn(98, 1.1), lambda: mix(horn(98, 0.6), (horn(130.8, 0.9), 0.45))], target=-17, gap=400, max=1, prio=6, wet=0.3, t60=1.5)
G("war_cry", "barbarian", "War Cry", "Roar plus ground shock: the big warcry.", ["oga_creature (roar)", "kenney_impact", "synth"],
  [lambda: mix(S(OC + "roar_03.ogg", pitch=0.75), (ground_slam(0.8) * 0.8, 0.1))], target=-15, gap=400, max=1, prio=7, wet=0.25, t60=1.2)
G("find", "barbarian", "Find Potion / Find Item", "Rummaging a corpse: cloth, bones, a clink.", ["kenney_rpg", "oga_bfh"],
  [lambda: mix(S(KR + "cloth3.ogg"), (S(OB + "bfh1_wood_hit_02.ogg", pitch=1.3, gain=-8), 0.1), (S(KR + "handleCoins.ogg", gain=-10, dur=0.3), 0.2))], target=-21, gap=300, max=1, prio=4)
G("grim_ward", "barbarian", "Grim Ward", "Bone totem rattling with a ghostly breath.", ["oga_bfh (wood breaking)", "oga_ghost_breath"],
  [lambda: mix(S(OB + "bfh1_wood_breaking_02.ogg", pitch=1.3), (S("oga_ghostbreath.flac", dur=1.2, gain=-4), 0.05))], target=-18, gap=400, max=1, prio=5, wet=0.25)
G("iron_skin", "barbarian", "Iron Skin (Berserker)", "Plate armour hardening: heavy metal clank + chainmail.", ["kenney_impact (plate)", "oga_rpgpack (chainmail)"],
  [lambda: mix(S(KI + "impactPlate_heavy_000.ogg"), (S(OP + "inventory/chainmail1.wav", gain=-6), 0.05), (S(KI + "impactMetal_heavy_000.ogg", gain=-8, pitch=0.8), 0.12))], target=-17, gap=400, max=1, prio=6, wet=0.15)
G("wrath", "barbarian", "Unbridled Wrath (Berserker ultimate)", "A rage roar erupting into fire: the transformation moment.", ["oga_creature (roar)", "kenney_scifi", "synth"],
  [lambda: mix(S(OC + "roar_01.ogg", pitch=0.7), (S(OC + "roar_02.ogg", pitch=0.65, gain=-6), 0.15), (fire_whoosh(1.0, 200, 900) * 0.8, 0.1), (thump(45, 0.8, 0.4, 0.4), 0.0))], target=-14, gap=500, max=1, prio=8, wet=0.25, t60=1.4)
G("chains", "barbarian", "Chain Blades (Berserker ultimate)", "Heavy chains whipping around, blades singing.", ["oga_80rpg (chain)", "oga_swishes"],
  [lambda: mix(S(OR + "chain_03.ogg"), (sw(4, 0.8), 0.1), (S(OR + "chain_01.ogg", gain=-4), 0.3), (sw(8, 0.85), 0.35), (S(OR + "blade_02.ogg", gain=-6), 0.45))], target=-17, gap=200, max=1, prio=6, wet=0.1)

# ================================================================== AMAZON
G("magic_arrow", "amazon", "Magic Arrow / Guided Arrow", "Bowstring + a glassy magical shimmer trailing the arrow.", ["synth (pluck)", "kenney_impact (glass)"],
  [lambda: mix(bow(0, 104), (sprinkle(lambda: ice_tink(2.0) * 0.6, 4, 0.2), 0.03), (whoosh(0.3, 2500, 5000, 3) * 0.3, 0.02))], target=-20, gap=45, pj=0.05, prio=4, wet=0.1)
G("fire_arrow", "amazon", "Fire / Exploding / Immolation Arrow (shot)", "Bowstring + the hiss of a burning arrowhead.", ["synth", "oga_catching_fire"],
  [lambda: mix(bow(1), (fire_whoosh(0.35, 700, 1600) * 0.6, 0.02))], target=-19, gap=45, pj=0.05, prio=4)
G("cold_arrow", "amazon", "Cold / Ice / Freezing Arrow (shot)", "Bowstring + a frosty whistle.", ["synth", "kenney_impact (glass)"],
  [lambda: mix(bow(2), (frost_air(0.3) * 0.7, 0.02))], target=-19, gap=45, pj=0.05, prio=4)
G("multishot", "amazon", "Multiple Shot / Strafe", "Several strings released almost together: a volley.", ["synth (pluck)"],
  [lambda: mix(bow(0), (bow(1) * 0.7, 0.03), (bow(2) * 0.6, 0.06))], target=-19, gap=60, prio=4)
G("inner_sight", "amazon", "Inner Sight / Slow Missiles", "Low resonant bell swell: a calm, magical focus.", ["synth (bell)"],
  [lambda: mix(bell(146.8, 1.6, 0.5) * 0.7, (whoosh(0.8, 2000, 600, 2) * 0.2, 0.0))], target=-21, gap=400, max=1, prio=5, wet=0.35, t60=1.6)
G("decoy", "amazon", "Decoy / Valkyrie summon", "Puff of magic + armour settling (Valkyrie adds a short horn).", ["synth", "oga_rpgpack (armor-light)"],
  [lambda: mix(whoosh(0.4, 3000, 600, 1.5) * 0.5, (S(OP + "inventory/armor-light.wav", gain=-4), 0.25), (horn(146.8, 0.5, 0.05, 2200) * 0.35, 0.0))], target=-19, gap=400, max=1, prio=5, wet=0.25)
G("impale", "amazon", "Impale / Jab / Fend (impact)", "Spear punching deep: crunch + wet slice.", ["kenney_impact", "kenney_rpg"],
  [lambda: mix(flesh(2, 1), (S(KR + "knifeSlice.ogg", pitch=0.8, gain=-6), 0.02))], target=-16, gap=50, prio=6)

# ================================================================== MONSTERS
def die(src_voice, p, body="soft", g=0.0):
    b = {"soft": S(KI + "impactSoft_heavy_002.ogg", gain=-4), "bone": mix(S(OB + "bfh1_wood_breaking_01.ogg", pitch=1.2), (S(OB + "bfh1_wood_falling_01.ogg", pitch=1.3, gain=-4), 0.1)),
         "metal": S(OB + "bfh1_metal_falling_02.ogg", gain=-2), "wet": S(OR + "creature_slime_03.ogg", gain=-2)}[body]
    v = S(src_voice, pitch=p, gain=g) if src_voice else None
    return mix(v, (b, 0.08))
G("die_undead", "monster", "Death: Zombie, Tomb Mummy, Frozen Husk", "Throaty dying groan + body slump.", ["oga_creature (monster)", "kenney_impact"],
  [lambda: die(OC + "monster_01.ogg", 0.75), lambda: die(OC + "monster_05.ogg", 0.7), lambda: die(OR + "creature_die_01.ogg", 0.8)], target=-19, gap=60, max=3, pj=0.06, prio=5, wet=0.15)
G("die_skeleton", "monster", "Death: Skeleton Archer", "Bones clattering apart (no voice).", ["oga_bfh (wood breaking/falling)"],
  [lambda: die(None, 1, "bone"), lambda: mix(S(OB + "bfh1_wood_breaking_03.ogg", pitch=1.3), (S(OB + "bfh1_wood_falling_02.ogg", pitch=1.4, gain=-4), 0.1))], target=-19, gap=60, max=3, prio=5, wet=0.12)
G("die_small", "monster", "Death: Fallen, Flayer, Hell Imp", "High little shriek, cut short.", ["oga_creature (hurt/scream)"],
  [lambda: die(OC + "hurt_01.ogg", 1.25), lambda: die(OC + "hurt_03.ogg", 1.2), lambda: die(OC + "scream_02.ogg", 1.3, g=-2)], target=-20, gap=50, max=3, pj=0.08, prio=4, wet=0.1)
G("die_armored", "monster", "Death: Sand Raider, Doom Knight, Rime Revenant", "Armour crashing down + a grunt.", ["oga_bfh (metal falling)", "oga_creature (grunt)"],
  [lambda: die(OC + "grunt_02.ogg", 0.8, "metal"), lambda: die(OC + "grunt_04.ogg", 0.75, "metal")], target=-18, gap=60, max=3, prio=5, wet=0.15)
G("die_caster", "monster", "Death: Serpent Priest, Pit Conjurer, Rime Caller", "Moan as their magic fizzles out.", ["oga_rpgpack (shade)", "synth"],
  [lambda: mix(S(OP + "NPC/shade/shade3.wav", pitch=0.85), (whoosh(0.5, 2500, 400) * 0.3, 0.1)), lambda: mix(S(OP + "NPC/shade/shade7.wav", pitch=0.85), (whoosh(0.5, 2500, 400) * 0.3, 0.1))], target=-19, gap=60, max=3, prio=5, wet=0.2)
G("die_beast", "monster", "Death: Bog Lurker, Thorn Spitter", "Wet gurgling collapse.", ["oga_rpgpack (slime)", "oga_80rpg"],
  [lambda: die(OP + "NPC/slime/slime3.wav", 0.8, "wet"), lambda: die(OP + "NPC/slime/slime7.wav", 0.8, "wet")], target=-19, gap=60, max=3, prio=5, wet=0.12)
G("die_burst", "monster", "Death / explosion: Swamp Bloater, Burning Soul, Frost Wraith", "Wet pop or ghostly burst.", ["oga_80rpg (slime)", "kenney_scifi", "oga_ghost_breath"],
  [lambda: mix(S(OR + "creature_slime_02.ogg"), (S(KS + "explosionCrunch_002.ogg", gain=-8, lp=2500), 0.0)), lambda: mix(S("oga_ghostbreath.flac", dur=0.8, pitch=1.2), (S(KS + "explosionCrunch_004.ogg", gain=-8, lp=3000), 0.0))], target=-17, gap=60, max=3, prio=6, wet=0.15)
G("die_boss", "monster", "Death: level bosses and act bosses", "Huge dying roar + ground shake + long tail.", ["oga_creature (roar)", "synth"],
  [lambda: mix(S(OC + "roar_03.ogg", pitch=0.6), (S(OC + "roar_02.ogg", pitch=0.55, gain=-4), 0.25), (rumble(1.8, 140) * 0.6, 0.1), (thump(40, 0.9, 0.4, 0.3), 0.0))], target=-14, gap=500, max=1, prio=9, wet=0.3, t60=1.8)
G("boss_toll", "monster", "Boss appears / boss or unique killed / altar", "A deep church-bell toll: something important just happened.", ["kenney_impact (bell)", "oga_100 (gong)", "synth (bell)"],
  [lambda: mix(bell(73.4, 3.0, 0.6) * 0.8, (S(O1 + "gong_01.ogg", pitch=0.7, gain=-6), 0.0), (rumble(1.5, 100) * 0.3, 0.0))], target=-15, gap=800, max=1, prio=9, wet=0.35, t60=2.2)
G("boss_aggro", "monster", "Elite / boss notices you", "Short low roar.", ["oga_creature (roar)"],
  [lambda: S(OC + "roar_01.ogg", pitch=0.7), lambda: S(OR + "creature_roar_01.ogg", pitch=0.75)], target=-17, gap=1500, max=1, prio=7, wet=0.25)
G("enemy_arrow", "monster", "Enemy arrow", "Thinner bowstring than yours.", ["synth (pluck)"],
  [lambda: bow(1, 140) * 0.8], target=-24, gap=80, max=2, prio=3, wet=0.08)
G("enemy_magic", "monster", "Enemy spell bolt", "Dark whispery whoosh.", ["oga_rpgpack (magic)", "synth"],
  [lambda: mix(S(OP + "battle/magic1.wav", pitch=0.8, dur=0.5), (whoosh(0.4, 600, 1500) * 0.3, 0.0))], target=-22, gap=80, max=2, prio=3, wet=0.12)
G("boss_warn", "monster", "Boss slam wind-up", "Rumbling build-up: get out!", ["synth"],
  [lambda: mix(rumble(0.8, 120) * np.linspace(0.2, 1, int(0.8 * SR)), whoosh(0.8, 200, 900, 1.5) * 0.4)], target=-17, gap=300, max=1, prio=8, wet=0.15)
G("boss_nova", "monster", "Boss nova / shockwave", "Shockwave blast.", ["kenney_scifi", "synth"],
  [lambda: mix(S(KS + "lowFrequency_explosion_001.ogg", dur=1.0), (whoosh(0.5, 2000, 300) * 0.5, 0.0), (thump(45, 0.5, 0.4, 0.5), 0.0))], target=-15, gap=200, max=1, prio=8, wet=0.2)
G("explode", "monster", "Exploder pops next to you", "Wet / fiery explosion.", ["kenney_scifi"],
  [lambda: mix(S(KS + "explosionCrunch_001.ogg"), (thump(50, 0.4) * 0.6, 0.0))], target=-15, gap=100, max=2, prio=7, wet=0.15)
G("charge", "monster", "Charger rush", "Heavy stomping run + snort.", ["kenney_impact (footsteps)", "oga_creature"],
  [lambda: mix(S(KI + "footstep_concrete_000.ogg", pitch=0.6), (S(KI + "footstep_concrete_002.ogg", pitch=0.6), 0.15), (S(KI + "footstep_concrete_004.ogg", pitch=0.6), 0.3), (S(OC + "breath.ogg", pitch=0.7, gain=-6, dur=0.5), 0.0))], target=-18, gap=300, max=1, prio=6, wet=0.12)
G("summon", "monster", "Minions summoned", "Ghostly rising whoosh.", ["oga_ghost_breath", "synth"],
  [lambda: mix(S("oga_ghostbreath.flac", dur=1.0), (whoosh(0.8, 300, 1200) * 0.3, 0.0))], target=-19, gap=400, max=1, prio=6, wet=0.3)

# ================================================================== LOOT
def chime(f, d=1.0, b=0.8): return bell(f, d, b)
G("drop_normal", "loot", "Item drops (normal)", "Leather-and-wood thunk on stone.", ["kenney_rpg", "oga_80rpg"],
  [lambda: S(KR + "dropLeather.ogg"), lambda: S(OR + "item_wood_02.ogg", pitch=0.85)], target=-22, gap=60, max=2, prio=3)
G("drop_magic", "loot", "Magic item drops (blue)", "Thunk + a soft low chime.", ["kenney_rpg", "synth (bell)"],
  [lambda: mix(S(KR + "dropLeather.ogg"), (chime(392, 1.0, 0.5) * 0.35, 0.03))], target=-21, gap=80, max=2, prio=4, wet=0.2)
G("drop_rare", "loot", "Rare item drops (yellow)", "Thunk + a brighter two-note chime you notice over combat.", ["kenney_rpg", "synth (bell)"],
  [lambda: mix(S(KR + "dropLeather.ogg"), (chime(523.3, 1.3, 0.9) * 0.45, 0.03), (chime(784, 1.2, 0.9) * 0.35, 0.12))], target=-19, gap=120, max=2, prio=6, wet=0.25)
G("drop_potion", "loot", "Potion drops", "Glass bottle clinking on stone.", ["kenney_impact (glass)"],
  [lambda: S(KI + "impactGlass_light_001.ogg", pitch=0.9), lambda: S(KI + "impactGlass_light_003.ogg", pitch=0.9)], target=-24, gap=60, max=2, prio=2)
G("artifact", "loot", "Artifact found / altar", "Deep bell + shimmering after-ring: the jackpot sound.", ["synth (bell)", "kenney_impact (bell)", "kenney_impact (glass)"],
  [lambda: mix(bell(130.8, 2.6, 0.8) * 0.8, (bell(196, 2.4, 0.9) * 0.5, 0.15), (bell(261.6, 2.2, 1.0) * 0.4, 0.3), (sprinkle(lambda: ice_tink(2.2) * 0.4, 8, 0.8), 0.3), (S(KI + "impactBell_heavy_001.ogg", pitch=0.5, gain=-8), 0.0))], target=-16, gap=500, max=1, prio=9, wet=0.35, t60=2.0)
G("gold", "loot", "Gold picked up / shop money", "Handful of coins.", ["kenney_rpg (handleCoins)", "oga_80rpg (item_coins)"],
  [lambda: S(KR + "handleCoins.ogg", dur=0.45), lambda: S(KR + "handleCoins2.ogg", dur=0.45), lambda: S(OR + "item_coins_01.ogg")], target=-21, gap=60, max=2, pj=0.06, prio=4)
G("pickup", "loot", "Item picked up (gear)", "Leather strap + metal clasp into the bag.", ["kenney_rpg"],
  [lambda: S(KR + "handleSmallLeather.ogg"), lambda: S(KR + "handleSmallLeather2.ogg"), lambda: mix(S(KR + "beltHandle1.ogg"), (S(KR + "metalClick.ogg", gain=-10), 0.05))], target=-22, gap=60, max=2, prio=4)
G("pickup_jewel", "loot", "Ring / amulet picked up", "Small gem clicks.", ["oga_80rpg (item_gem)"],
  [lambda: S(OR + "item_gem_01.ogg"), lambda: S(OR + "item_gem_03.ogg")], target=-22, gap=60, max=2, prio=4)
G("pickup_potion", "loot", "Potion picked up", "Bottle into the belt.", ["oga_rpgpack (bottle)"],
  [lambda: S(OP + "inventory/bottle.wav")], target=-22, gap=60, max=2, prio=4)
G("equip", "loot", "Equip / swap gear", "Armour buckled on, chainmail settling.", ["oga_rpgpack (chainmail, armor-light)"],
  [lambda: S(OP + "inventory/chainmail1.wav"), lambda: S(OP + "inventory/armor-light.wav"), lambda: S(OP + "inventory/chainmail2.wav")], target=-21, gap=60, max=2, prio=4)
G("equip_weapon", "loot", "Weapon swap", "Steel drawn from a scabbard.", ["oga_rpgpack (sword-unsheathe)"],
  [lambda: S(OP + "battle/sword-unsheathe.wav"), lambda: S(OP + "battle/sword-unsheathe3.wav")], target=-20, gap=80, max=1, prio=4)
G("stash", "loot", "Stash / bag shuffle", "Soft leather and wood: moving things around.", ["kenney_rpg"],
  [lambda: S(KR + "bookPlace1.ogg", pitch=0.9), lambda: S(KR + "bookPlace2.ogg", pitch=0.9)], target=-25, gap=60, max=2, prio=2)
G("potion", "loot", "Drink potion", "Cork pop + glugging gulp.", ["oga_rpgpack (bubble)", "synth"],
  [lambda: mix(thump(400, 0.05, 0.6, 1.0) * 0.4, (S(OP + "inventory/bubble.wav"), 0.05)), lambda: mix(thump(420, 0.05, 0.6, 1.0) * 0.4, (S(OP + "inventory/bubble2.wav"), 0.05))], target=-20, gap=150, max=1, prio=6)
G("craft", "loot", "Craft at the anvil", "Hammer on anvil, ringing steel.", ["kenney_impact (metal)", "oga_rpgpack (metal-ringing)"],
  [lambda: mix(S(KI + "impactMetal_heavy_000.ogg"), (S(OP + "inventory/metal-ringing.wav", gain=-6), 0.0), (S(KI + "impactMetal_heavy_002.ogg", gain=-4), 0.35))], target=-17, gap=300, max=1, prio=6, wet=0.15)
G("levelup", "loot", "Level up", "Grim, triumphant: a low bell chord blooming with a bright ring on top.", ["synth (bells)", "kenney_impact (bell)"],
  [lambda: mix(bell(98, 3.0, 0.7) * 0.8, (bell(146.8, 2.8, 0.8) * 0.6, 0.12), (bell(196, 2.6, 0.9) * 0.5, 0.24), (bell(293.7, 2.4, 1.0) * 0.4, 0.36), (S(KI + "impactBell_heavy_004.ogg", pitch=0.75, gain=-8), 0.0), (rumble(1.2, 120) * 0.25, 0.0))],
  target=-15, gap=1000, max=1, prio=10, wet=0.35, t60=2.2)
G("learn", "loot", "Skill point / modifier learned", "Page turn + a single low bell.", ["kenney_rpg (bookFlip)", "synth (bell)"],
  [lambda: mix(S(KR + "bookFlip2.ogg"), (bell(261.6, 1.2, 0.7) * 0.4, 0.08))], target=-20, gap=150, max=1, prio=5, wet=0.2)
G("respec", "loot", "Respec / unlearn (gold)", "Book closing + coins.", ["kenney_rpg"],
  [lambda: mix(S(KR + "bookClose.ogg"), (S(KR + "handleCoins2.ogg", gain=-4, dur=0.4), 0.1))], target=-21, gap=150, max=1, prio=4)

# ================================================================== WORLD / UI
G("stairs", "world", "Stairs / enter a new level", "Footsteps on stone + a heavy stone grind.", ["kenney_impact (footsteps)", "oga_80rpg (stones)"],
  [lambda: mix(S(KI + "footstep_concrete_001.ogg"), (S(KI + "footstep_concrete_003.ogg"), 0.25), (S(OR + "stones_03.ogg", gain=-6, lp=2500), 0.1))], target=-21, gap=500, max=1, prio=5, wet=0.2)
G("portal", "world", "Town portal opens / walk through a portal / back to town", "Rising magical whoosh with a shimmering ring.", ["synth", "kenney_impact (glass)"],
  [lambda: mix(whoosh(0.9, 300, 2500, 1.0) * 0.7, (bell(220, 1.4, 0.8) * 0.3, 0.3), (sprinkle(lambda: ice_tink(1.8) * 0.4, 6, 0.7), 0.2))], target=-19, gap=500, max=1, prio=6, wet=0.3, t60=1.4)
G("recall", "world", "Town portal cast (recall starting)", "Low hum gathering.", ["oga_energy_drain"],
  [lambda: S("oga_qubodup-PowerDrain.ogg", dur=0.9, rev=True, pitch=0.8)], target=-21, gap=500, max=1, prio=5, wet=0.2)
G("click", "ui", "UI tap / menu", "Soft woody tick (not a digital beep).", ["kenney_impact (wood)"],
  [lambda: S(KI + "impactWood_light_001.ogg", pitch=1.4, dur=0.08, lp=4000), lambda: S(KI + "impactWood_light_003.ogg", pitch=1.4, dur=0.08, lp=4000)], target=-27, gap=40, max=2, pj=0.03, prio=2, wet=0.0)

"""(old sound name, context) -> sound group. Context parts come from Game.sfxCtx / Game.snd() (skill id, weapon kind,
monster species|rank, item quality...). Keys: "name@part", "*@part" (any non-system sound of that skill), "name"."""
R = {}
def r(key, gid): R[key] = gid
SYSTEM = ["hit", "crit", "miss", "whiff", "hurt", "death", "heartbeat", "nomana", "drop", "pickup", "gold", "equip", "potion", "levelup",
          "learn", "click", "stairs", "artifact", "boss", "boss_aggro", "die_zombie", "die_fallen"]

# --- plain fallbacks (one per old sound name)
for k, g in {"swing": "swing_light", "hit": "hit_blade", "crit": "crit", "miss": "miss", "whiff": "dodge", "hurt": "hurt", "death": "death",
             "heartbeat": "heartbeat", "nomana": "no_resource", "die_zombie": "die_undead", "die_fallen": "die_small", "drop": "drop_normal",
             "gold": "gold", "pickup": "pickup", "equip": "equip", "potion": "potion", "levelup": "levelup", "learn": "learn", "leap": "leap",
             "land": "land", "howl": "howl", "shout": "war_horn", "boss": "boss_toll", "boss_aggro": "boss_aggro", "stairs": "stairs", "click": "click",
             "shoot": "bow", "bolt": "enemy_magic", "explode": "explode", "nova_warn": "boss_warn", "nova": "boss_nova", "charge": "charge",
             "summon": "summon", "artifact": "artifact", "poison": "poison", "chill": "chill_hit"}.items():
    r(k, g)
# --- weapons
for w in ("sword", "knife", "wand"): r(f"swing@{w}", "swing_light"); r(f"hit@{w}", "hit_blade")
for w in ("axe",): r(f"swing@{w}", "swing_heavy"); r(f"hit@{w}", "hit_blade")
for w in ("mace", "staff", "orb", "fist"): r(f"swing@{w}", "swing_heavy"); r(f"hit@{w}", "hit_blunt")
r("swing@spear", "thrust"); r("hit@spear", "hit_pierce"); r("hit@bow", "hit_pierce"); r("swing@throw", "throw")
r("shoot@player", "bow"); r("shoot@enemy", "enemy_arrow"); r("bolt@enemy", "enemy_magic")
# --- monsters (die_zombie / die_fallen @ species, then @rank)
SPECIES = {"zombie": "die_undead", "mummy": "die_undead", "skeleton": "die_skeleton", "fallen": "die_small", "flayer": "die_small", "imp": "die_small",
           "raider": "die_armored", "knight": "die_armored", "priest": "die_caster", "conjurer": "die_caster", "lurker": "die_beast", "spitter": "die_beast",
           "bloater": "die_burst", "soul": "die_burst", "boss": "die_boss", "boss2": "die_boss", "boss3": "die_boss", "boss4": "die_boss",
           "lich": "die_boss", "sekhet": "die_boss", "mire": "die_boss", "malakar": "die_boss"}
for sp, g in SPECIES.items():
    r(f"die_zombie@{sp}", g); r(f"die_fallen@{sp}", g)
for rk in ("boss", "final"): r(f"die_zombie@{rk}", "die_boss"); r(f"die_fallen@{rk}", "die_boss")
# --- loot / world / ui
r("drop@magic", "drop_magic"); r("drop@rare", "drop_rare"); r("drop@potion", "drop_potion"); r("drop@normal", "drop_normal")
r("pickup@potion", "pickup_potion"); r("pickup@ring", "pickup_jewel"); r("pickup@amulet", "pickup_jewel")
r("gold@craft", "craft"); r("gold@respec", "respec")
r("equip@swap", "equip_weapon"); r("equip@stash", "stash"); r("equip@bag", "stash")
r("artifact@altar", "artifact"); r("boss@altar", "boss_toll")
r("stairs@town", "portal"); r("stairs@portal", "portal"); r("stairs@portal_open", "portal"); r("shout@recall", "recall")

# --- skills: "*@skill" = every non-system sound that skill makes; "name@skill" for a specific moment
def sk(ids, g, name="*"):
    for i in ids.split():
        r(f"{name}@{i}", g)
# Barbarian (classic D2 tree)
sk("double_swing frenzy bzk_frenzy", "frenzy", "swing")
sk("concentrate berserk bzk_cleave", "cleave", "swing")
sk("whirlwind bzk_whirlwind", "whirlwind", "swing")
sk("bash stun bzk_bash", "bash_hit", "hit")
sk("leap leap_attack bzk_leap", "leap", "leap"); sk("leap leap_attack bzk_leap bzk_stomp", "land", "land")
sk("double_throw", "throw", "swing")
sk("howl", "howl"); sk("taunt", "taunt"); sk("battle_cry bzk_war_shout", "battle_cry"); sk("shout battle_orders battle_command", "war_horn")
sk("war_cry", "war_cry"); sk("find_potion find_item", "find"); sk("grim_ward", "grim_ward")
# Berserker
sk("bzk_hammer", "swing_heavy", "swing"); sk("bzk_hammer", "hammer", "land"); sk("bzk_quake", "quake", "land")
sk("bzk_iron_skin", "iron_skin"); sk("bzk_wrath", "wrath"); sk("bzk_chains", "chains", "swing")
# Amazon
sk("magic_arrow guided_arrow", "magic_arrow", "shoot"); sk("fire_arrow exploding_arrow immolation_arrow", "fire_arrow", "shoot")
sk("cold_arrow ice_arrow freezing_arrow", "cold_arrow", "shoot"); sk("multiple_shot", "multishot", "shoot"); sk("strafe", "bow", "shoot")
sk("exploding_arrow immolation_arrow", "fire_burst", "nova"); sk("freezing_arrow", "frost_nova", "chill")
sk("cold_arrow ice_arrow freezing_arrow", "ice_shatter", "hit")
sk("inner_sight slow_missiles", "inner_sight"); sk("decoy valkyrie", "decoy")
sk("jab fend impale power_strike charged_strike lightning_strike", "thrust", "swing")
sk("jab fend impale", "impale", "hit"); sk("power_strike", "bolt_crack", "hit"); sk("lightning_strike", "chain", "hit")
sk("charged_strike lightning_bolt", "bolt_crack", "bolt"); sk("lightning_fury", "chain", "bolt")
sk("poison_javelin plague_javelin lightning_bolt lightning_fury", "throw", "swing"); sk("poison_javelin plague_javelin", "poison", "poison")
# Sorceress
sk("fire_bolt wiz_ember_bolt", "fire_bolt"); sk("fire_ball", "fire_ball"); sk("inferno blaze fire_wall wiz_rain", "fire_wall")
sk("hydra", "hydra"); sk("enchant", "enchant"); sk("wiz_familiar", "familiar")
sk("ice_bolt ice_blast wiz_frost_bolt", "ice_bolt"); sk("glacial_spike", "glacial"); sk("frost_nova wiz_ice_wall", "frost_nova")
sk("blizzard wiz_hail frozen_orb wiz_frost_orb", "blizzard"); sk("frozen_armor shiver_armor chilling_armor", "ice_armor")
sk("charged_bolt wiz_spark", "zap"); sk("static_field nova", "static"); sk("lightning", "bolt_crack"); sk("chain_lightning wiz_chain", "chain")
sk("teleport", "teleport"); sk("thunder_storm wiz_storm", "thunder"); sk("energy_shield wiz_ward", "ward"); sk("telekinesis", "telekinesis")
# spell objects still flying / ticking (Game.sfxCtx = "spell:<kind or missile id>")
for k, g in {"meteor": "meteor", "blizzard": "blizzard", "hydra": "fire_bolt", "wall": "fire_wall", "cone": "frost_nova", "blink": "teleport",
             "wizorb": "blizzard", "stormfield": "thunder", "strike": "thunder", "thunder_storm": "thunder", "wiz_storm": "thunder",
             "fire_ball": "fire_burst", "fire_bolt": "fire_burst", "wiz_ember_bolt": "fire_burst", "ice_bolt": "ice_shatter", "ice_blast": "ice_shatter",
             "wiz_frost_bolt": "ice_shatter", "glacial_spike": "glacial", "charged_bolt": "zap", "wiz_spark": "zap"}.items():
    r(f"*@spell:{k}", g)
# --- new v2-only moments (the v1 synth ignores these names)
r("meteor_fall", "meteor_fall")
r("spellhit", "ice_shatter")
for k in "fire_bolt wiz_ember_bolt blaze wiz_familiar".split(): r(f"spellhit@spell:{k}", "fire_hit")
for k in "fire_ball".split(): r(f"spellhit@spell:{k}", "fire_burst")
for k in "ice_bolt ice_blast wiz_frost_bolt frost_nova blizzard frozen_orb chilling_armor glacial_spike".split(): r(f"spellhit@spell:{k}", "ice_shatter")
for k in "charged_bolt wiz_spark".split(): r(f"spellhit@spell:{k}", "zap")
r("spellhit@spell:telekinesis", "telekinesis")
r("*@spell:meteor", "meteor")
SYSTEM.append("spellhit")
r("spellhit@spell:hydra", "fire_hit")
sk("lightning_strike", "zap", "bolt")
r("bolt", "zap")  # enemy bolts carry the "enemy" context, so a bare "bolt" is always a player's lightning

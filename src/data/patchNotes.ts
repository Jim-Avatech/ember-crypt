/**
 * Patch notes shown in Settings → 📜 Patch notes, newest first. Every release adds one entry at the TOP of this list
 * (a few very short bullets). The game's version label is read from the first entry.
 */
export interface PatchNote {
  version: string;
  /** the day it shipped, "YYYY-MM-DD" in America/Denver. Every new entry needs one (the Settings → About bars show it). */
  date: string;
  title: string;
  notes: string[];
}

export const PATCH_NOTES: PatchNote[] = [
  {
    version: "1.77",
    date: "2026-12-31",
    title: "Wildlance: Eviscerate",
    notes: [
      "New 4th Wildlance Combat skill, Eviscerate (level 6, 40 Surge): she zips from enemy to enemy across the screen, cuts each one for 340% weapon damage (+63% per rank), then dashes back to where she started. The camera stays put while she zips.",
      "She only goes for enemies she can see: never through walls or around corners. You can't be hit while she zips.",
      "Bloodrush spends the whole Surge bar for up to 10 cuts, charged like Skybreak and Mega Slam. Twin Cuts hits each enemy twice; Shadow Step reaches further for 2 more cuts.",
      "Built for spread-out packs. Mega Slam still rules tight packs, and Skybreak still rules bosses.",
      "Brann's workshop panel no longer covers your stash.",
    ],
  },
  {
    version: "1.76",
    date: "2026-12-31",
    title: "Chunkier Wildlance slams",
    notes: [
      "Wildlance Spearfall hits much harder: 210% weapon damage at rank 1, +35% per rank (was 130% +22%).",
      "Skybreak and Mega Slam are now charged slams: the fuller the Surge bar you pour in, the more each Surge is worth. A full 150 bar now hits for ×6.84 (was ×3.75) and 120 for ×4.8 (was ×3). Spending 40 is unchanged.",
      "Berserker Hammer of the Ancients hits a little harder: 250% weapon damage at rank 1, +61% per rank (was 220% +56%).",
      "Splitting Lance and Whirlwind are unchanged.",
    ],
  },
  {
    version: "1.75",
    date: "2026-12-30",
    title: "Ranged attacks only aim at enemies in sight",
    notes: [
      "Bows, throwing weapons and projectile spells no longer aim at enemies around a corner or behind a wall, where the shot would just hit the wall. They aim at the nearest enemy the shot can actually reach, and if none is in sight they fire the way you face.",
    ],
  },
  {
    version: "1.74",
    date: "2026-12-20",
    title: "Torment difficulty, the Pit, and gems with sockets",
    notes: [
      "Difficulty: a button in Ember Camp (under the minimap) lets you pick Normal or Torment I to VIII for the acts and the Sanctum. Higher torments make monsters tougher and give more XP, gold, magic find and better item levels. The Pit ignores this setting, because pit levels are their own ladder.",
      "The Endless Tower is now the Pit. Its gate in camp opens a level picker. Each pit level is one run of 3 floors: beat the boss at the bottom, take the portal back to camp, and the next pit level unlocks. You can start any unlocked level you have opened. The Pit is no longer in the waypoint list.",
      "The Pit gets harder faster, from monster life and from monsters hitting harder, and its final boss hits harder still. In the Pit, items only drop from the final boss, which drops the whole run's haul, so runs play faster. Gold, potions and crafting materials still drop along the way.",
      "Gems and sockets: gems drop from monsters and fly to you like crafting materials. Brann adds sockets to items (gold), puts gems in for free, takes gems out for gold, and combines 3 gems of one kind and quality into 1 of the next. Some dropped items come with sockets. A gem's bonus depends on the item: weapons, armor, or jewelry and small armor pieces.",
      "Old saves: your best tower floor carries over, so every pit level you had reached is open. Items, materials and progress are kept.",
    ],
  },
  {
    version: "1.73",
    date: "2026-12-18",
    title: "All crafting unified at Brann + live possible rolls",
    notes: [
      "All crafting now lives with Brann the Runesmith in camp — the separate Horadric Cube station is gone. Open Brann, pick any worn or backpack item, and choose Add Affix, Temper, Enchant or Masterwork in one workshop.",
      "New live Possible Rolls view: right inside Add Affix, Temper and Enchant, tap See possible rolls to see every affix and value range that can roll on that item, with already-covered lines muted.",
      "Cinder Shards, Soulglass and Pyre Cores still drop as auto-pickup motes and stay shared across all your heroes. Your saves and existing crafted gear are safe.",
    ],
  },
  {
    version: "1.72",
    date: "2026-12-18",
    title: "Cube Enchant unlocked",
    notes: [
      "Horadric Cube: Enchant can now roll any affix that fits the item, not just one from the same category. Pick any line to enchant.",
      "The chosen line still locks: once you enchant a line, only that line can be enchanted again on that item. Keep or revert, 3 enchants per item and the costs are unchanged.",
      "Temper, Masterwork and Brann are unchanged.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.71",
    date: "2026-12-14",
    title: "The Horadric Cube",
    notes: [
      "New in Ember Camp: the Horadric Cube, just east of the stash chest. Walk up and tap it to work on your gear.",
      "Temper adds a line from a category you pick: Offensive, Defensive or Utility. The Cube picks the line. 2 per item, on top of the 4 affixes.",
      "Enchant rerolls one line inside its category. Keep the new line or revert. 3 per item, and the first enchant locks that line.",
      "Masterwork raises every number on an item's lines by 4% per rank, up to rank 5. Ranks 3 to 5 can fail.",
      "Three new materials drop as glowing motes: Cinder Shards, Soulglass and Pyre Cores. Walk near one and it flies into the Cube. No backpack space, shared by all your heroes, never lost.",
      "Pyre Cores come from Endless Tower floor bosses (better odds higher up) and Act V bosses. Beating a new best tower floor's boss always drops one.",
      "Brann is unchanged. Your saves are safe.",
    ],
  },
  {
    version: "1.70",
    date: "2026-12-11",
    title: "Berserker builds rebalanced",
    notes: [
      "Berserker builds are now evened out. Bash/Hammer, Cleave/Whirlwind and Frenzy builds are all viable. Frenzy and Leap Attack are unchanged.",
      "Bash, Hammer of the Ancients, Cleave and Whirlwind hit much harder. Bash builds Fury twice as fast per hit, and Hammer's hit area is a little wider.",
      "Whirlwind now spins toward the nearest enemy (within 7 tiles) when you aren't steering. Steer with the stick to go your own way.",
      "Earthquake and Chain Blades no longer speed up with attack speed. Earthquake pulses once a second, and Chain Blades spin for 3 seconds (was 2).",
      "Earthbreaker, Rage and Wrath of the Berserker are tuned down a little to match.",
      "Patch note fix: the Wildlance's 1.69 note now says Jab's Flurry.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.69",
    date: "2026-12-09",
    title: "Wildlance builds evened out",
    notes: [
      "Spearfield now moves with you, reaches 4 tiles (was 3), and you can have 2 up at once. Each pulse hits much harder: 170% of a weapon hit, +3% per rank.",
      "Resonant Nova and Mega Slam hit much harder: 220% weapon damage, +45% per rank (was 70%, +12%).",
      "Sweeping Arc hits much harder: +90% damage, +20% per rank (was +10%, +8%).",
      "Jab's Flurry stabs are a bit weaker: 42%, +1% per rank, up to 55% (was 50%, +1.5%, up to 75%).",
      "Tempest of Spears is weaker: 32% weapon damage per spear, +5% per rank (was 45%, +7%). One cast no longer wipes a whole pack.",
      "Throwing builds are unchanged. Your saves are safe.",
    ],
  },
  {
    version: "1.68",
    date: "2026-12-09",
    title: "Shields are worth carrying",
    notes: [
      "Javelin: now made for one hand. It attacks faster (0.45 s, was 0.54) and hits harder (×1.25, was ×1.05). The Wildlance's throws hit 10% harder with one.",
      "Elemental Ward with a shield: 50% more defense from Ward, plus 5% attack speed.",
      "New for every class, Steady: with a shield, charging monsters can't shove you, and chill wears off twice as fast.",
      "Small hits (under 10% of your life) no longer shake the screen or flash it red. Big hits still do.",
      "Splinter now makes 3 shards instead of 2, but the shards don't build Surge.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.67",
    date: "2026-12-09",
    title: "Two Wildlance fixes",
    notes: [
      "Spearfield and Fallout were hitting harder than their text says. They now match it.",
      "Spearfield: each pulse is now the listed % of a weapon hit (it was a full hit plus that %), and a new field replaces the old one instead of stacking.",
      "Fallout: the listed % per second is now per second (it was dealing that much twice a second).",
      "Nothing else changes, and your saves are safe.",
    ],
  },
  {
    version: "1.66",
    date: "2026-12-09",
    title: "One look for every screen",
    notes: [
      "Character, Skills, Waypoint, hero select, item cards and the other pop-ups now share the gold-trimmed look from the shop and Settings.",
      "Tabs all look the same now, and so do the buttons: the blue Waypoint and Classic buttons are gold.",
      "Skills text is a little larger so it reads more easily.",
      "The Town, Char, Bag and Skills menu buttons are trimmed in gold. The round attack, skill and potion buttons are unchanged.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.65",
    date: "2026-12-08",
    title: "Cleaner shop, stash and inventory",
    notes: [
      "Hilde's shop, the town stash, your Inventory and Brann's page now share the new gold-trimmed look from Settings.",
      "Stash: Deposit, Take all and the sort buttons moved into a column on the right. Sort stash and Sort backpack are now clearly labelled.",
      "Shop: your gold shows as one total. Buy back sits in the right column, with a folded How trading works.",
      "Backpack squares are a little smaller (about 9%) so everything fits on one screen.",
      "Tap an item and its card opens in the right column, as before. Weapon sets I | II still sit on the Inventory and Brann headers.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.64",
    date: "2026-12-08",
    title: "Settings, cleaned up",
    notes: [
      "Settings has a new look: a tab list on the left (Game, Sound & Screen, Saves, Heroes & Season, Play Stats, About, Danger Zone) and the options on the right. Every option still works.",
      "Switches are now ON / OFF levers, and the tap-to-step settings show their steps.",
      "Danger Zone holds reset, Repair & reload and the stats wipes. Each one asks first in a red box.",
      "Patch notes are now a list of bars, each with its version and date. The newest one is open, tap another to read it.",
      "The duplicate Item Guide, Artifacts, Report and Dashboard buttons are gone. The tabs at the top and ✉ are unchanged.",
      "How to play now describes the Wizard, the Berserker and the Wildlance.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.63",
    date: "2026-12-07",
    title: "Season 2",
    notes: [
      "Season 2 starts. New heroes are the Wizard, the Berserker or the Wildlance.",
      "The game as it was is kept as Classic (Season 1), with all six classes. Tap Classic on the hero screen, next to Dashboard. Classic won't get new updates.",
      "Your Wizard, Berserker and Wildlance heroes and your stash chest were copied into Season 2. From now on each season has its own heroes and its own stash. Your Barbarian, Amazon and Sorceress heroes are in Classic, untouched.",
      "+Skills on new items are now +Basic, +Combat, +Utility or +Ultimate Skills. They raise your skills of that tier, whatever your class. Old +skill lines for the Barbarian, Amazon or Sorceress, and mana leech, show in grey with (no effect).",
      "Bows and arrows no longer drop or sell in Season 2.",
      "Life leech works less on champions, uniques and bosses (they live much longer since v1.55). Normal monsters are unchanged.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.62",
    date: "2026-12-07",
    title: "Hilde's second tab, wider Piercing",
    notes: [
      "Hilde has two tabs now, Gear and Magic, on a rail down the left like the town stash. Gear holds plain bases, with one for every slot. The Magic tab is its own grid, so she carries 5 to 8 magic pieces (was 2 to 4), and they still reroll on every town visit and when you reach a new act.",
      "Wildlance Piercing: the spear's hit lane is wider (about 0.52 to 0.72 tiles for a zombie), so enemies just beside the line get hit too. The text now gives the real count: up to 4 enemies at rank 1.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.61",
    date: "2026-12-07",
    title: "Lunge lands, Heavy Skewer, Hilde's stock",
    notes: [
      "Wildlance Lunge: the first jab now connects the moment she arrives, so it hits a target that is running away. The next two jabs are normal swings and can still miss a runner. Lunge also reaches further with every rank (+0.25 tiles per rank, up to 5).",
      "Modifier ranks: the second point did add a little, but the text rounded it away, so it looked like nothing. Small gains now show to two decimals (3 to 3.25 tiles, 0.8 to 0.82s), and a modifier that is flat at the next rank says so.",
      "Skewer Throw: Return Strike is gone, along with its flight back. The new Heavy Skewer is one heavier hit (+45% damage, +2% per rank, up to +70%, more knockback). Points you put in Return Strike moved to it.",
      "Hilde always has a plain base for every slot, ring and amulet included, and your class's own weapons. Her magic pieces reroll every time you come back to camp and when you reach a new act.",
      "Your saves are safe.",
    ],
  },
  {
    version: "1.60",
    date: "2026-12-06",
    title: "Glaive and Halberd art",
    notes: [
      "The Glaive and the Halberd have their own looks now: the Glaive is a long curved naginata, and the Halberd is a heavy war-halberd with a broader axe. They no longer share the pike's art.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.59",
    date: "2026-12-06",
    title: "Wildlance AoE trim, shorter skill names on the buttons",
    notes: [
      "The Wildlance's pack skills (Sweep, Resonant Nova and Tempest) hit champions, uniques and bosses a little less hard, so a group of three champions takes about two and a half seconds. Trash still melts in about a second.",
      "Long skill names on the three skill buttons are shortened so they fit (Tempest of Spears is Tempest, Hammer of the Ancients is Hammer, and so on). The full name is still in the tooltip and the skill tree.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.58",
    date: "2026-12-06",
    title: "New class: the Wildlance",
    notes: [
      "The Wildlance is a new spear fighter, apart from the Amazon (the Amazon is unchanged). Basic attacks build teal Surge when they hit (the ring around her); Combat skills spend 40.",
      "Spend-all: Skybreak, Mega Slam, Overcharge and Overflow pour your WHOLE Surge bar into one blow. 40 hits normally, 80 twice as hard, a full 150 almost four times.",
      "Tap the gem where the mana button sits to switch element: Fire burns, Lightning shocks and arcs, Frost chills and freezes, Poison stacks. Lightning opens at 6, Frost at 12, Poison at 18.",
      "3 Basic, 3 Combat, 3 Utility and 3 Ultimate skills, each with modifiers. The Ultimates share one 6.5 s cooldown.",
      "New polearms for her: the Glaive and the Halberd (they borrow the pike's look for now). She also uses spears and javelins with a shield.",
      "No mana for her: no mana potions, mana leech or mana prompts. Your other heroes and saves are untouched.",
    ],
  },
  {
    version: "1.57",
    date: "2026-12-06",
    title: "Chargers no longer telegraph",
    notes: [
      "Charging monsters no longer rear up, flash a red !, or mark the floor before they rush you. They charge the way they did before, the moment they commit. People learn how they work.",
      "A charge still hits as hard as a normal swing, and nothing can start a charge in the first moments after you enter a floor.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.56",
    date: "2026-12-06",
    title: "Chargers telegraph before they rush you",
    notes: [
      "Charging monsters now rear up, flash a red !, and mark the spot you were standing on, then rush that spot. You have a short moment to step aside. This includes bosses that charge.",
      "A charge still hits as hard as a normal swing, and nothing can start a charge in the first moments after you enter a floor.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.55",
    date: "2026-12-06",
    title: "Tougher fights, fairer hits: no more one-shots",
    notes: [
      "Monsters always land their hits now, but each hit is smaller. Defense no longer makes enemies miss. It soaks up part of the physical damage of every hit that lands (more of it from weaker enemies, never more than 75%, each point helping a little less). Your Character sheet shows how much your defense absorbs, and the Item Guide explains it. Resistances still handle fire, cold, lightning and poison.",
      "Hits grow with depth much more slowly, so a hit no longer jumps far past your life. Charging monsters hit no harder than their normal swing and can't start a charge in the first moments after you enter a floor. Exploding monsters and boss bolt fans hit softer. In the Endless Tower hits stop growing after floor 23, and monsters keep getting more life instead.",
      "Champions, uniques and bosses are real fights: much more life, a bit softer hits, more XP, better drops, and more champion packs on every floor. Plain monsters still die in about a second.",
      "Berserker: Savage Frenzy now adds much more damage per stack, and Hammer of the Ancients deals triple damage to champions, uniques and bosses. Wide Frenzy is still the fastest way through plain packs; the single-target picks are now clearly faster against elites and bosses. Taunt no longer lowers attack rating (monsters don't miss).",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.54",
    date: "2026-12-06",
    title: "Better caster gear, and no more tiny rolls on high-level items",
    notes: [
      "Staves, wands and orbs no longer roll Strength or Dexterity. They roll caster stats instead: Faster Cast Rate, + Mana (Arcane for the Wizard) and a new % Spell Damage, which makes every spell hit harder. This covers drops, Hilde's shop and Brann's crafting.",
      "High-level items stop rolling tiny numbers. A low tier now fades out as the item level climbs: it is at full chance until the item is 10 levels above it, fades in a straight line, and is gone 25 levels above. An item level 112 piece rolls +10 to +15 Strength, not +1. This is for the flat numbers (Strength, Dexterity, Vitality, Energy, Life, Mana, Defense, Attack Rating, +min/+max damage). +skills, life and mana steal, and the percent stats are unchanged.",
      "Only new items roll differently. Items you already have keep exactly what they rolled, and your saves are untouched. The Item Guide explains the fade.",
    ],
  },
  {
    version: "1.53",
    date: "2026-12-06",
    title: "Fix: the hero can no longer get stuck running",
    notes: [
      "Fixed the joystick sticking on one direction after the phone drops a touch (a system swipe, a notification, or switching apps while your thumb is down). The joystick now lets go on its own.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.52",
    date: "2026-12-06",
    title: "Town stash tabs, and Sort buttons for your stash and backpack",
    notes: [
      "The town stash now has tabs down its left side, and every hero shares them. You start with 3 tabs. More open when your highest hero reaches level 20, 30, 40, 50, 60, 70 and 80, up to 10 tabs. Tap a locked tab to see its level.",
      "Everything you already keep in the stash is on tab 1. Nothing moved or got lost.",
      "New Sort buttons on the town stash (sorts the open tab) and on your backpack. Sort packs the biggest items into the top-left, keeps similar gear together and stacks potions, so you get the most free space. It never loses or duplicates an item.",
      "Your saves are converted automatically the first time you open the game.",
    ],
  },
  {
    version: "1.51",
    date: "2026-12-06",
    title: "The player dashboard is back, and you can open it from the home screen",
    notes: [
      "The 📊 Dashboard button is back in Settings, up with Item Guide and Report, so you can find it without scrolling. It is still in Play stats too.",
      "You can also open the dashboard from the home screen, while you are picking your character, without starting play.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.50",
    date: "2026-12-05",
    title: "High-level gear no longer asks for impossible Strength and Dexterity",
    notes: [
      "A Great Sword whose item level is 81 now needs about 180 Strength and 95 Dexterity (it was 270 and 141). After 60, further item levels count at half, and the old hidden extra markup is gone.",
      "Armor is lighter too, so a caster putting about a quarter of their points into Strength can wear an on-level chest, helm and shield. A level-81 chest needs 79 Strength.",
      "Items you already have get the new requirements right away. Damage and affixes are unchanged. This is the same for every class. Your saves don't need converting.",
    ],
  },
  {
    version: "1.49",
    date: "2026-12-05",
    title: "Hilde's wares stay within five levels of you",
    notes: [
      "Items Hilde sells are never more than five levels above you. That cap applies to both required level and item level, so the affixes (including +to skills) stay in the same range.",
      "Her stock refreshes when you level up. This is the same for every class. Buy-back is still the items you sold.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.48",
    date: "2026-12-05",
    title: "Skill and attribute respecs no longer ask you to confirm",
    notes: [
      "Taking a point out of a skill, a modifier, or a stat no longer asks you to confirm. One tap on − or − Point takes the point out and gives it back to spend.",
      "Respecs are still free for now, and this is the same for every class.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.47",
    date: "2026-12-05",
    title: "Throwing Frenzy throws from where you stand, and no longer walks you in",
    notes: [
      "Throwing Frenzy now throws from where you stand, at its throw range. It no longer treats the skill as a melee swing and walks you in on the target.",
      "The same rule is used for any modifier that turns a melee skill into a ranged attack. Plain melee Frenzy still walks in when you're just outside reach.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.46",
    date: "2026-12-05",
    title: "Chain Blades spin around you, and no longer home in",
    notes: [
      "Chain Blades no longer lash and home in on a target. The cleavers now spin out from you and sweep around on their chains, and they hit whatever they pass through.",
      "One enemy can only be hit so often, and several blades won't stack onto the same target, so a single foe no longer takes every hit.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.45",
    date: "2026-12-05",
    title: "Lava rifts, a dirt-splash Stomp, iron Chain Blades, and a fiery mane",
    notes: [
      "Earthquake now tears open glowing lava rifts in the floor. They rumble, spit rocks and embers, then cool and close.",
      "Ground Stomp is a dirt splash: a crater, a crown of dirt around the ring, and clods and rocks thrown outward. If you have Pull, streaks drag inward toward you.",
      "Chain Blades are heavy iron cleavers on visible chain links. They swing out to the target, and two more orbit you while the skill is up. The old red rays are gone.",
      "The Berserker's glowing red eyes are gone. He now has a streaming mane of fiery hair that curls when he stands still and streams back when he runs.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.44",
    date: "2026-12-05",
    title: "Smarter +skill gear, one Ultimate cooldown, longer Wizard buffs",
    notes: [
      "+skill gear can no longer roll a skill you couldn't use yet. A level-9 staff can't roll +Ultimates any more: a skill (or skill tree) has to be unlocked by the item's required level. It works the same for every class, on drops, Hilde's stock and Brann's crafting. Gear you already own is unchanged.",
      "Wizard Ultimates (Rain of Fire, Thunderstorm, Hail) now share one 6.5 s cooldown instead of 5 s each, and every Ultimate button counts it down. To make up for it they hit 40% harder (Rain and Hail).",
      "Thunderstorm got a bigger boost: 10 strikes over 3 s (was 6), each hitting about 43% harder than before, so one cast does about 2.4 times the damage.",
      "Wizard Utility buffs last 30 s at rank 1 and 1.5 s longer for every rank after (Familiar, Energy Ward and Ice Wall; up to 58.5 s at rank 20). Familiar was about 25 s and barely grew.",
      "Hilde's shop now shows your total gold, carried plus stash, and you can spend both there like at Brann's.",
      "The Familiar is half the size and floats at your shoulder instead of above your head.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.43",
    date: "2026-12-05",
    title: "Walk in to land a melee hit",
    notes: [
      "If you're just outside melee reach and you use a Basic attack or a melee skill on a target, you now walk in and swing as soon as you're in range — like Diablo 2. Shared by every class.",
      "You'll close up to 4 tiles past your weapon's hit reach. A tap commits; you don't have to hold the button. The walk cancels if you steer the joystick away, the target dies or leaves that window, another command comes in, or you get stuck.",
      "Resource and cooldown are only spent when the swing actually starts. Bows, throws, spells, Leap, Whirlwind, Ground Stomp and other ground or area skills still fire in place.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.42",
    date: "2026-12-05",
    title: "A yellow Fury bar, Stomp Pull, and a true overhead hammer",
    notes: [
      "The Berserker's Fury bar is now yellow, so you can tell it from the red life bar on a phone. The Wizard's Arcane bar is unchanged.",
      "Ground Stomp's Crushing Tremor is now Pull: it drags nearby enemies in toward you. Bosses and elites resist, the same way they do for Leap. Points you already had in the old modifier carry over.",
      "Hammer of the Ancients now chops overhead from your hands — the head starts up, swings forward and slams the ground just in front of you, face-down. Same size and glow. Damage and timing are the same.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.41",
    date: "2026-12-05",
    title: "A smaller spirit hammer that swings true",
    notes: [
      "Hammer of the Ancients' spirit hammer is about half the size it was, same glow and colour.",
      "It now swings down in an arc like a real hammer: the handle is the pivot, and the head strikes the ground face-down. Damage and timing are the same.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.40",
    date: "2026-12-04",
    title: "New sounds, a spirit hammer, and attack speed for every attack",
    notes: [
      "All-new sound effects: real swings, hits, spells, monster deaths, loot drops and more, in place of the old beeps. Every skill has its own sound.",
      "Hammer of the Ancients now summons a big glowing spirit hammer that crashes down on the target with a shockwave, cracks in the ground and a heavy impact sound. Damage is the same.",
      "Every attack now uses your current attack speed, including Frenzy stacks, gear and Unbridled Wrath. Frenzy, then Hammer is a faster Hammer.",
      "Newly sped up by attack speed: Whirlwind (both classes, more hits per spin), Leap Attack (both classes), Ground Stomp, Earthquake and Chain Blades. Spells still use cast speed.",
      "Your saves are untouched.",
    ],
  },
  {
    version: "1.39",
    date: "2026-12-04",
    title: "New class: the Berserker",
    notes: [
      "A new hero class, the Berserker. Pick it under New hero. The classic Barbarian is still there, unchanged.",
      "Fury instead of mana: Bash, Frenzy and Cleave give 20 Fury when they hit (+5 for each extra enemy, up to 30 a swing; nothing on a miss). The bar holds 150. Hammer of the Ancients, Whirlwind and Leap Attack cost 40.",
      "Skills open like the Wizard's: Basic at level 1, Combat at 6, Utility at 12, Ultimates at 18. Each skill has three modifiers that open 6, 12 and 18 levels later.",
      "Utility is free and lasts a long time: War Shout (try Fury Surge: +50% Fury per hit while the shout is up), Iron Skin and Ground Stomp, a big stun around you. Bosses and elites shake off stuns and pulls, like freezes.",
      "Ultimates on a 5 second cooldown: Earthquake, Chain Blades, and Unbridled Wrath, which turns you into a burning avatar of rage.",
      "Throwing Frenzy throws whatever weapon you hold and it comes straight back. Leap Attack's Pull drags enemies to where you land.",
      "Your saves and other heroes are untouched.",
    ],
  },
  {
    version: "1.38",
    date: "2026-12-04",
    title: "Wizard: Arcane now builds when your bolts hit",
    notes: [
      "Ember Bolt, Spark and Frost Bolt no longer give Arcane just for being cast. You now gain Arcane when they actually hit an enemy.",
      "The first enemy a bolt hits gives 20 Arcane. Each extra enemy the same cast hits (a Blast splash, an Arc or Fork jump, a Shock Shard chain, a Rime or Thaw burst) gives 5 more, up to 30 Arcane from one cast.",
      "A bolt that misses gives nothing, so you can't fill the bar by firing into empty air. Burns and other lingering effects give no Arcane either.",
      "Nothing else changes: Combat skills still cost 50, the bar still holds 100 (plus your gear's +Mana), there is still no base regen, and Utility and Ultimates still cost no Arcane. Skill text now says \"on hit\".",
      "Your saves are untouched. Practice on the dummies in camp to stock up for a Meteor.",
    ],
  },
  {
    version: "1.37",
    date: "2026-12-04",
    title: "Smarter loot and crafting: caster gear and weapons keep to their own stats",
    notes: [
      "Staves, wands and orbs no longer roll damage, Enhanced Damage, attack speed or attack rating. That includes Enhanced Damage + Attack Rating and the +minimum and +maximum damage rolls.",
      "Swords, axes, maces, spears, javelins, bows, throwing weapons and the quarterstaff never roll Faster Cast Rate. Armor, jewelry and other slots are unchanged.",
      "This applies to drops, the vendor and Brann's crafting alike.",
      "When you craft with Brann, +skill affixes (a single skill, a skill tree, or all skills of a class) only roll for your own class. If nothing from your class fits the item, no +skill rolls on it and you get a different affix.",
      "Normal drops are unchanged, including helms and amulets mostly rolling your own class's skills. Items you already own keep every affix they have.",
    ],
  },
  {
    version: "1.36",
    date: "2026-12-03",
    title: "The Wizard's Frost Orb is now easy to see",
    notes: [
      "Frost Orb was almost invisible on dark dungeon floors. It is now a big, bright, glowing icy sphere with a white core, a pulsing cyan outline that stands out on both dark and icy ground, and little ice shards spinning around it.",
      "It leaves a thicker frosty trail as it floats, throws icy flakes where it hits enemies, and ends with a clear burst of rings and flakes when it fades.",
      "Storm zaps from Frost Orb are now wider, icy-white bolts that last a bit longer on screen and flash where they strike.",
      "Looks only: damage, speed, size, timing and hit areas are exactly the same as before.",
    ],
  },
  {
    version: "1.35",
    date: "2026-12-02",
    title: "Every Wizard modifier now gets stronger as you invest",
    notes: [
      "All 31 Wizard modifiers that used to simply switch on at rank 1 now grow with their own rank, up to rank 20. Rank 1 is exactly what it was before, so a build with one point in a modifier plays the same. Each extra point adds a small, steady step: a longer chill or burn, a bigger damage share, a wider reach, a faster rhythm, or an extra target.",
      "The bigger steps matter for killing speed: Arc and Shock Shard gain an extra target at rank 10, Thunderfall chains one more enemy every 6 ranks, Spark Familiar shoots faster, and Frost Orb's Storm zaps faster.",
      "Frost Orb Storm now really zaps faster with rank: every 0.45 seconds at rank 1, 0.01 seconds quicker per rank, down to 0.30 seconds. The description and the skill panel show the same number.",
      "Ice Wall's description now also says that normal monsters hitting you can be frozen for 0.6 seconds, as well as chilled. That was already true in combat.",
      "The Wizard skill panel's \"Next level\" line now shows what every modifier gains at its next rank. Blast, Fork, Rime, Crater and Comet already scaled and are unchanged. Skill behavior, the other classes and the difficulty curves are unchanged.",
    ],
  },
  {
    version: "1.34",
    date: "2026-12-02",
    title: "Wizard buffs, Arcane gear and a better DPS counter",
    notes: [
      "The training-dummy DPS counter now shows over the dummy group when you hit the group, and over the single dummy when you hit that one. Each keeps its own count, and both stay readable on a phone screen.",
      "Wizard Utility buffs (Familiar, Energy Ward, Ice Wall) now show in the top buff bar with an icon and a countdown, like other classes' buffs.",
      "Wizard Utility buffs last 3 times as long. Skill descriptions and the detail pane show the new durations. Damage values per hit are unchanged.",
      "Gear +Mana now works for the Wizard: it adds to max Arcane and gives a little passive Arcane regen (+Mana / 45 per second; the Wizard has no base regen). Items show it as Arcane. +Mana can roll on Wizard drops again; mana leech and mana potions stay hidden for the Wizard.",
    ],
  },
  {
    version: "1.33",
    date: "2026-12-02",
    title: "Wizard skill panel",
    notes: [
      "The Wizard's skill panel is laid out for a phone: tree tabs run down the left (Basic, Combat, Utility, Ultimates) and open like pages. Skills in each tab stack in rows, and each skill's three modifiers sit to its right as round fire, lightning or cold icons, in unlock order, with the name and required level underneath. The right column is a clean detail pane that shows how much damage the skill does now, what the next level adds, and the buttons to invest or remove a point.",
      "Other classes keep the existing skill tree. Skill behavior and values are unchanged.",
    ],
  },
  {
    version: "1.32",
    date: "2026-12-02",
    title: "Wizard skill progression",
    notes: [
      "Wizard trees now unlock as you level: Basic at 1, Combat at 6, Utility at 12, Ultimates at 18. A skill's same-element modifier unlocks 6 levels later, then the next element, then the third, 6 levels apart (Basic 7 / 13 / 19, Combat 12 / 18 / 24, Utility 18 / 24 / 30, Ultimates 24 / 30 / 36). The cycle is fire, lightning, cold, starting at the skill's own element. Locked trees, skills and modifiers show the required level. Barbarian, Amazon and Sorceress trees are unchanged.",
      "If you already have points in a Wizard skill or modifier that is now locked, you keep them and can still use them. You cannot add more points until you reach the required level.",
    ],
  },
  {
    version: "1.31",
    date: "2026-12-01",
    title: "Town dummies, burn and clearer modifiers",
    notes: [
      "Camp has a second training yard: four dummies in a diamond, with a wall between them and the original dummy so you can test chains and area effects alone. Burn now shows orange damage numbers and flames for its full duration. Lightning arcs, frost, novas and the Wizard's Familiar and Ward are easier to see.",
      "A skill modifier only works after you tap Learn and spend a skill point — picking it in the list is not enough. The skills panel says so. Taking a point out of a modifier now gives that skill point back; older saves that lost points this way get them restored on load. Wizards no longer see mana potions, mana leech or +mana (they use Arcane); existing potions stay in the save but stay hidden.",
    ],
  },
  {
    version: "1.30",
    date: "2026-12-01",
    title: "Wizard modifier names",
    notes: [
      "Every Wizard modifier now uses its approved name and effect. Ember Bolt's lightning option is Arc (it jumps to two more enemies at 50%). Static Frost also makes chilled enemies take 15% more lightning damage. Deep Freeze is a stronger chill, cuts the damage enemies deal by about 10%, and ends in a weak freeze burst that bosses and elites resist.",
      "Utility and Ultimate modifiers use the approved names too: Inferno, Spark Familiar, Frost Familiar, Backfire, Overcharge, Glacial Ward, Searing Wall, Static Wall, Permafrost, Firestorm, Ember Storm, Ash and Ice, Fire Strike, Tempest, Frozen Storm, Molten Hail, Charged Hail and Blizzard. Saved modifier picks keep working.",
    ],
  },
  {
    version: "1.29",
    date: "2026-12-01",
    title: "Wizard Utility and Ultimates",
    notes: [
      "The Wizard's Utility skills are in: a familiar that fires from above your head, Energy Ward that absorbs hits, and Ice Wall that raises defense and chills attackers. They cost no Arcane. Each has fire, lightning and cold modifiers.",
      "Ultimates are in too: Rain of Fire, Thunderstorm and Hail, each with three modifiers. They have a 5 second cooldown and no Arcane cost. Bosses and elites still resist a full freeze.",
    ],
  },
  {
    version: "1.28",
    date: "2026-12-01",
    title: "Wizard modifiers",
    notes: [
      "Every Wizard Basic and Combat skill now has three modifiers — fire, lightning and cold — and you pick one per skill, leveled with skill points. Existing picks (Blast, Fork, Rime, Crater, Surge, Comet, Storm) still work.",
      "Cinder Frost chills for 1.5 seconds and makes chilled enemies take 15% more fire damage (it does not need a burn). Burn, chill, freeze and damage-taken debuffs are shared, not class-specific. Utility and Ultimate trees are still coming soon.",
    ],
  },
  {
    version: "1.27",
    date: "2026-12-01",
    title: "The Wizard's Combat tree",
    notes: [
      "The Wizard's Combat skills are in: a fast Meteor that explodes and leaves enemies burning, Chain Lightning whose later hits deal a flat 25% more, and a steered Frost Orb that chills and cuts the damage enemies deal. Arcane Burst becomes Meteor (your points and buttons move over).",
      "Basic and Combat skills each take one modifier you level with skill points. Utility and Ultimate trees are still coming soon.",
    ],
  },
  {
    version: "1.26",
    date: "2026-12-01",
    title: "Burning and mixed floors",
    notes: [
      "Enemies can burn: a fire damage-over-time that stays on them. Meteor's impact and burning ground apply it, and so do Fire Wall, Blaze and Immolation Arrow. Bosses and elites take it.",
      "Floors have more variety: Acts II and III open into wider halls, later acts mix open rooms with tunnels, and the Endless Tower is more linear so you backtrack less. Act I stays mostly the familiar rooms and corridors.",
    ],
  },
  {
    version: "1.25",
    date: "2026-12-01",
    title: "The Wizard",
    notes: [
      "A new class, the Wizard, is selectable when you make a hero: a caster apart from the Sorceress, with his own robe look, and the same staves, wands and orbs.",
      "His skills use a new Arcane bar under your feet (HUD option C), not mana. Basic fire, lightning and cold bolts build it; Arcane Burst spends it. Combat, Utility and Ultimate trees are visible and coming soon.",
      "Existing heroes are unchanged. Burning damage-over-time and mixed rooms are still planned for later.",
    ],
  },
  {
    version: "1.23",
    date: "2026-12-01",
    title: "Sorceress balance, tower waypoints, Valkyrie follows",
    notes: [
      "Lightning Mastery now starts at 25% and grows by 5% a level, like Cold Mastery. Chain Lightning still hits up to 7 enemies, but each hit is weaker, and Thunder Storm no longer melts bosses at high level.",
      "Meteor comes down faster and hits a wider area. A burning effect that stays on enemies is still coming later.",
      "The Endless Tower now has waypoints every 5 floors. Once you've reached one, you can return to it from camp. Your best floor was already saved with your hero.",
      "The Valkyrie no longer gets stuck behind walls: she walks around them, and if she still can't reach you she catches up.",
    ],
  },
  {
    version: "1.22",
    date: "2026-11-30",
    title: "Report button, auto mana potion and sound fixes",
    notes: [
      "The Report button (and ×) on the \"Anything feel off?\" card now works while your other thumb is still holding attack.",
      "Auto mana potion: hold a skill or ⚔ while out of mana and it drinks one after 0.3 s (once per shortage, never while one is still restoring). Tapping twice still works.",
      "Sound: coming back to the app, the game checks that audio is really running and rebuilds it if not, with a small \"Tap for sound\" hint if it is still silent. Switching Sound off and on in Settings now rebuilds the audio from scratch.",
    ],
  },
  {
    version: "1.21",
    date: "2026-11-30",
    title: "Helms roll your class's skills",
    notes: [
      "Helms now roll mostly your own class's +skills, like amulets: a single +skill, +Class skills and +tab skills. Amazons and Sorceresses can finally find them, and any class is still possible.",
      "Helms you already have keep their rolls.",
    ],
  },
  {
    version: "1.20",
    date: "2026-11-30",
    title: "Behind-the-scenes: feedback tracking",
    notes: ["Behind the scenes, every bug report and idea is now tracked through to the release that fixed it. Nothing changes in the game itself."],
  },
  {
    version: "1.19",
    date: "2026-11-30",
    title: "Mic fix for the iPhone Home Screen app",
    notes: [
      "Fixed the 🎤 dictate button freezing in the iPhone (and iPad) Home Screen app: it couldn't be stopped and didn't record anything. It's now hidden there. Use your keyboard's mic key to dictate in that app. The mic works as before in Safari tabs and on Android.",
    ],
  },
  {
    version: "1.18",
    date: "2026-11-30",
    title: "Portrait feedback, dictation, and version announcements",
    notes: [
      "The Report / Feedback form now works in portrait: open it, turn your phone upright and you get a tall text box with the category buttons on top and Send / Cancel just above the keyboard. What you've typed stays when you rotate. The game itself is still landscape only, and stays paused while the form is open.",
      "New 🎤 button in the form: tap to dictate, tap again to stop, and your words are added to the box so you can edit them. It uses your browser's own speech service (the game never records or sends your voice), and it hides itself where your browser doesn't support it. Your keyboard's own mic key always works too.",
      "When a new version is out, the first time you open it you'll now see a \"A new version is live\" card with its patch notes (all of them, if you skipped some) before you play. All patch notes stay in Settings.",
    ],
  },
  {
    version: "1.17",
    date: "2026-11-30",
    title: "Report a problem or an idea",
    notes: [
      "New ✉ Report / Feedback: tap ✉ at the top of the menu, or the button in Settings. Pick Bug, Balance, Idea or Other, write up to 1000 characters and press Send. You'll see \"Thanks, logged!\".",
      "A report goes with a few facts so it can be understood: game version, your nickname, class, level and where you are, your gear and skills, life and mana, the last few things that happened, and your device and screen size. Never your save code. Sending is always your choice, even if you turned play stats off. If you're offline it waits and goes out later.",
      "After you die, or after a boss falls, a small \"Anything feel off?\" card appears for a few seconds with Report and ×. It never pauses the game, goes away on its own, and shows at most once every 10 minutes.",
    ],
  },
  {
    version: "1.16",
    date: "2026-11-30",
    title: "Plague Javelin pierces",
    notes: [
      "Plague Javelin can now pierce, with the same Pierce chance as your other javelins and arrows. When it passes through an enemy it leaves a poison cloud there and flies on, so a line of enemies each gets a cloud.",
      "The clouds from one throw don't add up on the same enemy: standing in several of them is still one poison from that throw. Different throws still stack. Plague Javelin's damage numbers are unchanged; it just reaches more of a pack now.",
    ],
  },
  {
    version: "1.15",
    date: "2026-11-29",
    title: "Poison javelins catch up",
    notes: [
      "Poison Javelin and Plague Javelin were far weaker than the lightning skills. Poison is now real poison on the enemy: Poison Javelin poisons everything it hits (and the poison stacks with each throw) and puffs gas where it lands; Plague Javelin's poison stays on enemies for a moment after they leave the cloud.",
      "At the same skill level, Poison Javelin now does about 85% of Lightning Bolt to one enemy and about 80% to a pack, and Plague Javelin slightly more than Lightning Bolt (more against packs), slower but steady. Lightning skills and everything else are unchanged.",
    ],
  },
  {
    version: "1.14",
    date: "2026-11-29",
    title: "A harder start, and a better Craft page",
    notes: [
      "The early game is 10% harder (monster life and damage on Act I's first floors), and bosses are tougher in Act I: they hit noticeably harder than before, so they are worth watching. Floor 60 and everything after it is exactly the same as before, for every class.",
      "Brann's Craft page now looks like your Inventory: worn gear, backpack, gold and weapon sets I / II. Tap any item to open a small window showing what it is, the cost and what it will become; Confirm adds the affix and shows it right there, Cancel does nothing. Items he can't enchant still open, with the reason.",
    ],
  },
  {
    version: "1.13",
    date: "2026-11-29",
    title: "Stairs back up",
    notes: [
      "Every level now has a pale ↩ staircase near where you arrive. Walk onto it and tap the button to go back up: you appear on the down stairs you took, the exact spot you went in. From level 1 it takes you back to the waypoint stone in Ember Camp, from an act's first level to the last level of the act before, and from the Sanctum to level 100.",
      "A level you just left is as you left it (for 5 minutes, as before); after that it is a fresh copy of the same level and you still land on the same spot.",
      "In the Endless Tower, floors after the first have a staircase back down to the floor you climbed from. The tower portal and its 5-minute rule work as before.",
    ],
  },
  {
    version: "1.12",
    date: "2026-11-29",
    title: "A gentler start, a steeper climb",
    notes: [
      "The early game is about half as hard: on Act I's first floors monsters have about half the life and do about half the damage, bosses hit about half as hard, and elites (which build on a monster's hit) follow. For every class.",
      "The climb is steeper, so the difficulty still reaches the same level as before by the end of Act III (floor 60) and stays exactly the same through Act IV and beyond. Acts II and III start a little easier than they used to.",
      "Drops, monster numbers, XP and your saves are unchanged.",
    ],
  },
  {
    version: "1.11",
    date: "2026-11-29",
    title: "Nickname only, and a dashboard that works on iPhone",
    notes: [
      "Play stats are now part of the game: they are recorded and shared with the developer under a nickname, with no invite code and no extra yes. The game asks for a nickname once (Not now asks again on a later launch); until you pick one, stats just wait on your device. No email, name or location. Settings → Play stats: change your nickname, turn sharing off (this wipes what was stored here), or delete everything that was shared. If you had already turned stats off, they stay off.",
      "The stats dashboard is open to every player with a nickname (Settings → Play stats → Dashboard).",
      "Dashboard redesign for iPhone: big tabs in a bottom bar (a side bar in landscape) that switch instantly, a large Close button next to them, respects the notch and the home indicator, and every list scrolls (a game-wide touch rule had been blocking scrolling).",
    ],
  },
  {
    version: "1.10.1",
    date: "2026-11-29",
    title: "Dashboard access check",
    notes: [
      "Fix: the developer dashboard now asks the server every time it opens (and whenever Settings → Play stats is shown), so a freshly granted admin account is recognised without rejoining. The Locked page always has Try again and says why it is locked (no account on this device, not an admin, offline).",
    ],
  },
  {
    version: "1.10",
    date: "2026-11-29",
    title: "Share your stats with friends",
    notes: [
      "New, optional: friends with an invite code can share their play stats with the developer under a nickname (Settings → Play stats → Share my stats). No email, name or location. Nothing leaves your device unless you turn stats on, agree and join; you can stop sharing or delete what was sent at any time, and change your nickname.",
      "If you already had play stats on, they stay on your device only until you choose to share. The consent wording changed, so you are asked again.",
      "The developer has a private dashboard (players, play time, deaths by floor and class, clear times, kill speed, boss fights, and each character's gear and skills) to balance the game. The server only shows it to an admin account.",
      "Cloud saves are still off. Nothing about your save changes.",
    ],
  },
  {
    version: "1.9.2",
    date: "2026-11-29",
    title: "Hero ids and optional play stats",
    notes: [
      "Every hero now has a stable id of its own that is saved with it, so a deleted hero's slot can be reused without mixing the two up. Older heroes get theirs automatically; nothing about your save changes otherwise.",
      "New, off by default: Settings → Play stats. Turn it on and the game records how you play on this device: time played per day, floors and how long they take, kills, bosses, deaths, level-ups, crafts, gold spent and your gear and skills. It holds no name, email or location, and nothing is sent anywhere yet. Before any version starts sending it you will be asked again. You can switch it off (this wipes what was stored) or clear it any time.",
    ],
  },
  {
    version: "1.9.1",
    date: "2026-11-28",
    title: "Weapon reach that fits the weapon",
    notes: [
      "Every weapon type now has its own melee reach, sized to the weapon: throwing knives are short, swords, axes and maces mid, staves and javelins longer, a Great Sword longer still (it now reaches at least as far as the biggest non-boss melee monsters, like a Doom Knight), and a spear the longest. The same numbers apply to every class, and to Bash, Frenzy, Double Swing, Jab, Fend, Whirlwind and the rest.",
      "Monsters still walk up to their own reach and stop, so a longer weapon lets you hit first. A held ⚔ still faces a nearby enemy a little past your reach, then the swing uses the weapon in your hands.",
      "Weapon swap is a D2 stat stick: warcries, Frozen Armor, Inner Sight, Enchant and other lasting effects (every class, one rule) take their skill level, duration and strength from your gear at the moment of the cast and keep them until they expire, even after you swap to weapons without the +skills. A later cast uses the gear in your hands then. The buff bar shows the stored level (slvl).",
    ],
  },
  {
    version: "1.9",
    date: "2026-11-28",
    title: "Items that fit, and a weapon swap",
    notes: [
      "+skill bonuses now fit the item: a javelin or spear only rolls Javelin & Spear, a bow only Bow & Crossbow, Barbarian weapons and helms the Barbarian trees, staves, wands and orbs the Sorceress spells, amulets any. One rule for drops, crafting and every class. Items you already have keep what they rolled.",
      "Weapon swap, like Diablo II: a second weapon set (main hand and off-hand). Tap the ⇄ button above the potions (or press W) to swap with a short cooldown; damage, stats, +skills and bow and javelin skills follow the weapons in your hands. The Bag has I and II tabs to set up both. Saved with each hero.",
    ],
  },
  {
    version: "1.8.1",
    date: "2026-11-27",
    title: "The Sanctum of the Four and the Endless Tower",
    notes: [
      "Beat Vorthak and the stairs lead to the Sanctum of the Four. Place all four artifacts on its altar (you keep them) and Kharos, the First Flame, rises: a tough fire lord with a nova, a bolt fan, a charge, ground slams and burning souls, every one telegraphed.",
      "Slay Kharos and a violet portal opens in Ember Camp: the Endless Tower. Each floor has a boss and stairs up, and monsters keep getting tougher (life, damage and monster level) with better loot, forever. Your best floor is saved.",
      "No timer on the floors. ⌂ Town from the tower opens a camp portal that stays open 5 minutes (it counts down); go back up while it's open. If it closes while you're away, or you fall, the run is over and the next one starts on floor 1. Portals from other levels never close.",
    ],
  },
  {
    version: "1.8",
    date: "2026-11-27",
    title: "Act V: Rimefrost Citadel",
    notes: [
      "A fifth act after the Burning Hells: 20 levels of black ice with waypoints every 5th level, frozen monsters (Frozen Husks, Rime Revenants, Rime Callers, exploding Frost Wraiths), Frost Lords guarding each level and Vorthak, the Frozen King, at the end.",
      "Act V is a real step up from Act IV: higher monster levels, +25% more monsters again, and +15–35% monster life and +10–25% damage (bosses too). Leech keeps 25% of its strength there.",
      "Already beat Malakar? Act V's first waypoint is open for you.",
    ],
  },
  {
    version: "1.7.3",
    date: "2026-11-27",
    title: "A gentler start",
    notes: [
      "Early bosses and elites hit much softer. In Act I no boss or elite hit — slams and charges included — takes more than about 35–40% of a fresh Barbarian's life (about 45–50% for the frailer Amazon and Sorceress), down from over 100% for a boss slam.",
      "Boss slams show their warning ring for 1.5 s on floor 1 (was about 1 s), boss swings wind up 40% slower early on, and an act boss's bolt fan hits half as hard early, so big hits can be dodged.",
      "Elite packs start weaker (a strong unique no longer hits 2.25x a normal monster) and monster damage starts at 65% on floor 1 instead of 90%. Everything climbs back to the same strength as before by floor 60, so later acts are as hard as ever.",
    ],
  },
  {
    version: "1.7.2",
    date: "2026-11-27",
    title: "Leech like Diablo II",
    notes: [
      "The 4% a second cap on spell leech is gone. Spells and skill effects still leech at a reduced rate — 20% of your life and mana leech, for every class — so a Blizzard into a pack can heal you properly again.",
      "Elites, bosses and later acts resist all leech, weapon hits and skill effects alike (champions keep 75%, uniques 50%, level bosses 33%, act bosses 20%; Act II keeps 75%, Act III 50%, Act IV 33%), the same rule for every hero.",
      "Respeccing a skill or stat point is free for now so it's easy to try builds; the gold cost will come back later.",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-11-27",
    title: "One rule for every hero",
    notes: [
      "Leech now follows one rule for every hero, set by what deals the damage: weapon hits leech in full; spells and skill effects (War Cry too, which didn't leech before) leech at 35%, capped; Valkyries never leech for you.",
      "The Character screen's Spell DPS and Cast time rows now show for any hero with a damaging spell learned, not just the Sorceress.",
    ],
  },
  {
    version: "1.7",
    date: "2026-11-27",
    title: "Base spell damage",
    notes: [
      "Every hero now has a base spell damage (what a 100% spell hits for), shown on the Character screen and in spell tooltips: character level + Energy + caster items.",
      "Energy raises it (each point a little less than the one before), so a caster now chooses between Energy and Vitality.",
      "Wands, orbs and battle staves carry “+N Base Spell Damage”, more the higher the item level (a battle staff as much as a wand and an orb together). Other weapons carry none: a Sorceress with a sword casts weaker spells.",
      "Spell multiples are lower to match: with a caster weapon of her level and some Energy a Sorceress hits a little harder than before (about 10–18% more for mid- and high-level heroes); without a caster weapon about 25% less.",
    ],
  },
  {
    version: "1.6.4",
    date: "2026-11-27",
    title: "Spells leech",
    notes: [
      "Life and mana leech now work with spells and skill effects too (Sorceress spells, Exploding/Freezing Arrow bursts, Lightning Fury and Charged Strike bolts, Plague and Immolation clouds) at 35% of your leech, and they return at most 4% of your max life and 4% of your max mana a second, so a big pack can't heal you outright. Weapon hits leech in full as before.",
    ],
  },
  {
    version: "1.6.3",
    date: "2026-11-27",
    title: "+Skills like Diablo II, potion stacks",
    notes: [
      "Charged Bolt spreads a bit wider: a 45° cone around your aim (was 30°), with a bit more wander. About half of the bolts reach an enemy 6 tiles away (was about 6 of 10).",
      "“+1 to Frozen Armor” (or any single skill) on an item now gives you that skill even with no points in it, as long as it's your class and you meet its level. It shows in blue in the skill tree, goes on an empty skill button, and leaves your buttons when you take the item off. It doesn't open the skills after it.",
      "“+2 to Fire Spells” and “+1 to Sorceress Skill Levels” still only raise skills you have (points, or granted by an item), like Diablo II.",
      "Healing and mana potions stack in the backpack and stash (up to 20 a cell), and move into your belt by themselves whenever it has room. Older saves merge their loose potions; none are lost.",
    ],
  },
  {
    version: "1.6.2",
    date: "2026-11-27",
    title: "Charged Bolt aims better",
    notes: [
      "Charged Bolt: every bolt now leaves inside a 30° cone around your aim (was about 80°). They still jink and wiggle, but each one keeps heading roughly toward the spot you aimed at, so most of them reach an enemy 6 tiles away (about 6 of 10 there, was about 1 of 10).",
    ],
  },
  {
    version: "1.6.1",
    date: "2026-11-27",
    title: "Sorceress fixes",
    notes: [
      "Spell tooltips now show your spell base damage (what a 100% spell hits for at your level) and the real damage each level does, e.g. “Fire Ball … = 331–448 fire”. The Character screen shows your spell base damage and cast time.",
      "New affixes: +1–2 to all skills of a class (“+1 to Sorceress Skill Levels”) and +1–3 to one skill tree (“+2 to Fire Spells”). Staves, wands and orbs roll them for the Sorceress, bows, spears and javelins for the Amazon, other weapons and helms for the Barbarian, amulets mostly for your own class. Brann can add them too.",
      "New affix: Faster Cast Rate (+10/20/30%), mostly on staves, wands and orbs, also on amulets, rings and helms. It shortens a spell's 0.5 s cast (up to twice as fast at +100%) and counts in Spell DPS.",
      "Static Field reaches much further (6.5 tiles at level 1, was 3.9; up to 10), shows its full reach when cast, no longer hits through walls, and always takes at least 1 life from a monster that has some to lose.",
      "Mana comes back faster: the Sorceress regenerates 2× as fast as the others (was 1.5×) and Warmth gives +60% at level 1 and +20% a level (was +30% and +12%).",
    ],
  },
  {
    version: "1.6",
    date: "2026-11-26",
    title: "The Sorceress",
    notes: [
      "New hero: the Sorceress, from Diablo II. Make one from New hero. Frail (10 Strength, 10 Vitality) but with deep mana (35 Energy, 2 mana a level and per Energy point) that comes back 1.5× as fast as the others'. She starts with a battle staff; a wand waits in her bag.",
      "Three spell trees with Diablo II's skills, levels and prerequisites: Fire (Fire Bolt to Meteor and Hydra), Cold (Ice Bolt to Blizzard and Frozen Orb, three ice armors) and Lightning (Charged Bolt to Chain Lightning, Thunder Storm, Teleport and Energy Shield). Spell damage grows with her level and the skill's level, never her weapon; each Mastery adds to its element. No synergies.",
      "Kept simple for phones: Telekinesis knocks an enemy back and stuns it; Teleport blinks the way you aim (never through walls); Inferno is a short burst of flame; Hydra is a head that stays put (up to 3); Thunder Storm strikes nearby enemies on its own; Static Field never kills and never takes a boss below half its life. Meteor, Blizzard, Fire Wall, Frozen Orb and Hydra have short cooldowns.",
      "Her armors, Energy Shield, Enchant, Thunder Storm, Blaze and Hydras show on the buff bar. The Character screen shows Spell DPS for her main spell, and the training dummy counts spell damage.",
      "New items: battle staves (two-handed), wands and orbs (off-hand, where a shield goes). Their +skill rolls are Sorceress spells only. Like the Amazon she can't dual wield. Loot leans to her items like it does for the other classes; how often items drop is unchanged.",
    ],
  },
  {
    version: "1.5.1",
    date: "2026-11-26",
    title: "Levels numbered within each act",
    notes: [
      "Level numbers count 1–20 within each act everywhere you see them: above the minimap (“Act 4 · Level 7”, not “Level 67”), the waypoint list, arrival and portal messages, and the Character screen's deepest level.",
    ],
  },
  {
    version: "1.5",
    date: "2026-11-26",
    title: "Where you are, fair DPS, coloured resistances",
    notes: [
      "The act and level you're on (like “Act 3 · Level 2”) now show above the minimap, top left.",
      "A weapon you don't have the Strength, Dexterity or level for now shows the DPS you'd get with just enough of what's missing (80 Dexterity with 90 required counts as 90). Stats you already have enough of count as they are. It still shows red until you meet the requirements.",
      "No more red “Main hand only” notes or Off-hand button for the Amazon. She still can't put a weapon in her off-hand; trying says so briefly.",
      "Character screen: one Resistances row in colour: green poison, yellow lightning, red fire, blue cold. Items, the shop and compare use the same colours, and life leech (red) and mana leech (blue) are coloured too.",
    ],
  },
  {
    version: "1.4",
    date: "2026-11-26",
    title: "Brann the Runesmith, one affix pool, no doubled affixes",
    notes: [
      "New in camp: Brann the Runesmith, northwest of the campfire. For gold he adds one random affix to an item in your backpack or one you're wearing: normal → magic (1 affix) → magic (2) → rare (3) → rare (4). Four is the most an item can hold. Each step costs more (and more for higher item levels); he shows the price and asks first, and takes carried gold before stash gold.",
      "Affixes are one pool now: any affix can roll in any slot, with no prefix/suffix limits. Magic items still get 1–2 and rares 3–4.",
      "The same stat can never roll twice on one item (before, two Magic Find rows or two Attack Rating rows could). Items you already have with a doubled stat were merged into one row, keeping the higher value. Nothing was removed.",
      "Lightning Fury rebalanced: it did 1.4–2× Lightning Strike's damage, now about 85–90% of it (it's the safer, ranged one). Its bolts reach as many enemies as Strike's chain (3 at level 1 up to 9) for 40% of your hit at level 1, up 10.5% a level (13% past level 10), and the javelin itself hits for half. Lightning Strike is unchanged.",
      "More monsters act by act: Act I is the same, and every later act has 25% more monsters than the act before (Act II 1.25×, Act III about 1.56×, Act IV about 1.95× Act I). The extra packs go to the emptiest rooms, never the room you arrive in or the boss's room, and never crowd a room or a corridor. Bosses are still alone.",
    ],
  },
  {
    version: "1.3.2",
    date: "2026-11-26",
    title: "Amazons don't dual wield",
    notes: [
      "Like Diablo II, only the Barbarian dual wields. The Amazon holds one one-handed weapon; her off-hand takes a shield, or a quiver with a bow. Equipping, dragging and the compare sheet show why a second weapon can't go in her off-hand, and her DPS never counts one.",
      "An Amazon who had a weapon in her off-hand gets it back in her bag (or, if the bag is full, in the camp stash, or on the ground in camp next to her). Nothing is lost.",
    ],
  },
  {
    version: "1.3.1",
    date: "2026-11-26",
    title: "Ice Arrow pierces you can see",
    notes: [
      "Ice Arrow always pierced as often as any other arrow, but the Pierce tag, sparks and glow were ice blue, the same colour as its damage numbers and the frozen monster, so you couldn't see it. Pierces are now bright magenta \"⇶ Pierce\" above the damage number, with a magenta streak on the arrow, on every arrow.",
      "Checked every arrow and throw: a normal shot, Magic, Fire, Cold and Ice Arrow, Multiple Shot, Strafe, thrown weapons and Poison Javelin pierce; Exploding, Immolation and Freezing Arrow burst and stop, Guided Arrow stops on its target, Lightning Bolt always passes through.",
    ],
  },
  {
    version: "1.3",
    date: "2026-11-26",
    title: "Buff bar, freeze resistance, Pierce you can see, DPS, training dummy",
    notes: [
      "Every timed effect now shows in one buff bar along the top, both classes: warcries, Frenzy, Concentrate, Berserk, Slow Missiles, Decoy, Grim Ward, Inner Sight, Battle Cry, Taunt, plus chill and poison, each with seconds left and a draining bar.",
      "Freeze resistance: champions, uniques and bosses resist freezes more the deeper you go, and after a freeze they can't be frozen again for a moment, so nothing tough can be freeze-locked. Act bosses are only chilled. Normal monsters freeze as before.",
      "Pierce always worked (about half your arrows at 51%), but you couldn't tell. A piercing arrow now glows, the monster shows \"Pierce\", and the arrow flies on into the next one.",
      "DPS: weapon tooltips, the compare sheet and the Character screen show your normal attack's damage per second (damage, attack speed and crits together), so a Short Bow vs a Long Bow is easy to compare.",
      "A training dummy stands in camp, west of the campfire. It never dies or fights back and gives nothing; hit it to see every hit and a live DPS meter (last 5 seconds, total, hits).",
      "Strafe toned down a little: −30% damage per arrow at level 1, +4% per level (was −20%, +5%), and its volley takes slightly longer. It's still the strongest single-target bow skill.",
    ],
  },
  {
    version: "1.2.2",
    date: "2026-11-25",
    title: "Guided Arrow really homes",
    notes: [
      "Guided Arrow now seeks like it should: it locks onto the monster you aim at (even one around a corner), and if there isn't one it grabs the nearest monster it can see while flying, so a shot down a hall curves into the room instead of hitting the back wall.",
      "It turns smoothly, follows the way around corners, never passes through walls, and picks a new target if its first one dies.",
    ],
  },
  {
    version: "1.2.1",
    date: "2026-11-25",
    title: "Multiple Shot rebalance",
    notes: [
      "Multiple Shot's arrows now share one volley's damage: the whole volley is 125% of a normal shot at level 1, +5% per level (level 10: 170%, level 20: 220%), split evenly over the arrows (still +1 arrow per level, up to 12).",
      "Point-blank shotgunning still works (every arrow can hit the same monster), it just pays off less wildly. The tooltip shows damage per arrow and the volley total.",
    ],
  },
  {
    version: "1.2",
    date: "2026-11-25",
    title: "Respec one point at a time, any skill on ⚔",
    notes: [
      "Respec: take one point out of a skill (Skills → − Point) or a stat (Character → −) and get it back to spend again. Each point costs 50 gold × your level (level 20: 1,000 gold), paid from the gold you carry, then your stash gold when you're in camp.",
      "You can't remove a point a learned skill depends on, go below your class's starting stats, or drop a stat your worn gear needs.",
      "Any learned skill can go on the main ⚔ button (Skills → pick a skill → ⚔). It works like a skill button: attack skills repeat while held and swing normally when you're out of mana; warcries and other helpers fire once per press, then holding ⚔ keeps attacking.",
    ],
  },
  {
    version: "1.1",
    date: "2026-11-25",
    title: "Gentler early levels, class loot, stash gold, buy-back",
    notes: [
      "Early levels are easier: on level 1 monsters have 20% less life and deal 10% less damage, easing back to normal by the end of Act III. Act IV is unchanged; boss damage is unchanged everywhere.",
      "Loot leans to your class (Amazons find more bows, javelins and spears; Barbarians more swords, axes and maces). Hilde always stocks a magic weapon for your class.",
      "+skill items match the item: bows give Bow skills, javelins and spears give Javelin skills, other weapons and helms give Barbarian skills, amulets mostly your own class.",
      "Gear you no longer meet the requirements for turns red and stops working until you do.",
      "Stash gold: each hero can keep gold in the camp stash. It's yours only and safe when you die (you still lose 10% of the gold you carry).",
      "Hilde's buy-back row: your last 8 sales, kept separate from her wares.",
      "Potions: a To belt button, and the belt refills from your backpack after you drink.",
      "Amazons shoot and throw javelins 15% faster, and arrows leave the bow sooner.",
      "Bosses chase further (45 steps) and give up only after 8 seconds without being hit or seeing you; they heal once home. Other monsters give up after 5 seconds out of sight. Fallen scatter when a packmate dies.",
      "Corridors are 3 tiles wide. Only waypoint levels (1 and every 5th) show a waypoint stone. The Character panel says which stat adds damage for your weapon.",
      "The Character screen shows your hero's name and class (it always said Barbarian).",
    ],
  },
  {
    version: "1.0.1",
    date: "2026-11-25",
    title: "Bigger stacks, levels that stay cleared, delete hero, bosses that chase",
    notes: [
      "Arrows 600 → 1,200 per quiver; Javelins 100 → 200, Throwing Axes 120 → 240, Throwing Knives 160 → 320. Existing stacks fill up next time you're in camp.",
      "A level you leave stays as you left it (kills, loot, dead boss) for 5 minutes; after that it's fresh again. Monsters still alive heal while you're away.",
      "Delete a hero from the hero screen (🗑, then type the name to confirm). Other heroes and the shared stash are kept.",
      "Hero slots 8 → 12.",
      "Bosses no longer get stuck in their room: they follow you through doorways and corridors. They give up only when you're 28+ steps from their room, then walk back and heal.",
      "New: these patch notes.",
    ],
  },
  {
    version: "1.0",
    date: "2026-11-25",
    title: "The Amazon and hero slots",
    notes: [
      "New class: the Amazon, with all 30 skills in 3 tabs (Bow & Crossbow, Passive & Magic, Javelin & Spear).",
      "New items: Short Bow (faster), Long Bow (harder hits), Arrows (off-hand quiver, refills in camp) and a two-handed Spear.",
      "Basic attacks: Attack/Stab, Throw and Shoot; any of them can go on a skill button, and ⚔ can be set to one.",
      "Javelins are held overhead, pointing forward, for both classes: stab from the grip or throw.",
      "Hero select: up to 8 heroes, your existing hero is hero 1. The camp stash is shared by all heroes.",
      "Same loot for every class; the Amazon wears lighter-looking armor.",
    ],
  },
  {
    version: "0.9.4",
    date: "2026-11-25",
    title: "Life ring and tougher bosses",
    notes: [
      "Life and mana arcs under the hero's feet (HUD option C); the corner orbs are gone.",
      "Low life (under 35%): a red heartbeat pulse at the screen edge, with sound.",
      "Bosses hit about 80% of the time and harder, with a telegraphed ground slam (step out of the red ring).",
      "Boss modifiers from level 7 (Extra Fast or Stone Skin).",
    ],
  },
  {
    version: "0.9.3",
    date: "2026-11-25",
    title: "Harder monsters",
    notes: ["Monsters +30% life and +50% damage; bosses 1.9× life.", "The skill page offers only buttons 1–3."],
  },
  {
    version: "0.9.2",
    date: "2026-11-25",
    title: "Fewer drops, three skill buttons",
    notes: [
      "Item drops halved again (about 4.2% of normal kills).",
      "Three skill buttons; no top-left text; the boss bar stays clear of the HUD.",
      "Monsters +30% life, +25% damage.",
      "Throwing stacks ×4; rings ask Left or Right.",
    ],
  },
  {
    version: "0.9.1",
    date: "2026-11-25",
    title: "Fewer drops, two-handed grip",
    notes: ["Item drops halved (same quality mix).", "Two-handed weapons are held with both hands, with chop and sweep swings."],
  },
  {
    version: "0.9",
    date: "2026-11-25",
    title: "Every Barbarian skill",
    notes: ["All 30 Barbarian skills work (Whirlwind, Berserk, warcries and more).", "Skill buttons beside ⚔."],
  },
  {
    version: "0.8.3",
    date: "2026-11-25",
    title: "Back up to Files",
    notes: ["📁 Back up to Files (iCloud Drive) and Restore from file.", "A reminder when the last file backup is over a day old."],
  },
  {
    version: "0.8.2",
    date: "2026-11-25",
    title: "Compare cards scroll",
    notes: ["Item compare cards scroll by touch."],
  },
  {
    version: "0.8.1",
    date: "2026-11-25",
    title: "Black screen fix",
    notes: ["Fixed a black screen after an update.", "A boot screen with repair and backup options if loading ever fails."],
  },
];

export const GAME_VERSION = PATCH_NOTES[0].version;

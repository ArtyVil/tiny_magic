# Characters, elements and signature spells

How the four characters, the three-element builds and the sixteen signature spells work, how they were balanced, and what was measured. The tables marked *from the code* are made from the numbers the game uses. Why it was built this way is in [the design](superpowers/specs/2026-12-24-characters-and-elements-design.md).

**A build** is one character with exactly three different elements. There are 4 × 35 = 140. A build has 13 spells: the character's own four, and three for each element. Nothing else can be cast, and voice and drawing only look for those 13.

## Where things are

| What | Where |
|---|---|
| Characters and their passives | `src/game/characters.ts` |
| What each element gives, takes, resists and fears; harmonies, clashes and constellations | `src/game/attunement.ts` |
| Mana, cooldown, range, damage and text of all 37 spells | `src/game/spellbook.ts` |
| Works out a build once, and keeps it | `src/game/loadout.ts` |
| Boons, wards, bonuses and attunement | `src/game/boons.ts` |
| What the 16 signature spells do | `src/game/signatures.ts` |
| Damage dealt and taken | `src/game/combat.ts` |
| The choosing screen | `src/ui/character-screen.ts`, `src/view/stage.ts` |
| How the characters and their spells look | `src/view/outfits/`, `src/view/signature-looks.ts` |
| Simulated fights and speed measurements | `scripts/balance.mjs`, `scripts/bench.mjs` |

## Characters

*From the code.*

|  | Arlo, the Rune Runner | Sable, the Veiled Oracle | Linden, the Grove Warden | Wick, the Lamplighter |
|---|---|---|---|---|
| Role | Skirmisher | Controller | Guardian | Tinkerer |
| How to play | Stay close, dodge late and strike straight after. | Slow the fight down, hold your spells and let them grow. | Stand firm, keep everyone on their feet and wear the boss down. | Set up lanterns and mines, then fight where they are. |
| Strengths | The fastest feet; Hits hardest right after a dodge; Turns the boss’s blows back at it | Slows shots and bosses; Held spells grow stronger; Takes back a mistake | The most health; Heals and shields friends; Gets fallen friends up | Devices fight beside you; Mana to spare; Blunts the boss’s blows |
| Weaknesses | The least health; Weak from far away; Cannot heal friends | Little health; Needs time to set up; Slow on their feet | Weakest spells; Slow on their feet; Fights take longer | Devices stay where they are put; Slow to get going; Weak without a plan |
| Health | 90 | 95 | 110 | 100 |
| Speed | 110% | 95% | 93% | 100% |
| Spell strength | 100% | 110% | 90% | 95% |
| Mana | 100 | 120 | 110 | 100 |
| Mana each second | 6 | 6 | 6 | 7 |
| Passive | **Momentum**: After a dodge, your next spell within 2.5 seconds hits 20% harder. | **Patience**: A spell held on your staff grows 4% stronger each second, up to 20%. | **Overgrowth**: Healing you don’t need becomes a ward that takes up to 15 damage. | **Spare parts**: Whenever a lantern or mine of yours is used up, you get back 8 mana and a ward that takes 7 damage. |
| Favours | Fire, Wind | Frost, Water | Nature, Stone | Lightning, Fire |
| Strained | Stone | Nature | Fire | Water |
| Suggested elements | Fire + Wind + Lightning | Frost + Water + Stone | Nature + Stone + Water | Lightning + Fire + Stone |

A favoured element's spells are 10% stronger. The strained one's are 10% weaker and cost 20% more mana.

## Spells

*From the code.* Damage is for one plain cast at 80% accuracy that lands in full, on a boss that neither fears nor resists it, before the build's strength. Every spell is ready on the staff as soon as it is cast, or after one second if it was said with "great" or drawn large. Mana and cooldown are paid when it reaches the staff. A fizzle, a misfire or a refusal costs neither.

The time to take effect is counted from letting the spell go. It is flight or build-up that belongs to the spell, and not computing time.

#### Arlo

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Blade dash**<br>*leap fearless falcon and slash* | mobility | You rush the way you face, straight through the boss, and cut it on the way. Nothing can touch you. **With Lightning:** It breaks off the boss’s attack. | 15 | 6.5 steps | Untouchable on the way | 20 | 7 s | At once | Ribbons behind you and a crescent cut | A rush and a cut |
| **Rune volley**<br>*carve seven letters and scatter* | attack | Five blades of light fan out. Up close they all hit, and from afar only one or two. **With Wind:** The blades turn and come back, for half as much again. | 20 | 14 steps, a fan | – | 20 | 5 s | Flies 20 steps a second | Five spinning blades of light | Five quick falling notes |
| **Parry**<br>*lift clever mirror and answer* | defence | For 1.3 seconds the next blow goes back at the boss instead, and your staff is ready at once. **With Nature:** Turning a blow aside also heals you for 10. | 15 | Yourself | Turns one blow back | 14 | 8 s | At once | A turning rune in front of you that shrinks as time runs out | A blade being drawn |
| **Runestorm**<br>*become endless shadow and vanish* | ultimate | You vanish into a storm of runes that cuts at a boss close by. Nothing can touch you while it lasts. **With Fire:** It ends in an explosion. | 40 | 7 around you | Untouchable for 2.4 seconds | 60 | 45 s | 8 cuts, 0.3 s apart | You vanish among circling runes | Eight rising cuts |

#### Sable

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Still hour**<br>*stop weary minute and linger* | area | Time almost stops in a circle for 6 seconds. The boss is slowed, its shots crawl, and wizards inside recharge 40% faster. **With Frost:** The boss freezes solid for a second as it closes around it. | – | 14 steps, 4.5 around | Slowed. Your staff recharges faster | 22 | 12 s | At once | A clock face on the ground whose hands hardly move | A clock that runs down |
| **Doom mark**<br>*mark hidden enemy and remember* | control | Marks the boss. After 6 seconds, 40% of all the damage it took meanwhile strikes it again: at least 10, and at most 36. **With Fire:** The mark bursts into flames that burn for 5 seconds. | 10 | 14 steps | Marked for 6 seconds | 20 | 13 s | 6 s | An hourglass over the boss and a ring that closes in | A low, tense chord |
| **Rewind**<br>*borrow younger morning and repeat* | mobility | You are back where you stood 3 seconds ago, with up to 30 of the health you have lost since, and no chill. **With Water:** It gives back 25 mana too. | – | Yourself | Heals up to 30 | 24 | 15 s | At once | A pale shape stays behind while rings turn back | A sound played backwards |
| **Eclipse**<br>*swallow lonely sunlight and silence* | ultimate | The sky goes dark over the boss. It cannot act for 1.5 seconds, is worn down for 5, and takes 20% more damage from everyone. **With Lightning:** Three bolts of lightning strike in the dark. | 40 | 14 steps, 6 around | Held, then takes 20% more | 60 | 48 s | At once, then wears down for 5 s | A black moon with a bright rim | A long fall into the deep |

#### Linden

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Stag spirit**<br>*summon noble deer and charge* | control | A great stag charges ahead. It breaks off whatever the boss is doing and shoves it back. **With Stone:** Its antlers leave the boss open, so it takes 20% more damage for 4 seconds. | 14 | 18 steps, a line | Pushed, attack broken off | 20 | 10 s | Runs 13 steps a second | A glowing stag | Three hoofbeats and a call |
| **Bark skin**<br>*wear rugged bark and endure* | defence | Bark grows over you and friends close by. You all take 30% less damage for 6 seconds. **With Frost:** A boss that hits the bark is slowed for 3 seconds. | – | You and friends within 8 | 30% less damage for 6 seconds | 22 | 13 s | At once | Plates of bark and leaves around you | Creaking wood |
| **Life tether**<br>*join hungry roots and drink* | support | A root links you to the boss for 4 seconds. It drains the boss, and heals you and the friend who needs it most. **With Water:** It reaches 13 steps and lasts 6 seconds. | 14 | 9 steps | Heals you 4 and a friend 9 | 20 | 9 s | At once, for 4 s | A root to the boss with light running back | A slow, warm swell |
| **Heart of the forest**<br>*welcome sacred forest and embrace* | ultimate | A forest springs up for 7 seconds. It heals wizards inside, gets fallen friends back up, and roots and tears at the boss. **With Wind:** The forest moves with you. | 28 | 6 around you | Heals 21, roots, gets friends up | 60 | 50 s | At once, for 7 s | A ring of trees grows around you | A swell and five rising notes |

#### Wick

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Lantern turret**<br>*place faithful lantern and watch* | attack | A lantern that shoots at the boss by itself for 14 seconds. You can have two at once. **With Fire:** Its shots set the boss alight. | 22 | 11 steps from it | – | 24 | 8 s | First shot after 1.7 s | A brass lantern on a stand that swells before each shot | A click and a clear note, then a zap for each shot |
| **Blinding flare**<br>*snap sudden candle and blind* | control | A flash in the eyes. For 5 seconds the boss’s blows hurt 35% less. **With Lightning:** It stuns the boss for a second as well. | 10 | 16 steps | Blinded: deals 35% less for 5 seconds | 16 | 9 s | Flies 22 steps a second | A white star and a flash | A whistle and a ring |
| **Clockwork mine**<br>*hide copper engine and explode* | area | A ticking box that waits 15 seconds and goes off when the boss comes near. You can have two at once. **With Stone:** The blast leaves the boss open, so it takes 20% more damage for 4 seconds. | 19 | 8 steps, 3 around | – | 20 | 6 s | Armed after 0.8 s | A brass box with a light that blinks faster as the boss comes near | Three ticks, then a boom |
| **Great lighthouse**<br>*shine tallest beacon and reveal* | ultimate | A lighthouse stands for 10 seconds. Its beam sweeps across the boss, and wizards close to it cast harder and recharge faster. **With Wind:** The beam turns half as fast again. | 32 | 12 steps from it | Lit: spells 10% stronger, faster recharge | 60 | 48 s | First sweep after 1 s, then every 2 s | A striped lighthouse with a turning beam | A foghorn and a lamp being lit |

#### Fire

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Fireball**<br>*rise bright flame and burn* | attack | Explodes on impact, then burns. | 18 | 14 steps, 2.5 around | Burning | 16 | 3 s | Flies 16 steps a second | A burning ball, a burst and flames on the boss | A whoosh, then a boom |
| **Fire wisps**<br>*dance little ember and chase* | attack | Three sparks that find the boss by themselves and set it alight. | 17 | Finds the boss | Burning | 16 | 5 s | 0.3 s between sparks, 9 steps a second | Three sparks that curve to the boss | Three rising notes |
| **Phoenix**<br>*awaken golden phoenix and soar* | defence | For 15 seconds, if you would fall, you get back up in a burst of fire. | – | Yourself | Gets up again once | 30 | 24 s | At once | A small phoenix circles you | A rising cry |

#### Stone

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Shield**<br>*stand strong stone and guard* | defence | Blocks what comes from the front for 5 seconds. | – | In front of you | Blocking | 14 | 6 s | At once | A stone shield in front of you | A low bell of stone |
| **Boulder**<br>*roll heavy boulder and crush* | attack | Rolls ahead, breaks rocks in its way and shoves the boss. It cracks the golem’s stoneskin. | 15 | 17 steps | Cracked, pushed | 20 | 6 s | Rolls 8 steps a second | A rolling rock with dust | A long rumble |
| **Quake**<br>*shake ancient mountain and crumble* | area | Shakes the ground all around you. It trips a boss that is about to slam, charge or send up roots. | 16 | 6.5 around you | Attack broken off | 20 | 6 s | At once | Cracks and dust in a wide ring | A deep boom |

#### Wind

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Wind**<br>*blow wild wind and push* | control | Pushes the boss back, turns rocks around and stops a breath while it builds. | 13 | 8 steps, wide | Pushed | 14 | 3 s | At once | A wide gust of streaks | A gust |
| **Tailwind**<br>*run nimble arrow and hurry* | mobility | You and friends beside you run faster and dodge twice as often for 8 seconds. | – | You and friends within 6 | 40% faster | 16 | 12 s | At once | Streaks around your feet | A light gust and a rising note |
| **Wind blade**<br>*spin silver feather and return* | attack | A blade that flies out and comes back, cutting both ways. | 16 | 12 steps and back | – | 17 | 5 s | Flies 12 steps a second | A spinning blade that returns | Two swishes |

#### Frost

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Frost**<br>*fall cold frost and freeze* | control | Slows the boss for 4 seconds and stops a charge or a breach. | 13 | 9 steps, narrow | Slowed for 4 seconds | 16 | 4 s | At once | A cone of ice shards | A chime with a hiss |
| **Ice lance**<br>*throw crystal icicle and pierce* | attack | A fast spear of ice. If the boss is slowed, it shatters for nearly double damage. | 10 | 20 steps | Shatters a slow | 17 | 4 s | Flies 30 steps a second | A spear of ice, and splinters when it shatters | A falling chime |
| **Snowman**<br>*build jolly snowman and laugh* | support | The boss attacks the snowman instead of you, until it bursts. | – | Beside you | Draws attacks | 22 | 14 s | At once | A snowman with a hat | Three cheerful notes |

#### Lightning

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Lightning**<br>*strike swift storm and break* | attack | Hits at once and stops an attack being prepared. | 13 | 14 steps, a line | Attack broken off | 16 | 3 s | At once | A jagged bolt | A crack and a rumble |
| **Ball lightning**<br>*float humming thunder and crackle* | area | A slow ball of lightning that keeps zapping a boss near it. | 21 | 5 around the ball | – | 18 | 7 s | First zap after 0.8 s | A slow ball with arcs to the boss | A hum |
| **Overcharge**<br>*gather restless power and unleash* | support | The next spell from you, and from friends beside you, hits 75% harder. | – | You and friends within 6 | Next spell 75% stronger | 20 | 11 s | At once | Sparks that climb the staff | A rising charge |

#### Water

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Surf**<br>*pour deep water and drown* | control | A wide wave rolls forward, hurts, soaks and pushes the boss, and washes away rocks and fireballs. A soaked boss takes more from Lightning and Frost, and fire cannot burn it. | 13 | 14 steps, wide | Soaked, pushed | 16 | 4 s | Rolls 24 steps a second | A curling wall of water | A swelling wave |
| **Bubble**<br>*drift gentle bubble and protect* | defence | Takes one hit for you, from any side. | – | Yourself | Takes one hit | 18 | 12 s | At once | A bubble around you, which pops | Two soft pops |
| **Water jet**<br>*spray mighty river and splash* | attack | A stream of water for 2 seconds. Keep it aimed to soak the boss and push it back. | 15 | 10 steps, a line | Soaked, pushed | 18 | 6 s | At once, for 2 s | A stream with spray where it lands | Rushing water |

#### Nature

| Spell | Kind | What it does | Damage | Range | Leaves | Mana | Cooldown | Time to take effect | Looks like | Sounds like |
|---|---|---|---|---|---|---|---|---|---|---|
| **Thorn vines**<br>*climb tangled ivy and grip* | control | Vines burst up and hold the boss to the spot for 3 seconds. They stop a charge or a breach. | 13 | 14 steps, 2.5 around | Rooted for 3 seconds | 17 | 5 s | 0.3 s | Vines burst up and wrap the boss | Tearing wood |
| **Healing bloom**<br>*open tender blossom and heal* | support | A flower that heals everyone standing near it for 6 seconds. | – | 3.5 around you | Heals 15 | 22 | 13 s | Heals over 6 s | A glowing flower and a ring of petals | Three warm notes |
| **Sprout**<br>*plant tiny acorn and flourish* | attack | A little plant that throws acorns at the boss. Cast any Water spell to grow it into a tree. | 21 | Finds the boss | – | 18 | 13 s | First acorn after 1.6 s | A little plant, or a tree with Water | A pop and a high note |

Signature spells count as no element, so no boss is weak to them or resists them, and they don't merge. Their elements come from the build instead: each of the three adds its extra once a cast (see the second table below), and one element changes how the spell works.

## Elements

*From the code.*

| Element | Gives | Takes | In attack | In defence | Leaves | Resists | Fears | Strong against | Weak against |
|---|---|---|---|---|---|---|---|---|---|
| **Fire** | Spells are 8% stronger | 8 less health | Burst damage that keeps burning | A phoenix that gets you back up | Burning: 2 damage a second. Water puts it out. | Frost, Nature | Water, Wind | golem, titan, tree | dragon, kraken |
| **Stone** | 15 more health | 6% slower on your feet | Heavy hits that crack and trip | Shields and walls | Cracked stoneskin, and attacks broken off | Fire, Lightning | Water, Nature | titan | dragon, roc |
| **Wind** | 10% faster on your feet, and cooldowns are 10% shorter | Spells are 3% weaker | Pushes, and turns rocks around | Speed and more dodges | Pushed back | Stone, Nature | Lightning, Frost | roc, tree | golem |
| **Frost** | Your slows last 25% longer | The staff recharges 6% slower | Slows, then shatters | A snowman that draws attacks | Slowed: moves and attacks at half speed | Frost, Wind | Fire, Stone | dragon, roc | titan |
| **Lightning** | The staff recharges 8% faster | Spells cost 10% more mana | Instant hits that break attacks off | Stops a blow before it lands | Attack broken off | Wind, Water | Stone, Nature | golem, kraken | roc, tree |
| **Water** | Mana returns 20% faster, and 6 more health | Spells are 4% weaker | Waves that wash shots away | Bubbles | Soaked: lightning hits harder, slows last longer, fire cannot burn | Fire, Stone | Lightning, Frost | dragon | golem, titan, kraken |
| **Nature** | You heal 0.2 health a second | Spells are 3% weaker, and cooldowns are 10% longer | Roots and thorns that hold | Healing | Rooted: cannot walk or charge | Lightning, Water | Fire, Wind | golem, kraken | dragon, tree |

| Element | On a character’s spell that strikes | On one that helps |
|---|---|---|
| **Fire** | burns the boss for 2 seconds | your next spell hits 15% harder |
| **Stone** | hits 12% harder | a ward that takes 8 damage for you |
| **Wind** | pushes the boss back | 20% more speed for 3 seconds |
| **Frost** | slows the boss for 1.5 seconds | slows a boss that is close for 1.5 seconds |
| **Lightning** | a spark of lightning for 2 damage | the staff is ready 0.8 seconds sooner |
| **Water** | soaks the boss for 2 seconds | gives back 8 mana |
| **Nature** | heals you for 2 | heals you for 3 |

| Harmony | Elements | What it does |
|---|---|---|
| **Fanned flames** | Fire + Wind | What you set alight burns half as long again. |
| **Deep cold** | Frost + Water | Your slows last another 20% longer. |
| **Conductor** | Lightning + Water | Your lightning hits a soaked boss another 15% harder. |
| **Old roots** | Nature + Stone | You take 8% less damage. |
| **Jet stream** | Lightning + Wind | Your staff recharges another 8% faster. |
| **Spring tide** | Nature + Water | You receive 20% more healing. |
| **Last spark** | Fire + Lightning | You hit 15% harder once the boss is below half health. |
| **Rampart** | Frost + Stone | Your Shields and walls last 30% longer. |

Clashes: Fire + Water; Fire + Frost; Stone + Wind; Frost + Nature; Stone + Lightning

| Constellation | Elements | When attuned |
|---|---|---|
| **The Tempest** | Fire + Wind + Lightning | Lightning strikes the boss for 6, and your staff is ready at once. |
| **The Forge** | Fire + Stone + Water | A ward of tempered steel takes the next 18 damage. |
| **The Four Seasons** | Fire + Frost + Nature | Heals you for 10, slows the boss for 3 seconds and sets it alight. |
| **The High Peak** | Stone + Wind + Frost | A rockslide hits the boss for 14 and breaks off its attack. |
| **The Standing Stones** | Stone + Lightning + Nature | Roots hold the boss for 2 seconds and tear at it for 10. |
| **The Spring Rain** | Wind + Water + Nature | Heals you and friends close by for 10, and thaws any chill. |
| **The Polar Storm** | Frost + Lightning + Water | Soaks and slows the boss for 3 seconds and strikes it for 6. |

Every pair of elements is in exactly one constellation. Clashing elements both cost 15% more mana, and merging the two is worth 25% more.

**Attunement.** Letting go spells of all three elements within 14 seconds attunes you: your spells hit 15% harder for 8 seconds, or for 5 with a constellation, which also does what the table says. Then the chain rests for 8 seconds.

## Formulas

**Strength of an element spell in a build**, between 0.75 and 1.35:

```
character power × (1 + the elements' power added up + 0.10 if favoured − 0.10 if strained)
```

**Strength of a signature spell**, with the same limits: `character power × (1 + the elements' power added up + 0.12 with Stone if it strikes)`.

**Strength of one cast**, fixed when it reaches the staff:

```
accuracy (0.75 to 1.25) × 1.5 if great × 0.5 if it came out weak × strength in the build
```

**Letting it go** multiplies that by `1 + bonuses`. Bonuses add up and stop at 50%:

| Bonus | Size | Used up |
|---|---|---|
| Momentum (Arlo, after a dodge) | 20% for 2.5 s | by the next spell |
| Patience (Sable, for a held spell) | 4% a second, 20% at most | with that spell |
| Kindled (Fire on a helping spell) | 15% for 8 s | by the next spell |
| Attuned | 15% for 5 or 8 s | when it runs out |
| Beside a Great lighthouse | 10% | when you leave |

An Overcharge (× 1.75) and merging (× 1.5, or × 1.875 for a clash) are applied on their own, as they were before there were characters.

**Damage to the boss**: `cast strength × the spell's damage × the boss's weakness × 1.5 for lightning on a soaked boss (1.65 with Conductor) × its own defence × 1.2 if it is open × 1.15 with Last spark below half health`.

**Damage to a wizard**: `the blow × elements × 0.7 with Bark skin × 0.65 from a blinded boss`, and never less than 40% of the blow. *Elements* is 1, less 0.12 for each of the build's elements that resists the blow, plus 0.12 for each that fears it, less 0.08 with Old roots, kept between 0.7 and 1.35. A ward takes what is left before health does.

**Mana cost**: `cost × (1 + 0.10 with Lightning + 0.20 if strained + 0.15 if it clashes)`, rounded. A signature spell only pays Lightning's part.
**Cooldown**: `cooldown × (1 + 0.10 with Nature − 0.10 with Wind)`.
**Recharge of the staff**: `(2.5 s − 0.4 s for each accurate cast in a row, up to three) × (1 − 0.08 with Lightning + 0.06 with Frost − 0.08 with Jet stream)`.

What attacks count as: the golem's are stone, the dragon's fire, the titan's frost, the roc's wind (its beam and bolts are lightning), the tree's nature and the kraken's water.

### Stacking

- The same boon again only makes it last until the later end. A bigger ward takes the place of a smaller one. They never add up.
- One Bark skin, one Doom mark, one Life tether and one Parry at a time for each wizard, and one Doom mark on the boss for the whole team. Two lanterns and two mines at most.
- Two Hearts of the forest, or two Life tethers, do not heal the same friend twice as fast.
- What a Doom mark gives back doesn't count towards a Doom mark. Attunement effects don't count towards a chain.
- An ultimate can't be cast in the first 15 seconds of a fight.

## Which elements suit whom

*From the code.* ▲ favoured, ▼ strained. The spells named are the character's own that this set changes. **Bold** is a constellation.

| Elements | Helps | Costs | Arlo | Sable | Linden | Wick |
|---|---|---|---|---|---|---|
| Fire + Stone + Wind | Fanned flames | Stone + Wind | ▲▲▼ Rune volley, Runestorm | Doom mark | ▲▼ Stag spirit, Heart of the forest | ▲ Lantern turret, Clockwork mine, Great lighthouse |
| Fire + Stone + Frost | Rampart | Fire + Frost | ▲▼ Runestorm | ▲ Still hour, Doom mark | ▲▼ Stag spirit, Bark skin | ▲ Lantern turret, Clockwork mine |
| Fire + Stone + Lightning | Last spark | Stone + Lightning | ▲▼ Blade dash, Runestorm | Doom mark, Eclipse | ▲▼ Stag spirit | ▲▲ Lantern turret, Blinding flare, Clockwork mine |
| Fire + Stone + Water | **The Forge** | Fire + Water | ▲▼ Runestorm | ▲ Doom mark, Rewind | ▲▼ Stag spirit, Life tether | ▲▼ Lantern turret, Clockwork mine |
| Fire + Stone + Nature | Old roots | – | ▲▼ Parry, Runestorm | ▼ Doom mark | ▲▲▼ Stag spirit | ▲ Lantern turret, Clockwork mine |
| Fire + Wind + Frost | Fanned flames | Fire + Frost | ▲▲ Rune volley, Runestorm | ▲ Still hour, Doom mark | ▼ Bark skin, Heart of the forest | ▲ Lantern turret, Great lighthouse |
| Fire + Wind + Lightning | Fanned flames, Jet stream, Last spark, **The Tempest** | – | ▲▲ Blade dash, Rune volley, Runestorm | Doom mark, Eclipse | ▼ Heart of the forest | ▲▲ Lantern turret, Blinding flare, Great lighthouse |
| Fire + Wind + Water | Fanned flames | Fire + Water | ▲▲ Rune volley, Runestorm | ▲ Doom mark, Rewind | ▼ Life tether, Heart of the forest | ▲▼ Lantern turret, Great lighthouse |
| Fire + Wind + Nature | Fanned flames | – | ▲▲ Rune volley, Parry, Runestorm | ▼ Doom mark | ▲▼ Heart of the forest | ▲ Lantern turret, Great lighthouse |
| Fire + Frost + Lightning | Last spark | Fire + Frost | ▲ Blade dash, Runestorm | ▲ Still hour, Doom mark, Eclipse | ▼ Bark skin | ▲▲ Lantern turret, Blinding flare |
| Fire + Frost + Water | Deep cold | Fire + Water, Fire + Frost | ▲ Runestorm | ▲▲ Still hour, Doom mark, Rewind | ▼ Bark skin, Life tether | ▲▼ Lantern turret |
| Fire + Frost + Nature | **The Four Seasons** | Fire + Frost, Frost + Nature | ▲ Parry, Runestorm | ▲▼ Still hour, Doom mark | ▲▼ Bark skin | ▲ Lantern turret |
| Fire + Lightning + Water | Conductor, Last spark | Fire + Water | ▲ Blade dash, Runestorm | ▲ Doom mark, Rewind, Eclipse | ▼ Life tether | ▲▲▼ Lantern turret, Blinding flare |
| Fire + Lightning + Nature | Last spark | – | ▲ Blade dash, Parry, Runestorm | ▼ Doom mark, Eclipse | ▲▼ | ▲▲ Lantern turret, Blinding flare |
| Fire + Water + Nature | Spring tide | Fire + Water | ▲ Parry, Runestorm | ▲▼ Doom mark, Rewind | ▲▼ Life tether | ▲▼ Lantern turret |
| Stone + Wind + Frost | Rampart, **The High Peak** | Stone + Wind | ▲▼ Rune volley | ▲ Still hour | ▲ Stag spirit, Bark skin, Heart of the forest | Clockwork mine, Great lighthouse |
| Stone + Wind + Lightning | Jet stream | Stone + Wind, Stone + Lightning | ▲▼ Blade dash, Rune volley | Eclipse | ▲ Stag spirit, Heart of the forest | ▲ Blinding flare, Clockwork mine, Great lighthouse |
| Stone + Wind + Water | – | Stone + Wind | ▲▼ Rune volley | ▲ Rewind | ▲ Stag spirit, Life tether, Heart of the forest | ▼ Clockwork mine, Great lighthouse |
| Stone + Wind + Nature | Old roots | Stone + Wind | ▲▼ Rune volley, Parry | ▼ | ▲▲ Stag spirit, Heart of the forest | Clockwork mine, Great lighthouse |
| Stone + Frost + Lightning | Rampart | Stone + Lightning | ▼ Blade dash | ▲ Still hour, Eclipse | ▲ Stag spirit, Bark skin | ▲ Blinding flare, Clockwork mine |
| Stone + Frost + Water | Deep cold, Rampart | – | ▼ | ▲▲ Still hour, Rewind | ▲ Stag spirit, Bark skin, Life tether | ▼ Clockwork mine |
| Stone + Frost + Nature | Old roots, Rampart | Frost + Nature | ▼ Parry | ▲▼ Still hour | ▲▲ Stag spirit, Bark skin | Clockwork mine |
| Stone + Lightning + Water | Conductor | Stone + Lightning | ▼ Blade dash | ▲ Rewind, Eclipse | ▲ Stag spirit, Life tether | ▲▼ Blinding flare, Clockwork mine |
| Stone + Lightning + Nature | Old roots, **The Standing Stones** | Stone + Lightning | ▼ Blade dash, Parry | ▼ Eclipse | ▲▲ Stag spirit | ▲ Blinding flare, Clockwork mine |
| Stone + Water + Nature | Old roots, Spring tide | – | ▼ Parry | ▲▼ Rewind | ▲▲ Stag spirit, Life tether | ▼ Clockwork mine |
| Wind + Frost + Lightning | Jet stream | – | ▲ Blade dash, Rune volley | ▲ Still hour, Eclipse | Bark skin, Heart of the forest | ▲ Blinding flare, Great lighthouse |
| Wind + Frost + Water | Deep cold | – | ▲ Rune volley | ▲▲ Still hour, Rewind | Bark skin, Life tether, Heart of the forest | ▼ Great lighthouse |
| Wind + Frost + Nature | – | Frost + Nature | ▲ Rune volley, Parry | ▲▼ Still hour | ▲ Bark skin, Heart of the forest | Great lighthouse |
| Wind + Lightning + Water | Conductor, Jet stream | – | ▲ Blade dash, Rune volley | ▲ Rewind, Eclipse | Life tether, Heart of the forest | ▲▼ Blinding flare, Great lighthouse |
| Wind + Lightning + Nature | Jet stream | – | ▲ Blade dash, Rune volley, Parry | ▼ Eclipse | ▲ Heart of the forest | ▲ Blinding flare, Great lighthouse |
| Wind + Water + Nature | Spring tide, **The Spring Rain** | – | ▲ Rune volley, Parry | ▲▼ Rewind | ▲ Life tether, Heart of the forest | ▼ Great lighthouse |
| Frost + Lightning + Water | Deep cold, Conductor, **The Polar Storm** | – | Blade dash | ▲▲ Still hour, Rewind, Eclipse | Bark skin, Life tether | ▲▼ Blinding flare |
| Frost + Lightning + Nature | – | Frost + Nature | Blade dash, Parry | ▲▼ Still hour, Eclipse | ▲ Bark skin | ▲ Blinding flare |
| Frost + Water + Nature | Deep cold, Spring tide | Frost + Nature | Parry | ▲▲▼ Still hour, Rewind | ▲ Bark skin, Life tether | ▼ |
| Lightning + Water + Nature | Conductor, Spring tide | – | Blade dash, Parry | ▲▼ Rewind, Eclipse | ▲ Life tether | ▲▼ Blinding flare |

No set of three is forbidden. The drawbacks are a clash, a strained element, and the blows two of your elements both fear.

## Balance

### How it was measured

`npm run balance` plays complete fights with the real rules. A simulated player walks, dodges some of the blows they see coming, picks the spell that is worth most at that moment, and lets it go when it reaches. There are four of them:

| Player | Accuracy | One cast every | Dodges |
|---|---|---|---|
| New | 70% | 5.5 s | 35% |
| Middling | 80% | 4.5 s | 60% |
| Quick (draws, and is limited by the staff's recharge) | 88% | 2.7 s | 75% |
| Merging (always merges two spells) | 80% | 4.5 s | 60% |

Three numbers are compared: the share of fights **won**, the **time** a win takes, and the **margin**, which runs from −1 to 1. After a win it is the share of health left, and after a loss the share of health the boss had left, below zero.

The last run played all 140 builds against all six bosses, three times for each of the four players: 10,080 fights, and 2,520 more without a character to compare with.

### Results

Each cell is the share of fights won, and the time of a win.

| | New | Middling | Quick | Merging | All, won |
|---|---|---|---|---|---|
| Arlo | 30%, 121 s | 91%, 89 s | 100%, 54 s | 80%, 106 s | 75% |
| Sable | 29%, 113 s | 90%, 89 s | 100%, 50 s | 69%, 116 s | 72% |
| Linden | 37%, 168 s | 96%, 115 s | 99%, 64 s | 77%, 145 s | 77% |
| Wick | 28%, 128 s | 94%, 88 s | 100%, 49 s | 82%, 108 s | 76% |
| *Without a character* | 1%, 133 s | 70%, 104 s | 99%, 45 s | 47%, 103 s | 54% |

The goal was that no character is more than 15% from the average. They are within 4.4% of it. Of the 140 builds the weakest wins 54% of its fights and the strongest 92%, over all four players. None is hopeless and none always wins.

| Boss | Arlo | Sable | Linden | Wick |
|---|---|---|---|---|
| Stone golem | 67% | 65% | 71% | 59% |
| Fire dragon | 73% | 72% | 80% | 78% |
| Frost titan | 80% | 73% | 87% | 83% |
| Storm roc | 84% | 81% | 80% | 85% |
| Ancient tree | 72% | 68% | 67% | 77% |
| Tide kraken | 76% | 72% | 78% | 73% |

| Element | Won | Time of a win | Health left |
|---|---|---|---|
| Nature | 79% | 105 s | 72% |
| Stone | 78% | 97 s | 65% |
| Frost | 76% | 99 s | 64% |
| Fire | 76% | 80 s | 61% |
| Lightning | 73% | 87 s | 61% |
| Water | 73% | 102 s | 65% |
| Wind | 71% | 96 s | 61% |

What the elements are good for shows in the times. Fire and Lightning builds end fights soonest, with less health left. Nature and Water builds take longest and keep more of it.

**Teams.** All 65 parties of two to four characters, with elements drawn by lot, 12 fights each for new and for middling players. Each cell is the share won, the time of a win and the health left:

| | New players | Middling players |
|---|---|---|
| Two | 81%, 139 s, 32% left | 99%, 91 s, 54% left |
| *Two without characters* | 15%, 232 s, 45% left | 83%, 120 s, 40% left |
| Three | 92%, 143 s, 40% left | 99%, 89 s, 63% left |
| *Three without characters* | 50%, 203 s, 39% left | 90%, 110 s, 45% left |
| Four | 95%, 132 s, 48% left | 100%, 85 s, 69% left |
| *Four without characters* | 65%, 192 s, 40% left | 88%, 108 s, 49% left |
| Teams with Arlo | 90%, 138 s, 41% left | 99%, 88 s, 61% left |
| Teams with Sable | 93%, 127 s, 43% left | 100%, 82 s, 63% left |
| Teams with Linden | 94%, 140 s, 50% left | 100%, 89 s, 77% left |
| Teams with Wick | 95%, 135 s, 43% left | 100%, 86 s, 64% left |
| Four Lindens | 83%, 161 s, 81% left | 100%, 104 s, 93% left |

**Single spells.** The same fights with one spell cast whenever it is ready, against never. If repeating one spell were the best thing to do, it would stand out here. A spell's margin is what it gains or loses against the other things the wizard could have cast.

| Character’s spell | Margin | Won: never cast → always cast |
|---|---|---|
| Life tether | +0.34 | 51% → 75% |
| Lantern turret | +0.27 | 53% → 76% |
| Heart of the forest | +0.23 | 51% → 69% |
| Blade dash | +0.18 | 58% → 75% |
| Eclipse | +0.16 | 47% → 64% |
| Runestorm | +0.15 | 49% → 60% |
| Clockwork mine | +0.14 | 63% → 76% |
| Still hour | +0.07 | 63% → 64% |
| Great lighthouse | +0.03 | 62% → 63% |
| Parry | +0.03 | 57% → 60% |
| Rewind | +0.02 | 61% → 62% |
| Stag spirit | 0.00 | 69% → 67% |
| Bark skin | −0.02 | 68% → 62% |
| Doom mark | −0.09 | 64% → 55% |
| Blinding flare | −0.10 | 69% → 60% |
| Rune volley | −0.17 | 60% → 49% |

The 21 spells of the elements all lose from this, from −0.04 for Healing bloom to −0.73 for Ice lance, apart from Bubble (+0.13). So nobody gets far by repeating one of them. Most of the characters’ own spells gain, which is what makes the characters different, but on their cooldowns they can’t be repeated for long.

### What was changed

| Found | Changed |
|---|---|
| Linden won 81% of a new player's fights, and the others 13% to 48%. They ended a middling player's fights with 96% health left. | Health 120 → 110. Overgrowth's ward 20 → 15. Life tether 18 → 14 damage, and heals its caster 11 → 4. Heart of the forest heals 28 → 21. Stag spirit's cooldown 8 → 10 s. |
| Several Lindens healed the same friend at once. Four of them won 92% of a new team's fights with 85% health left. | Two of the same healing spell no longer add up. |
| Wick won 13% of a new player's fights. Spare parts did nothing at a chanting pace, where mana hardly ever runs out. | A used-up device also gives a ward of 7. Lantern 20 → 22 damage, Mine 17 → 19, Flare 8 → 10, and a blinded boss hurts 35% less, not 30%. |
| Sable won 21% of a new player's fights. A Doom mark was worth less than a Fireball unless a whole team hit the boss. | Health 85 → 95, strength 105% → 110%. Doom mark gives back 40%, not a third, and at least 10. Rewind heals 25 → 30. Eclipse 35 → 40 damage. Stone, not Lightning, is suggested as their third element. |
| Arlo's Blade dash was seldom worth a cast, and Runestorm did a third of all their damage. | Blade dash 13 → 15 damage, Rune volley 18 → 20, Runestorm 48 → 40. |
| Nature was the best element and Wind and Water the worst. | Nature: healing 0.35 → 0.2 a second, spells 3% weaker, and heals 3, not 4, on a helping spell. Wind: speed 8% → 10%, cooldowns 10% shorter, spells 3% weaker, not 5%. Water: 6 more health, spells 4% weaker, not 6%. Spring tide's healing 30% → 20%. |

### Limits and exploits

`tests/build-chaos.test.ts` puts all 140 builds in teams of four and lets them cast at random, without recharge or cooldowns, about 27,600 times. No number leaves its limits, effects never pile up, and all of them end. The hardest single blow was 126, a great, merged spell with every bonus on a weak boss. That is less than half of the weakest boss’s 260 health.

Tests also hold these down: bonuses stop at 50%; the same effect twice counts once; a Doom mark never feeds itself; a refused, fizzled or misfired cast costs no mana and no cooldown, and uses up no bonus; the server refuses spells from outside a build, early casts and casts without mana, whatever the browser says.

## Speed

The target was 3 to 4 ms for the work of casting: from the end of the input to the end of the game's rules. It was a target to check, not a promise. These are measurements from one home computer (8 processor threads, Windows 11), so another computer will give other numbers.

### What is counted

| Counted | Not counted, and about how long it takes |
|---|---|
| Reading the rune, or judging the words of the chant | Turning sound into words. This happens in a separate worker while you speak, and finishes just after you let go of E. |
| Checking mana, cooldown and recharge, and rolling the odds | The staff's recharge, 1.3 to 2.5 s before elements change it, which is a rule of the game |
| Paying for the cast and putting it on the staff | Animations |
| Bonuses, elements, twists, wards, statuses and hits when it is let go | Flight and build-up, from nothing to about 1.7 s (see the spell tables) |
| One full step of the fight | Drawing the frame, the network, and the match server's answer |

### The rules alone

`npm run bench`, Node 24, milliseconds. 95% means that 95 of 100 were at least this fast.

| | Average | Middle | 95% | 99% | Slowest |
|---|---|---|---|---|---|
| Read a drawn rune | 0.100 | 0.096 | 0.146 | 0.231 | 0.785 |
| Read a spoken chant | 0.027 | 0.025 | 0.032 | 0.054 | 0.263 |
| Check the cast, roll its odds, pay for it | 0.001 | 0.001 | 0.002 | 0.003 | 0.723 |
| Let it go: bonuses, elements, hits and one step | 0.004 | 0.003 | 0.008 | 0.019 | 0.944 |
| **All of it, from a drawn rune to its effect** | **0.108** | **0.105** | **0.154** | **0.240** | **0.722** |
| **All of it, from the words of a chant to its effect** | **0.034** | **0.031** | **0.043** | **0.067** | **0.623** |
| Heavy battle: one step, nobody casting | 0.036 | 0.031 | 0.063 | 0.106 | 0.448 |
| Heavy battle: four wizards each cast and let go two spells at once | 0.067 | 0.060 | 0.103 | 0.203 | 0.626 |

### The rules in Chrome

`npx playwright test casting --project=look`. Chrome's clock only counts in steps of 0.1 ms. The slower computer is Chrome's own setting that slows the processor down four times.

| | This computer: middle, 95%, slowest | Four times slower: middle, 95%, slowest |
|---|---|---|
| From a drawn rune to its effect | 0.1, 0.3, 0.6 | 0.5, 1.4, 7.9 |
| From the words of a chant to its effect | 0.0, 0.1, 0.5 | 0.1, 0.3, 4.8 |
| Heavy battle: four wizards each cast and let go two spells at once | 0.1, 0.2, 0.7 | 0.4, 1.3, 8.5 |

### A cast in the real game

The same test then casts 96 spells in the finished game with the mouse. This also counts the sounds and the writing on the screen, which the rules alone don't have.

| | This computer: middle, 95%, slowest | Four times slower: middle, 95%, slowest |
|---|---|---|
| Letting go of the button: reading the rune and checking the cast | 0.3, 0.8, 4.0 | 1.1, 7.4, 8.4 |
| The frame that casts it, without drawing | 1.1, 2.6, 4.7 | 3.6, 10.0, 15.8 |
| The frame that casts it, with drawing | 4.7, 8.0, 8.8 | 15.6, 37.2, 48.7 |
| Any other frame, with drawing | 4.4, 8.3, 22.1 | 14.8, 38.1, 97.4 |

### Verdict

- **The rules meet the target with room to spare**, also with four wizards casting at once. The slowest of all in Node was under 1 ms. On the slowed-down processor 95% took under 1.5 ms, but single casts reached 8.5 ms.
- **The whole cast in the real game**, with sounds and writing, usually takes about 1.4 ms on this computer (0.3 + 1.1). The two 95% figures add up to 3.4 ms. A few casts took longer than 4 ms.
- **On a computer four times slower** the whole cast usually takes about 5 ms, so the target is not met there once sounds and writing are counted.

### What was done for speed

| Done | Why |
|---|---|
| A build is worked out once and kept. A wizard only carries its number. | Bonuses are looked up, not worked out for each cast. |
| Boons and cooldowns hold the moment they end | Nothing has to be counted down each frame. |
| Only the 13 spells of the build are compared | Less to read, and fewer mix-ups. |
| The rune reader reuses its working memory | It makes no garbage for the browser to clear up in the middle of a fight. |
| Drawing a rune no longer asks the page how big it is | It forced the browser to lay out the whole page there and then, 74 times in one rune. |
| The list of spells is only made again when it changes | It was rebuilt at every cast. |

The last two were found by measuring the real game. They brought the frame that casts, without drawing, from 2.9 to 1.1 ms (middle), from 6.2 to 2.6 ms (95%) and from 13.2 to 4.7 ms (slowest). Not all of that is saved: the browser still lays out the page later in the same frame. Counting that, a casting frame went from about 10.0 to 9.4 ms, which is within what differs from one run to the next.

## Tests

| What | How | Result |
|---|---|---|
| Rules, builds, stacking, limits, edge cases | `npm test` | 642 tests in 32 files, all passed |
| The game in a browser: choosing, casting by voice and rune, all bosses, teams of up to four | `npm run e2e -- --workers=2` | 91 tests. In the last full run 90 passed and one failed. The fault was in that test, which allowed too little time on a busy computer. It was corrected, and then passed 8 times out of 8 (twice for each character). |
| All 140 builds casting at random, about 27,600 casts | `tests/build-chaos.test.ts` | No limit broken, nothing endless |
| Every character chant, spoken by two voices at three levels of noise | `tests/e2e/voice-characters.spec.ts` | All 16 read correctly in quiet and in moderate noise. In loud noise a chant is read correctly or is a free retry, and never becomes another spell. |
| 12,600 solo fights, 65 kinds of team, each of the 37 spells | `npm run balance` | See Balance |
| Speed | `npm run bench` and the Chrome test above | See Speed |

## Known limits

- **Simulated players aren't people.** They choose by simple rules, never learn a boss and don't plan combinations. The numbers show large differences between builds well, and small ones badly. Real fights should decide further changes.
- **Characters make fights easier** than the wizard without one, most of all for new players: about 3 of 10 fights won instead of 1 of 100. A quick player's fastest builds win in about 32 seconds. The bosses were not made harder for this.
- **Linden is the safest and slowest**, and several Lindens together are the safest team, though no longer the one that wins most.
- **Wind, Water and Lightning builds win a little less** (71% to 73%) than Nature and Stone builds (79% and 78%).
- **The first frame of a released spell draws more**, because its shapes are made then. While profiling, that took 5 to 6 ms as a rule and up to 25 ms, so a slow computer can miss a frame there.
- **Speed was measured on one computer**, with the slower one imitated by Chrome. No phone was measured.
- **The spoken chants were tested with computer voices**, not with people.
- **Playing with friends needs the new match server.** An old copy of the game that is still open in a tab keeps playing as the wizard without a character.

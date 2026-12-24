# Characters, three-element builds and signature spells

Requested on 24 December 2026: four playable characters, each with its own spells; exactly three of the seven elements per player, with real advantages and drawbacks; rules for how elements help and hurt each other; spellcasting logic within 3 to 4 ms; balance, tests and documentation. Nothing that works today may break.

> The numbers below are the ones the work started from. Balancing changed some of them. The final numbers, and every change, are in [characters-and-elements.md](../../characters-and-elements.md).

## What a build is

A **build** is one character and exactly three different elements: 4 × 35 = 140 builds. Each is worked out once into a **loadout**, a table of plain numbers, and a wizard only carries the loadout's number (`kit`). `kit: -1` is the old neutral wizard with all 21 spells. Tests and old copies of the game that are still open in a tab use it. The real game always asks for a build.

A wizard can cast 13 spells: nine from their elements and four of their own. The voice recogniser and the rune reader only look for those, which makes both faster and harder to confuse.

## Rules that keep it fair

1. **Every choice has a price.** An element always gives one thing and takes another. Every attack element is resisted by two elements and feared by two.
2. **Bonuses add and are capped.** They never multiply each other. A cast's temporary bonuses stop at +50%, a loadout's damage stays within 0.75 to 1.35 for each spell, and damage taken within 0.7 to 1.35.
3. **The same effect refreshes and never stacks.** A second Bark skin restarts the clock.
4. **Nothing feeds itself.** Damage from a Doom mark does not fill a Doom mark, and a triggered effect never triggers another.
5. **Times are moments, not countdowns.** Cooldowns and buffs store when they end, so nothing has to be counted down each frame.

## Resources

- **Mana**: 100 to start with, about 6 back each second. It is spent when a spell reaches the staff. A fizzle or misfire costs none.
- **Cooldown**: each spell has its own, starting when it reaches the staff.
- A spell that is not ready, or that there is not enough mana for, is refused with a reason. That costs nothing and does not break a streak.
- The staff's own recharge stays as it was.

## Elements

| Element | Gives | Takes | Resists | Fears |
|---|---|---|---|---|
| Fire | +8% damage | −8 health | frost, nature | water, wind |
| Stone | +15 health | −6% speed | fire, lightning | water, nature |
| Wind | +8% speed | −5% damage | stone, nature | lightning, frost |
| Frost | slows last 25% longer | recharge 6% slower | frost, wind | fire, stone |
| Lightning | recharge 8% faster | spells cost 10% more mana | wind, water | stone, nature |
| Water | mana returns 20% faster | −6% damage | fire, stone | lightning, frost |
| Nature | heals 0.35 a second | cooldowns 10% longer | lightning, water | fire, wind |

Resisting takes 12% off a blow of that element, and fearing adds 12%. The same element can be resisted by one part of a build and feared by another, and then they cancel out.

**Harmonies** (two elements that help each other): fire + wind, frost + water, lightning + water, nature + stone, lightning + wind, nature + water, fire + lightning, frost + stone.
**Clashes** (two that fight): fire + water, fire + frost, stone + wind, frost + nature, stone + lightning. Both elements' spells cost 15% more mana, but merging the two hits 25% harder.
**Constellations**: every set of three that contains a special line gets a special attunement. There are seven, placed so that every pair of elements is in exactly one.

**Attunement**: letting go spells of all three of your elements within 14 seconds makes you attuned (+15% damage for 5 seconds). A constellation adds its own effect. After that the chain rests for 8 seconds.

## Characters

| | Role | Favours | Strained | Passive |
|---|---|---|---|---|
| **Arlo, the Rune Runner** | Skirmisher | fire, wind | stone | *Momentum*: after a dodge the next spell hits 20% harder |
| **Sable, the Veiled Oracle** | Controller | frost, water | nature | *Patience*: spells held on the staff grow up to 20% |
| **Linden, the Grove Warden** | Guardian | nature, stone | fire | *Overgrowth*: healing past full becomes a ward of up to 20 |
| **Wick, the Lamplighter** | Tinkerer | lightning, fire | water | *Spare parts*: a device that ends gives back 8 mana |

Favoured elements are 10% stronger. A strained one is 10% weaker and costs 20% more mana.

## Signature spells

Four each, the last being an ultimate. They are **arcane**: no boss is weak to them or resists them, and they don't merge. Instead every signature spell carries a small extra from each of the three chosen elements (a *rider*), and one particular element changes how it works (a *twist*). So the same character plays differently with different elements.

## How it is built

- `src/spells.ts` lists the 16 signature spells beside the 21 others, with a chant and rune each.
- `src/game/characters.ts` holds who the characters are, `src/game/attunement.ts` what the elements do to each other, `src/game/loadout.ts` works out a build, and `src/game/signatures.ts` runs the signature spells.
- `cast`, `release`, `hurtGolem` and `hurtPlayer` stay the only ways to cast, let go, deal and take damage. Each gains one small lookup.
- Online, the player's build goes in the greeting and in a new `build` message. The server checks it and never trusts the browser about mana or cooldowns.
- The choosing screen shows the chosen character in 3D, live, with the numbers of the build beside it.

## Speed target

3 to 4 ms from the end of the input (the last point of a rune, or the recognised words) to the end of the game logic. It does not include decoding speech, animation, flight time, network time, drawing the frame or the server's answer. It is measured by `npm run bench`, and the result is written down whatever it is.

## Balance target

Simulated players fight all six bosses with all 140 builds. No character should be more than about 15% from the average, no build should win everything, and no build should be hopeless. What is changed along the way is recorded in `docs/characters-and-elements.md`.

## Approaches considered

1. **Percent bonuses on the old wizard.** Little work, but the characters would only differ in numbers. The request rules this out.
2. **A general scripting system for spells and effects.** Flexible, but slow to run, hard to test and far more than 16 spells need.
3. **Compiled loadouts and one function per signature spell, inside the existing effect system.** Chosen: it uses what is there, stays fast, and works on the match server unchanged.

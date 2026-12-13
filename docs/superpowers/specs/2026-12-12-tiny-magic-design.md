# Tiny Magic: design for the first playable version

Status: approved on 12 December 2026. Items marked **(my call)** were proposals, approved with the rest.

## What it is and why

Tiny Magic is a browser wizard game where you cast spells by speaking chants or drawing runes. How well you do it sets the odds that the spell works, weakens, changes or fails. Casting should feel like a skill you improve at.

It takes spoken spells from Meowgic and spectacle from Small Magic, and avoids the problems found in our audit of both. It is an original game with its own code and art, so it can be published anywhere.

**The first version succeeds if** a new player can learn a chant, win a fight, and feel that failed casts were their own mistakes.

## Goals

- All five spells can be spoken or drawn, and either method alone is enough to finish the game.
- Failures are understandable: the game shows what it heard or saw, and what was missing.
- Changed spells follow rules that players can discover and repeat.
- It runs smoothly on a laptop without a dedicated graphics card.

## Not in the first version

Online play, bosses, phone controls, controller support, accounts, leaderboards, renaming spells and other languages.

## Must never happen

- A clean cast fails by chance.
- A player is punished for their accent, voice or microphone, or for background noise.
- Voice recordings leave the player's computer or get saved.
- A loading screen hangs without an explanation.
- Code, art or sound is copied from Small Magic or Meowgic.

## The game

One small round arena, seen from behind the wizard. Nobody can fall off the edge. **(my call)**

1. **Practice.** A target dummy and an on-screen spellbook. The player casts each spell once. This can be skipped.
2. **Fight.** One enemy, a stone golem, beaten in about 2 to 4 minutes.
3. **Result.** Win or lose, with time, casts, average accuracy and changed spells discovered. "Try again" restarts at once, without reloading.

Discovered changed spells are written into the spellbook and kept between visits on that computer.

### Controls (my call)

| Action | Control |
|---|---|
| Move | W A S D |
| Look and aim | Mouse |
| Dodge | Shift |
| Chant | Hold E, speak, let go |
| Draw a rune | Hold the right mouse button and draw one stroke |
| Release the first held spell | Left mouse button |
| Release both held spells at once (added 2026-12-13) | Space |
| Spellbook | Tab |
| Pause | Esc |

### Casting, then releasing (my call)

A chant takes about two seconds, which is too slow to block an attack you have just seen. So casting and releasing are separate:

1. The player chants or draws. The result is decided and shown.
2. A successful spell waits on the staff, glowing in its colour, for up to 12 seconds.
3. A click releases it where the player is aiming.

Only one spell can wait at a time, and a new successful cast replaces it. A fizzle leaves the waiting spell alone. While drawing, the camera holds still and the world runs at 30% speed. Players can keep moving while chanting, at 60% speed.

## Spells

Chants use real dictionary words, because the voice recogniser needs them.

| Spell | Chant | Rune | Effect |
|---|---|---|---|
| Fireball | rise bright flame and burn | Triangle | Explodes on impact, then burns for a short time |
| Shield | stand strong stone and guard | Circle | Blocks damage from the front for 5 seconds |
| Wind | blow wild wind and push | Wave | Pushes the enemy back and deflects thrown rocks |
| Frost | fall cold frost and freeze | Star | Slows the enemy for 4 seconds |
| Lightning | strike swift storm and break | Zigzag | Instant hit that interrupts an attack being prepared |

Wind's rune changes from a spiral to a two-hump wave **(my call)**, because half a spiral was accepted as a whole one in the test.

Adding "great" to a chant gives 50% more size and strength, but the spell takes one extra second to become ready. Runes get the same effect when drawn larger than half the screen height. **(my call)**

### Changed spells

Each pair of spells has one mixed result, in either direction:

| Pair | Result | Effect |
|---|---|---|
| Fire + Frost | Steam cloud | Hides the player; the enemy's attacks miss more |
| Fire + Shield | Lava wall | A wall that burns what touches it |
| Fire + Wind | Fire whirl | A moving column of fire |
| Fire + Lightning | Blast | A large, short-range explosion |
| Frost + Shield | Ice wall | A wall that slows what touches it |
| Frost + Wind | Blizzard | Slows and slightly hurts everything in an area |
| Frost + Lightning | Hail | Several small hits from above |
| Shield + Wind | Sandstorm | Interrupts and pushes back |
| Shield + Lightning | Falling rocks | Delayed heavy damage in a marked circle |
| Wind + Lightning | Tornado | Pulls the enemy in and holds it briefly |

For chants, swapping in a word from another spell selects the pair. If several are swapped, the element word decides, then the final word, then the first one heard. For runes, a drawing that sits between two shapes selects the pair.

## How accuracy works

**Chants.** Points are given for the right words in the right order: element 2, final word 1.5, first word 1.25, adjective 1, "and" 0.25. Accuracy is points out of 6, minus 5% for each unrelated extra word. Pronunciation is never scored.

**Runes.** The stroke is smoothed and compared with ideal shapes. Size, position, direction and a small tilt don't matter.

### The odds

These are the odds from the casting test, which felt fair.

| Accuracy | Normal cast | Cast with a changed word or mixed rune |
|---|---|---|
| 90–100% | Always works | Always the changed spell |
| 60–89% | Works 60% to 95% of the time. Failures are 70% weak, 30% fizzle. | Changed spell 88% to 98% of the time, otherwise a fizzle |
| 30–59% | Works 10% to 50% of the time. Failures are 30% misfire, 70% fizzle. | Same, with the changed spell in place of the normal one |
| Under 30% | Fizzles | Fizzles |

- **Weak:** half strength and duration.
- **Misfire:** the spell goes off at the player's feet at 25% strength. It can hurt but never defeat the player. **(my call)**
- **Fizzle:** no effect, with a one-second pause before the next cast. **(my call)**

### Free retries

The game says it couldn't judge the cast, and charges nothing, when:
- it heard no spell words, or most of what it heard wasn't spell words;
- its average confidence in the words was under 55%;
- accuracy was under 90% and speech was less than 3 times louder than the background;
- a stroke was too short to read.

After three free retries in a row, it suggests drawing instead. **(my call)**

## The enemy (my call)

The golem has three attacks. Each has a clear warning of at least 1.5 seconds, so a ready spell or a dodge is always a fair answer.

| Attack | Warning | Answers |
|---|---|---|
| Ground slam | Raises both fists | Dodge, Shield, Wind |
| Rock throw | Tears a rock from the ground | Shield, Wind, dodge |
| Charge | Scrapes the ground | Lightning, Frost, dodge |

At half health it attacks 25% faster. The player can take five full hits. Exact damage numbers are for the builder to tune against the 2 to 4 minute target.

## What the player sees

```
 You  ■■■■□                                    Golem ■■■■■■□□

                       (arena)

                          +

 Ready: FIREBALL  9s
 Heard: [rise] [bright] [flame] [and] (burn)      Accuracy 75%
 Works 78%   Weak 16%   Fizzles 7%
```

After each cast, the words heard, accuracy, odds and result show for three seconds. Every result also has its own sound and text, so colour is never the only signal. Settings cover volume, mouse speed, screen shake, flashes, graphics quality and larger text.

## Look and sound (my call)

A small floating island at dusk with bold, simple shapes, few textures and glowing spell effects. This suits the name and keeps it fast. Art is made in code or from free-licensed sources, each recorded in a credits file.

## Loading

- The game must be playable by drawing before the voice download finishes. The first load, without voice, stays under 8 MB.
- The voice files, about 41 MB, download in the background with real progress. They are kept on the computer, so later visits don't download them again.
- If a download makes no progress for 20 seconds, it stops, explains why and offers a retry. Drawing keeps working.
- Microphone permission is asked for only when the player first tries to chant.

## Performance

Measured on an Intel Iris Xe laptop at 1280 × 720: 60 frames a second normally, and never below 45 during the biggest spell. Quality steps down by itself if it stays below 50. Speech recognition runs off the main thread so it can't freeze the picture.

## Constraints

- Works in current desktop Chrome, Edge and Firefox. Safari is welcome but not promised.
- Uses Three.js for 3D, and vosk-browser with the small US English Vosk model for voice. The builder confirms the licences and includes their notices.
- It is a set of static files with no server or running cost. Some hosts limit single files to 25 MB, so the voice files must be splittable.
- A live site needs a secure address (https), because browsers require it for the microphone.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| A. Browser game, voice on the player's device | Private and controllable, with a 41 MB voice download | **Chosen by you** |
| B. Browser game, built-in browser speech | No download, but uneven browser support, less control, and may send audio away | Rejected |
| C. Downloadable game in an engine such as Godot | Best performance, but must be installed and is slower to share | Rejected for now |

A Small Magic remix was also rejected, because it couldn't leave Patch without its maker's permission.

## Evidence from the casting test

- With computer-generated speech, all 24 full chants worked in quiet or moderate noise. In loud noise, 2 of 12 worked and the other 10 got a free retry.
- Results arrived within half a second of letting go.
- You tried it and said the failures felt like your own mistakes.
- Not yet known: how it handles a range of real voices, accents, children and microphones. At least five people with different voices should try the first version before anything is added.

The test was throwaway. Its scoring rules are the reference for this version, but the code is to be rewritten with proper tests.

## How we'll know it works

- Automated tests cover scoring, every odds band, all ten mixes and each free-retry rule.
- Recorded chants, with and without noise, go through the real voice path and match the results above.
- The whole fight can be won using only voice, and again using only drawing.
- A blocked microphone, a failed voice download and a stalled one each leave the game playable.
- The performance and download targets are measured, not estimated.

## Left to the builder

Code structure, damage numbers, animation, effect details, sound choices and the exact layout of menus, within the rules above.

## Later, in this order (my call)

1. More enemies and a proper boss.
2. Two-player duels.
3. More spells, and player-written chants.
4. Phone support.

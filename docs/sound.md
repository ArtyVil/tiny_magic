# Music and background sounds

What each place sounds like, how the music follows the game, how to write more of it, what was measured, and what is left.

Every sound is made in code while you play, by the browser's own Web Audio. There is nothing to download, and no recording, sample or tune by anyone else.

## What each place sounds like

| Place | Music | Around you |
|---|---|---|
| **The Rune Garden** (practice) | An unhurried waltz in C major for harp, flute and thumb piano | Wind in dry leaves, birds, water in the star pools, the ropes of the airship |
| **The Circle of Blades** (duels) | Big drums, running strings and a horn, in D dorian | High wind, steel that hums in it, flags, embers, and the ring of fire as it comes |
| **The Buried Hall** (stone golem) | An oud and a reed flute over a frame drum, in E hijaz | Air that moans in the gate, sand that runs, stone that settles |
| **The Elder's Bones** (fire dragon) | War drums, low horns, an anvil and a choir, in B phrygian | Lava, bubbles, embers, old bone that creaks |
| **The Last Hearth** (frost titan) | Small bells and a choir over slow, heavy steps, in A minor | A blizzard, fires that still burn, ice that cracks, a bell far below |
| **The Broken Stair** (storm roc) | Strings that gallop in threes, with a flute and a horn, in E minor | A gale, thunder below, pebbles that fall, something that calls |
| **The Elder Roots** (ancient tree) | Marimba, thumb piano, wood and a deep hum, in F lydian | Crickets, an owl, old timber, wells that ring |
| **The Drowned Rotunda** (tide kraken) | A slow song of the sea in twelve, with a squeezebox and a choir, in D minor | Waves in the arches, drops, a buoy, something big a long way out |

One short theme, the steps 3 5 1' 7 of the scale, turns up in all eight. A piece lasts 70 to 90 seconds and then begins again.

## How it follows the game

| | When | What you hear |
|---|---|---|
| **Calm** | Practice, and after a fight | The tune, a harp and held chords |
| **Fight** | A boss or a duel, and practice while the target throws rocks | Drums and bass join in, often with running strings |
| **Danger** | A boss at half health or less, the ring of fire closing, the lantern run | More drums, often with a choir, and 6% faster |

- It changes at the next bar, so it never breaks off in the middle of a tune. A new place fades in as the last one fades out.
- The closer the ring of fire is, the louder it burns. High tide makes the waves louder.
- **While you chant** the music almost stops, so that the microphone hears you and not the speakers.
- It steps back for a boss's warning, roar and breath, for the tide, and for the end of a fight.
- Under a menu that covers a fight it sounds as if through a door. On another browser tab it is silent.
- Browsers allow no sound before the first click or key press, so the title is silent until then.

**Settings** has a slider each for **Music** and **Background sounds**. **Volume** turns everything up or down.

## Where things are

All of it is in `src/sound/`.

| What | Where |
|---|---|
| The tunes, chords and band of every place | `pieces.ts` |
| How a tune is written down, and how it is read | `notes.ts` |
| The instruments | `instruments.ts` |
| Wind, water, birds and so on | `ambience.ts` |
| Plays the right notes at the right time, and fades from place to place | `score.ts` |
| Which music goes with what happens in the game | `mood.ts` |
| Spell sounds, and how loud everything is next to everything else | `effects.ts` |

### To change a tune

A tune is a line of steps of the scale. `|` ends a bar, and a bar is cut evenly by what is written in it.

| Written | Means |
|---|---|
| `1` to `7` | A step of the scale |
| `1'` and `7,` | An octave up, and an octave down |
| `#4` and `b3` | Half a step up, and half a step down |
| `-` | Goes on |
| `.` | Silent |

So `3 - 5 - 1' - | 7 - - 5 - -` is the theme as the flute plays it in the garden. `chords` has the step each bar is built on. In the `band`, a `figure` plays the same tones of the chord in every bar, `around` holds the whole chord, and a `beat` is `X` hard, `x` normal and `o` soft. `from` and `upTo` say at which level a player joins in or stops.

### To add a place

1. Give it a piece in `PIECES`, and wind and calls in `AMBIENCE`. The game doesn't build without them.
2. Run `npm test`. It checks that bars add up, that a tune fits its chords, that notes are within reach of their instrument, and that the scale goes with the spells.
3. Run `npx playwright test --project=game music.spec`. It plays every place and checks how loud it is.

## Decisions worth knowing

- **Made in code, like the rest of the game.** Eight recorded loops would add 10 to 20 MB and need a licence each, and couldn't change with the fight. This adds about 10 kB.
- **Every scale shares at least six of its seven notes with C major,** because the spells sound in C major. So a chime fits into the music of any place.
- **Notes are handed over 0.45 seconds early,** so a picture that takes long to draw doesn't make the music stumble.
- **The music doesn't go through the compressor of the spells.** It would get quieter and louder with every one of them.
- **Friends don't hear the same bar.** Each computer plays by itself, and nothing about sound is sent.

## What was measured

Loudness is in LUFS, where a higher number is louder and 10 more is about twice as loud. All sliders are where they are to begin with.

| | Loudness |
|---|---|
| Spells, as before | −31 |
| Music | −37 to −39 |
| Background sounds | −37 to −45 |
| Both while you chant | −58 to −62 |

- With every slider at the top, nothing distorts.
- Every instrument is in tune to within 12 hundredths of a half tone, high and low.
- **Voice.** With the music at its very loudest and leaking into the microphone, every chant in the test was still understood as the same spell.
- **Speed.** It takes 0.1 to 0.5 ms of a frame on average, and up to 12 ms once in a while. Beginning a new place takes 20 to 40 ms, once, on top of the pause that was already there when a fight begins.

## Limits that remain

- **Nobody has judged it by ear yet.** It was made by the rules of harmony and by measuring. Whether it is nice to listen to for half an hour is for a person to say. The tunes in `pieces.ts` and the `loud` of each player are what to change.
- **The instruments are drawn, not recorded.** Strings that are plucked, bells and drums come closest to real ones. The flute, horn and choir sound like a synthesizer.
- **The speed was measured on one computer.** A slow phone wasn't tried.

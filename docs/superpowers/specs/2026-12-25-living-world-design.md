# A living world: design

The places look good in a still picture but don't react to anything. The aim is the polish of [Bruno Simon's site](https://bruno-simon.com/), in this game's own style: flat facets, painted colours, no downloads.

## What the reference does, and what we take from it

His site was looked at while running, and its code is [open under the MIT licence](https://github.com/brunosimon/folio-2025). No code, model, picture or sound is copied.

| What he does | What we do with it |
|---|---|
| Colours brighter than white, and a glow only on those | The same: lava, runes, lamps, the sun and spells shine. A lit wall never does |
| Shadows in a colour of their own, never black | Each place tints its darks |
| 78,000 blades of grass that follow the camera | 40,000 and 36,000 in the two places with grass, which stay put because the arena never moves |
| One wind for grass, leaves and bushes | The same, with gusts that spells can join |
| Wheel tracks in grass and snow | **Marks**: footprints, and what each element leaves behind |
| Objects that tumble, with the Rapier engine | A small physics of our own. Rapier is 2.3 MB, twice this game's first load |
| The camera rolls after a blast | A spring that kicks and settles, and follows the shake setting |
| The world grows out of a glowing ring | A new place spreads over the ground from the wizard's feet |
| A blur at the top and bottom of the screen | Not taken. Bosses and warnings are there |
| WebGPU | Not taken. It would mean writing every surface again, and the site ran at about 31 frames a second on the laptop that this game runs on at 60 |

## Rules

- **Only the picture changes.** The world, the match server, damage and what can be walked on stay as they are. Loose objects never stop a wizard or a spell, and each player sees their own.
- **The aim is never delayed.** The camera may trail behind the wizard, but it always looks exactly where the mouse says, and hardly trails to the side.
- **Warnings win.** Marks on the ground are drawn over grass and leaves. Loose objects are knee-high at most.
- **Motion follows the setting** for screen shake, and the system's wish for less motion.
- **60 frames a second** on the laptop with Intel Iris Xe graphics, at medium quality and 1280 by 720. A frame took 3.0 to 5.7 ms before. The aim is under 9. What came of it is in [graphics.md](../../graphics.md#what-was-measured).

## Parts

| Part | What it does | Knows about |
|---|---|---|
| `view/picture.ts` | Draws into a buffer that holds bright colours, then glow, grade and the spreading place | Three.js only |
| `view/marks.ts` | A picture of the ground from above: pressed, scorched, frosted. It fades by itself | Three.js only |
| `view/forces.ts` | Turns wizards, bosses, spells and events into pushes and marks | The world, read only |
| `view/tumble.ts` | Bodies that fall, roll, bump and rest | Numbers only |
| `view/places/props.ts` | The loose objects of each place, and what breaks | `tumble` |
| `view/places/litter.ts` | Leaves, snow and ash on the ground that a push lifts | Numbers and one mesh |
| `view/places/meadow.ts` | Grass | `marks`, the wind |
| `view/follow.ts` | Where the camera is | Numbers only |

`forces` is the one place that knows what a spell does to things. A new spell needs one line there.

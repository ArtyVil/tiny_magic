# Graphics, physics and motion

How the picture is made, what in it answers to the fight, and how it stays fast. The places themselves are in [environments.md](environments.md).

The benchmark was [Bruno Simon's site](https://bruno-simon.com/). It was looked at while it ran, and its [code](https://github.com/brunosimon/folio-2025) is open. What we learnt from it, and what we left out, is in [the design](superpowers/specs/2026-12-25-living-world-design.md). No code, model, picture or sound of his is in this game.

## What changed

**Light and colour**
- Lava, runes, lamps, spells and the sun are brighter than white, and only they glow. A sunlit wall never does.
- Each place has its own grade: the colour of its darks, how rich its colours are, how much it glows.
- A new place spreads over the ground from the wizard's feet, behind a bright ring, instead of just being there.
- Trees have fuller crowns with rounded light, and leaves that hang and turn.

**A world that answers**
- The Rune Garden and Elder Roots have grass, 40,000 and 36,000 blades. It bends in the wind and round feet, and a blast runs through it as a wave.
- The ground remembers. Feet leave prints, fire leaves soot that smoulders, frost leaves rime, and heavy things leave dents. All of it fades within 16 seconds.
- Every place has loose things: pumpkins, crates, jars, skulls, logs, blocks of ice, shells. Wizards and bosses shove them, blasts throw them, and winds pick them up. Jars, pumpkins, crates and ice break, and are back after 16 seconds.
- Leaves, snow, ash and feathers lie about, and lift when something passes.
- Knocks are heard: clay, wood, pebbles, ice, and things breaking. They are quieter further away.

**Camera and movement**
- The camera trails a little behind a runner, widens on a dodge, leans in as a spell leaves the staff, and tips and settles after a hit. It rises smoothly onto a plinth.
- The wizard stretches along a dodge and squashes on landing. Running, dodging and landing throw up what the ground is made of.

**Speed**
- A fight starts without a stop when its card was pointed at for a moment first. See [What was measured](#what-was-measured).

What didn't change: damage, ranges, timings, health, what can be walked on, and what the match server sends.

## Rules to keep

1. **Only the picture.** Nothing in `src/view` changes the game. Loose things never stop a wizard, a spell or a shot. In a game with friends each player sees their own, so they are never a reason to win or lose.
2. **The aim is never late.** `Follow` only decides where the camera stands. Where it looks comes straight from the mouse. It trails at most 0.35 along the view and 0.12 across it.
3. **Warnings win.** Grass leaves no depth, so every ring on the ground is drawn over it. Loose things are knee-high at most. Embers left by a blast are dimmer than any warning and gone after 1.5 seconds.
4. **Motion can be turned off.** With **Screen shake** at 0, or when the system asks for less motion, the camera only stands behind the wizard, bodies don't stretch, and a new place fades in.

## How it works

| File in `src/view` | What it does |
|---|---|
| `picture.ts` | Draws the scene into a buffer that can hold more than white, then the glow, the grade, the spreading ring, and smoother edges |
| `shine.ts` | Makes a colour brighter than white |
| `forces.ts` | Turns what happens in the game into pushes, blasts, winds and marks |
| `tumble.ts` | Bodies that fall, roll, bump, spin and come to rest |
| `marks.ts` | What the ground remembers: a picture from above, 512 points wide |
| `life.ts` | Holds the above together for the place that is on screen |
| `follow.ts` | Where the camera stands |
| `places/ground.ts` | The wind, and how floors and grass read the marks |
| `places/meadow.ts` | Grass |
| `places/litter.ts` | Leaves and such on the ground |
| `places/props.ts` | The loose things of each place |
| `../sound/knocks.ts` | Which knocks are heard, and how loud |

### To add something

- **A spell:** one line in `TOUCH` in `forces.ts`. It says how far it reaches, how hard it throws, and what it leaves on the ground. TypeScript doesn't let you forget it.
- **A loose thing:** one entry in `LOOSE` in `props.ts`: how many, its shape for the physics, how it looks, what it sounds like, and whether it breaks.
- **A place:** a `grade` in its `air`, and lines in `LOOSE`, `LYING` and `DUST`.
- **A glowing surface:** `shine()` on its colour, or `SHINE()` in a shader. Keep pale colours low, or they turn into a white spot that hides the target.

## Decisions worth knowing

- **Our own physics.** Rapier, which the reference uses, is 2.3 MB. The whole first load of this game is 1.3 MB. Our things only have to look right, so about 200 lines are enough: they collide with the ground, the stones and each other by points and balls, and sleep when they rest.
- **WebGL, not WebGPU.** WebGPU would have meant writing every surface again, and it doesn't run in every browser that the game supports.
- **A buffer of 32 bits a point.** It holds bright colours at the price of a plain one. With 64 bits a frame took 2.7 ms longer. Where a graphics card can't draw into it, the game falls back to plain colours, without what is brighter than white.
- **Two samples a point, then smoothed edges.** Grass is all edges, and with four samples it cost 2.4 ms more for a picture that looks about the same.
- **One triangle for each blade.** Blades turn to face the camera, so none is wasted, and those behind it are skipped a patch at a time.
- **The ground's memory is a picture on the graphics card.** Any number of marks costs the same, and nothing has to be read back.
- **The next place is made early.** `SceneView.expect` makes a place, and draws it once where nobody sees it. It is called when a player stays on a boss's card, opens the shadow menu, or is in a lobby.
- **Shapes are joined on plain lists of numbers.** The part that builds every place was the slowest step. The faster one gives exactly the same shapes and colours, down to the last bit. That was checked for all eight places and six bosses.
- **Only sparks that are alive are handled.** Before, all 4,000 were gone through and sent to the graphics card for each frame, even with none in the air.

## What was measured

On a laptop with Intel Iris Xe graphics, at 1280 by 720 and medium quality. Both versions were measured the same evening with the same script, twice, once in each order. The numbers are the least and the most of four directions to look in. Quality was fixed, because on **Automatic** the game may lower it halfway and look faster than it is.

| Place | One frame before | One frame now | Triangles | Draws, with shadows and glow |
|---|---|---|---|---|
| Circle of Blades | 4.4 to 5.2 ms | 4.5 to 7.6 ms | 67,000 | 97 |
| Rune Garden | 4.1 to 5.3 ms | 8.2 to 10.7 ms | 115,000 | 104 |
| Buried Hall | 4.6 to 6.2 ms | 6.5 to 8.3 ms | 80,000 | 84 |
| Elder's Bones | 4.2 to 5.3 ms | 5.8 to 7.3 ms | 71,000 | 83 |
| Last Hearth | 4.4 to 5.7 ms | 6.6 to 7.9 ms | 73,000 | 84 |
| Broken Stair | 4.3 to 5.9 ms | 6.2 to 8.0 ms | 78,000 | 84 |
| Elder Roots | 5.3 to 7.3 ms | 8.8 to 12.0 ms | 124,000 | 100 |
| Drowned Rotunda | 4.9 to 6.9 ms | 8.0 to 9.4 ms | 104,000 | 88 |

- 60 frames a second leaves 16.7 ms, so every place keeps to it. The aim was 9 ms. The two places with grass miss it, and so does the Drowned Rotunda by a little.
- At the lowest quality a frame takes 2.0 to 2.3 ms, against 1.7 to 2.1 before.
- **Starting a fight:** the first frame took 190 to 316 ms. In a place that was expected it now takes 13 to 40 ms.
- **Making a place** takes 25 to 55% less time than before. The Circle of Blades went from 82 to 54 ms, and Elder Roots from 207 to 152 ms.
- **First load:** 1.30 MB. Nothing was added to download.

## Limits that remain

- **Grass is the dearest thing in the picture.** On a computer much slower than the laptop above, the Rune Garden and Elder Roots will be the first where **Automatic** lowers the quality.
- **The frame times come from one laptop.** Phones were checked for layout, not for speed. A slow computer lowers the quality by itself: fewer blades, leaves and points, then no shadows.
- **A place that wasn't expected still stops the picture** for 0.15 to 0.3 seconds, once. The first fight is expected after a moment on the title, a boss after a moment on its card. So it happens to whoever is quicker than that, and when going back to a place from long before. Making a place in small steps would fix it.
- **Loose things are not shared.** A jar that a friend breaks may still stand on your screen. Sharing them would cost the match server messages for something that decides nothing.
- **Loose things are simple.** They don't stack well, and a very fast one can pass through a thin stone.
- **The ground remembers a square of 36 by 36**, a little more than the arena. The hills outside don't.
- **Grass has no shadow of its own.** It takes shadows, but casting them would cost as much as the grass.
- **Glow follows the brightness of a colour**, not how important it is. New spells should be looked at in front of a bright sky.

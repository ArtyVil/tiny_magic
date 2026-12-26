# Graphics, physics and motion

How the picture is made, what in it answers to the fight, and how it stays fast. The places themselves are in [environments.md](environments.md).

The benchmark was [Bruno Simon's site](https://bruno-simon.com/). It was looked at while it ran, and its [code](https://github.com/brunosimon/folio-2025) is open. What we learnt from it, and what we left out, is in [the design](superpowers/specs/2026-12-25-living-world-design.md). No code, model, picture or sound of his is in this game.

## The painted look

Everything follows five pictures of painted fantasy places. What was taken from them, and what must not be, is in [art/design-contract.md](art/design-contract.md), and the colours are in [art/DESIGN.md](art/DESIGN.md).

- **Light stops in a step.** A side is lit or in shade, with a short edge between. `brush.ts` does this for every surface at once.
- **Shade is blue-violet, never grey.** Each place has its own in `grade.shade` of its `air`.
- **Ink.** `picture.ts` draws a dark line where the depth jumps, and a thinner one along corners. Far things have none, so distance stays soft.
- **Leaves are cards** with leaves cut out of them, set round a ball and lit as if they were the ball. Ivy, bushes, firs and flowers are made the same way.
- **Clouds** are painted once into a picture when the game starts, and drift.
- **Magic** has a bright middle and a deeper edge (`look.ts`), sparks are dabs of paint, and whirls are brush strokes with pointed ends (`swirl`).
- **Warnings** are hot red-orange with an ink edge in every place (`warnings.ts`). The titan's are violet, because the rings of its safe fires are red.
- **Menus** are navy stone with gold edges and the same step of light. Text over the game has an ink edge.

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
| `brush.ts` | The step between light and shade |
| `warnings.ts` | The colour and shapes of every warning on the ground |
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

On a laptop with Intel Iris Xe graphics, at 1280 by 720 and medium quality. Both versions, before and after the painted look, were measured in turns with the same script. The numbers are the least and the most of four directions to look in. The laptop is not always equally fast, so compare the two columns more than single numbers. Quality was fixed, because on **Automatic** the game may lower it halfway and look faster than it is.

| Place | One frame before | One frame now | Triangles | Draws, with shadows and glow |
|---|---|---|---|---|
| Circle of Blades | 6.0 to 7.3 ms | 9.3 to 10.0 ms | 119,000 | 98 |
| Rune Garden | 6.7 to 7.6 ms | 9.0 to 9.8 ms | 155,000 | 108 |
| Buried Hall | 4.3 to 4.8 ms | 6.2 to 7.4 ms | 169,000 | 86 |
| Elder's Bones | 4.7 to 5.6 ms | 7.1 to 7.3 ms | 115,000 | 83 |
| Last Hearth | 3.9 to 4.4 ms | 6.0 to 6.8 ms | 112,000 | 85 |
| Broken Stair | 5.3 to 5.5 ms | 6.9 to 7.6 ms | 122,000 | 85 |
| Elder Roots | 7.1 to 7.6 ms | 8.4 to 9.7 ms | 114,000 | 101 |
| Drowned Rotunda | 5.8 to 6.0 ms | 7.5 to 8.2 ms | 116,000 | 89 |

- 60 frames a second leaves 16.7 ms, so every place keeps to it. On a slower day the same laptop needed up to 13 ms, and once 17.7 ms in the Drowned Rotunda.
- At the lowest quality, in a window of 800 by 450, the game kept 60 frames a second.
- **Starting a fight:** in a place that was expected the first frame takes 23 to 58 ms, as before the painted look. In one that wasn't it takes 270 to 610 ms, about 0.1 seconds longer than before.
- **First load:** 1.35 MB. Nothing was added to download.

## Limits that remain

- **Grass is the dearest thing in the picture.** On a computer much slower than the laptop above, the Rune Garden and Elder Roots will be the first where **Automatic** lowers the quality.
- **The frame times come from one laptop.** Phones were checked for layout, not for speed. A slow computer lowers the quality by itself: fewer blades, leaves and points, then no shadows.
- **A place that wasn't expected still stops the picture** for 0.3 to 0.6 seconds, once. The first fight is expected after a moment on the title, a boss after a moment on its card. So it happens to whoever is quicker than that, and when going back to a place from long before. Making a place in small steps would fix it.
- **Loose things are not shared.** A jar that a friend breaks may still stand on your screen. Sharing them would cost the match server messages for something that decides nothing.
- **Loose things are simple.** They don't stack well, and a very fast one can pass through a thin stone.
- **The ground remembers a square of 36 by 36**, a little more than the arena. The hills outside don't.
- **Grass has no shadow of its own.** It takes shadows, but casting them would cost as much as the grass.
- **Glow follows the brightness of a colour**, not how important it is. New spells should be looked at in front of a bright sky.

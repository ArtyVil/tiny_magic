# Design contract: the painted storybook look

**Goal.** The whole game (eight places, wizards, bosses, spells, menus) shares the look of five pictures. **For** players in a browser on a laptop without a graphics card, at 60 pictures a second.

## Evidence

| Picture | What it shows | Mark on it | Confidence |
|---|---|---|---|
| 1 | Three stylized 3D scenes: timber house among round trees, windmills on green hills, a house like a witch's hat under great clouds | 魔灯, student 23-澪依衫, 2022.7 | observed |
| 2 | A painted hall in ruins with stairs, tall windows, ivy, flowers and gold lamps | a signature that can't be read | observed |
| 3 | "Mountain": a floating island of layered rock with a waterfall and ink lines | none | observed |
| 4 | A snowy grotto and a pool of clear blue water with foam lines | © EV GANIN 2026, ririvers | observed |
| 5 | Floating islands with villages among huge clouds | none | observed |

"Exactly the same graphics" and "more stylized" were asked for by the owner of the game (provided). Whether the artists agreed is unknown.

## Keep, change, do not copy

| Picture | Keep | Change | Do not copy |
|---|---|---|---|
| 1 | Warm sun, cool shade, leafy round trees, shingles and timber, flowers, big clouds | Buildings and their places, made anew round the game's arenas | The three houses and their views |
| 2 | Deep blue stone with thin bright edges, light from windows, ivy, gold, a carpet | The plan of the hall, which follows the golem's arena | The stairs and their view, the painter's strokes |
| 3 | Stacked rock with lit tans and violet shade, ink, green ledges, falling water | Shape of every cliff | The island itself |
| 4 | Round stones, flat snow, icicles, clear blue water with cells and foam | Set round the titan's braziers | The grotto and the pool |
| 5 | Islands that taper, lime tops, orange roofs, cel clouds | Set round the roc's arena | The islands and villages |

## Stance

One painted storybook world with one sun, one ink and one way to paint shade. Places differ by weather, stone and what grows there, not by drawing style.

## Risks and unknowns

- The pictures are finished paintings from one angle. A game is seen from every angle and has to run at 60 pictures a second, so it can share their light, colours, shapes and lines, but not every stroke.
- Ink and leaves cost time on the graphics card. At most 16.7 ms for a picture at 1280 × 720 on medium quality, everywhere.
- Bright scenery can hide warnings. Marks on the ground must stay readable in all eight places.

## Quality gate

- [x] Side by side with its picture, each place shares sky, light, shade colour, line and materials.
- [x] No picture and no traced building is in the repository.
- [x] Warnings, runes and health read at a glance in every place.
- [x] Under 16.7 ms on medium quality in every direction, under 140 draws.
- [x] All tests pass.

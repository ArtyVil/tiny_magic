# New looks for the six bosses: design

Asked for: build the bosses after the pictures that were sent, two for each boss. Each boss takes something from both of its pictures. Only how they look and move is new. Health, attacks, warnings, marks on the ground and how close a spell has to land are as they were.

## The six

| Boss | From the first picture | From the second | As it is hurt |
|---|---|---|---|
| Stone golem | A back full of dark rock spikes with moss, a beaked face with green eyes and cracks, huge fists with bronze straps | Pale stone carved with swirls, long teal banners with diamonds, pink blossom, gold | Turns red-hot. The cracks shine brighter once its stoneskin is broken |
| Fire dragon | A long crimson body with a cream belly, a dark mane, gold frills and a tail that ends in a gold blade | Tall black horns, a dark face, glowing eyes and glowing cracks | Burns to charcoal, so the cracks stand out |
| Frost titan | A crown of great ice crystals, crystal claws, iron pins stuck in its back | Dark horns, plates of dark ice with gold patterns, gold ribbons that float around it | A deeper, colder blue |
| Storm roc | A black bird with gold in its feathers, long tail plumes, a carved ring behind its head | White and gold feathers, rays of light, a crest of gold, a long tail with small wings | Starts black and burns to white |
| Ancient tree | Curled antlers, a garden on its back, cage-like ribs with a green heart | Runes on its arms and knee, a beard and mane of grey roots, big clawed hands | The leaves turn gold, then red, and the light turns orange when it is enraged |
| Tide kraken | A muscled sea warrior with fins, jaws, orange gills and a trident | Seven tentacles from its head with a pattern of squares, one round eye on its brow | Turns towards red, but the tentacles keep their blue |

## How they are made

- Each boss is a few skins over one set of bones, so it bends in one piece instead of being put together from loose blocks. `src/view/bosses/clay.ts` is the kit: rocks, crystals, horns, plates, fins and tubes, painted in shades, with patterns drawn onto them.
- Whatever hangs or waves (banners, ribbons, plumes, whiskers, tentacles) is laid along a line anew in each frame.
- `src/view/bosses/boss.ts` says what every boss has to offer. `scene.ts` treats them all alike: the flash of a hit, the colour of an effect, turning see-through in front of the camera.
- A boss is made the first time it is needed. While someone is practising, the rest are made one by one, so that no fight has to wait for its boss.
- Limits, checked by `tests/boss-looks.test.ts`: fewer than 18,000 triangles in a body, and no more than 12 pieces to draw.

## Two things that changed on the way

- The new bosses are taller, so a breath that flew straight out of the mouth went over the wizard's head. It now falls from the mouth to the ground it hurts.
- The red shine of an enraged boss covered up its colours. It is half as strong now. A message and a roar still tell when it happens.

## Looks

The pictures are other artists' work. They set the direction, and every model, pattern and colour is made new here in the game's own low-poly style. The pictures themselves are not in the game.

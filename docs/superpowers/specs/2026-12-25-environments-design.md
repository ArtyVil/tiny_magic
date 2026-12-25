# Environments: design

Until now every fight and all practice took place on the same green disc. The bosses only changed the colour of the sky.
This gives each kind of play a place of its own: an arena for duels, a garden to practise in, and a level for each of the six bosses.

## What the references ask for

The nineteen pictures are other artists' work, so they set the direction and nothing in them is copied. What they share:

- **Floating land.** Pieces of ground hang in a wide, coloured sky (1, 8, 12, 14).
- **One strong landmark per place**, seen straight ahead: a throne, a skeleton, an altar, a ring of arches (3, 14, 16, 19).
- **Patterned floors.** Stone slabs with inlaid emblems and something bright showing through the gaps: lava, lightning, water (4, 11, 12, 13).
- **Two or three colours per place**, with one that glows against the rest (all of them).
- **Frames of tall shapes at the sides and an open middle** (6, 9, 15), which is also what a fight needs.

## Rules that hold everywhere

- The game's own style stays: flat facets, painted colours, no textures. A place is made of shapes in code, like the characters and bosses.
- The circle you can walk in keeps its radius of 14. Boss reaches, spell ranges and the balance all rest on it.
- The landmark stands towards -z, which is where a wizard looks when a fight starts.
- Tall things stand outside the circle, beyond the camera's reach (about 20 steps from the middle), or low enough to look over. What still gets between the camera and the wizard is cut away with a dither pattern.
- Warning marks must be seen on every floor, so no floor has large bright areas, and tops of slabs stay below the marks.
- The number of lights never changes. Light from lava, lamps and crystals is painted on.
- Each place has **one thing that takes part in the fight**. It is explained once, when it first matters.
- **An element spell wakes a place's spent things.** Fire relights a brazier, Water refills a pool, Lightning charges a rod, Nature fills a well. One rule to learn, not six.

## The places

| Place | For | From | What is there | What it does in play |
| --- | --- | --- | --- | --- |
| The Circle of Blades | Duels | 11, 12, 7 | Eight-sided floating platform, ring pavers round a star, giant swords, carved blocks in an amber sky | Standing stones give cover. Holding the star alone makes you recharge faster. After a while a ring of fire closes in |
| The Rune Garden | Practice | 5, 10, 2, 9 | Birches in autumn, carved stone rings, a dial with distance rings, a round house, an airship moored in vines | Star pools refill mana and end cooldowns. Three plates change what the target does. Six lamps make a timed run |
| The Buried Hall | Stone golem | 4, 10, 8 | Halls of a desert temple with drifts of sand, painted tiles, fire bowls, a gold diamond over the gate | Four columns stop rocks and shots. A golem that charges into one is stunned and its stoneskin cracks |
| The Elder's Bones | Dragon | 3, 6, 7 | A skeleton far bigger than the dragon curls round a floor cracked by lava | In two pools its heat can't burn you. Its breath boils a pool away for a while |
| The Last Hearth | Frost titan | 17, 18, 19 | A frozen altar with arches and an ice causeway, crystals, the lit windows of a village below | Beside a burning brazier nobody is chilled. The titan's blows put them out |
| The Broken Stair | Storm roc | 13, 14, 7 | Violet basalt over a storm, a spiral stair in pieces, lightning in the cracks | A rod takes the bolt meant for a wizard beside it and ends their recharge, then has to rest |
| The Elder Roots | Ancient tree | 9, 5, 6 | Arches of roots as thick as towers, red and gold leaves, teal motes | Star wells at the edge give mana to whoever goes to fetch it |
| The Drowned Rotunda | Kraken | 15, 16, 10 | A sunken ring of arches under a round opening, hooded statues, a whale passing | On three raised stones the tide doesn't slow you |

## Duels

Two to four wizards with friends, or one against a shadow that the game plays.

- Each wizard is on a **side**: everyone alone, or two against two when there are four.
- All spells and weapons work. Each goes for one rival: the one nearest the aim when it is let go, and after that the nearest one to where the spell is. Dodge, Shield, Bubble, Parry, ward, Bark skin and Phoenix protect as they do against a boss.
- What a spell does to a boss becomes something fair for a person:

  | On a boss | On a wizard |
  | --- | --- |
  | Slowed | Walks at 65% |
  | Rooted | Can't walk until it ends or they dodge |
  | Held or frozen | Can't cast for at most 1.5 seconds |
  | Attack broken off | Recharge takes a little longer, at most once in 3 seconds |
  | Pushed | Slides away |
  | Weak or resistant to an element | Their own three elements decide |

- Stones and the other side's walls stop shots, rays and blows.
- Spells do less than to a boss, so a duel lasts about a minute.
- Fallen wizards in a pair can be helped up. The last side standing wins.

## How it is built

- `src/game/places.ts` says which place a world is in, where its solid and special things are, and what they do. It holds no drawing, runs in the browser and on the match server, and is part of the state sent to everyone.
- `src/game/duel.ts` holds sides, targets and what happens to a wizard who is hit by another. The spell code keeps aiming at `world.golem`: in a duel that is a stand-in for the rival a spell is going for. So every spell works in duels without a second version of it.
- `src/game/shadow.ts` plays the shadow.
- `src/view/places/` draws them. A kit joins painted shapes into a few meshes per place (one that casts shadows, one far away, one that glows). Floors have real gaps between slabs with one moving surface below. Dust, leaves and embers move on the graphics card.
- A place is made when it is first needed and let go when another takes over, so only one is in memory with the one before it.

## Limits to keep

- First load stays under 8 MB. Places add code only, no files.
- At most about 60,000 triangles and 12 draws for a place, and 60 frames a second on integrated graphics at medium quality.
- Everything that worked before still works: solo, friends, touch, voice, runes, older saves.

## Not part of this

Music and place sounds beyond a few effects, more than four players, ranked or public matchmaking, and choosing a place by hand.

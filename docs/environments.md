# Places to play in

The eight places of the game, what each does in play, how they are built, what was measured, and what is left. Why they work this way is in [the design](superpowers/specs/2026-12-25-environments-design.md). How they are painted is in [art/DESIGN.md](art/DESIGN.md).

| Place | For | What is there |
|---|---|---|
| **The Rune Garden** | Practice | A meadow with round trees and a willow, windmills, a timber house and two carved stone rings |
| **The Circle of Blades** | Duels | A green island high in a blue sky, among giant swords in ivy and floating islands with villages |
| **The Buried Hall** | Stone golem | A ruined hall of blue stone with gold edges, tall windows, ivy, a red carpet and a hole where the golem came in |
| **The Elder's Bones** | Fire dragon | A floor cracked by lava in a green valley of layered cliffs and waterfalls, with the skeleton of a far bigger dragon |
| **The Last Hearth** | Frost titan | A frozen altar in the snow, with cliffs of round blocks, a cave with a blue pool, white firs and a village |
| **The Broken Stair** | Storm roc | Pale stones on violet basalt above the clouds, with a stair in pieces, green islands and the roc's nest |
| **The Elder Roots** | Ancient tree | A bright clearing under roots as thick as towers, with hanging leaves, blue wells and rune stones |
| **The Drowned Rotunda** | Tide kraken | A sunken ring of navy and gold arches in weed, with hooded statues, and a ruined city beyond |

Each is announced by name with its one rule when it begins, and has its own music and background sounds, which are in [sound.md](sound.md). The Spellbook has a **Places** tab with all of them, and each boss card says what its place is good for.

## What they do in play

Every place is the same open circle, 14 steps from the middle to the edge, so every spell and attack reaches as far in all of them. Each adds one thing that takes part in the fight.

| Place | Rule | Back after | Back at once with |
|---|---|---|---|
| Buried Hall | Four columns stop rocks and spells. When the golem charges into one, it falls on it: the golem is stunned and its skin cracks | Never in that fight | |
| Elder's Bones | In either of two pools the dragon's heat can't burn you, and a pool takes its breath for you once | 16 s | A Water spell |
| Last Hearth | Within 3.2 steps of one of four burning braziers nobody is chilled or frozen. A slam or breath that reaches a brazier puts it out | 16 s | A Fire spell |
| Broken Stair | Within 2.4 steps of one of four rods, a thunder mark's bolt goes into the rod, and your recharge ends | 12 s | A Lightning spell |
| Elder Roots | Four star wells each give 26 mana and end your recharge | 22 s | A Nature spell |
| Drowned Rotunda | On three raised stones the high tide doesn't slow you | | |

### The Rune Garden

Nothing here can defeat you: health comes back at 3 a second.

- **Three plates** at the left. Stand on one for half a second, and the target stands still, moves about, or throws rocks that can be dodged, blocked and turned around.
- **Two star pools** fill your mana and end every recharge and cooldown, so spells and merges can be tried one after another.
- **The meter** at the top shows the damage of the last 10 seconds, how far away the target is, and what it is doing. Rings on the ground show 4, 8 and 12 steps.
- **The lantern run.** Touch any of the six lamps at the edge to start the clock, then reach the other five. Your best time is saved. It teaches moving and dodging without looking at the target.

### Duels

Choose **Duel a shadow** on the title, pause or result screen to fight a wizard that the game plays. You choose whose shadow it is and how well it plays: Gentle, Fair or Fierce. **PvP** on the title screen finds another player for you, or invites a friend. With friends, choose **Each other** in the lobby. Two or three fight everyone for themselves. Four can also make pairs.

- **Standing stones** stop spells and weapons. There are four, or three when three wizards fight, so everyone starts with the same cover.
- **The star in the middle** makes you recharge 40% faster while only your side stands on it.
- **The ring of fire** starts to close after 70 seconds and is at its smallest 50 seconds later, so nobody can hide for ever. After 170 seconds nowhere is safe.
- Every spell and weapon works, and does something fair to a person:

| On a boss | On a wizard |
|---|---|
| Slowed | Walks at 65% for at most 3 seconds |
| Rooted | Can't walk for at most 1.8 seconds, or until they dodge |
| Held or frozen | Can't cast for at most 1.5 seconds |
| Attack broken off | Their recharge takes 0.6 seconds longer, at most once in 3 seconds |
| Pushed | Slides away |
| Weak or resistant | Their own three elements decide what hurts more or less |

- Spells reach wizards with 72% of their strength, and some that need no aim with less. Weapons count for less by character. Phoenix brings you back with 20 health.
- A rival has a red ring on the ground and their name and health over their head, which fade when a stone is in between. They shine in the colour of what is on them: frozen, slowed, burning or soaked. Shadows are dark violet, so you can't mistake one for yourself.
- In a pair you can help your partner up. The last side standing wins.

## Where things are

| What | Where |
|---|---|
| What is in each place, what is solid, and what it does | `src/game/places.ts` |
| Duels: sides, who a spell goes for, what happens to a wizard who is hit, the ring and the star | `src/game/duel.ts` |
| How the shadow plays | `src/game/shadow.ts` |
| The lantern run | `src/game/lanterns.ts` |
| Names, stories and tips | `src/ui/place-text.ts` |
| How each place looks | `src/view/places/`: `garden`, `blades`, `hall`, `bones`, `hearth`, `stair`, `roots`, `rotunda` |
| What they are made with | `src/view/places/`: `kit` (joins shapes, see-through surfaces), `shapes`, `builders` (arches, trees, columns and so on), `rocks` (cliffs, islands, boulders, icicles), `village` (houses and mills), `gothic` (pointed arches, windows, chandeliers, ivy), `leaves` (crowns, ivy and flowers), `clouds`, `flow` (lava, water, flames, dust), `air` (sky, fog, light and the grade of the picture), `ground` (the wind, and what the ground remembers), `meadow` (grass), `litter` (leaves), `props` (loose things) |

`World.land` holds the state of the place. It is only numbers and names, because the match server sends it to everyone. The view reads it and never changes it.

### To add a place

1. Add its name to `PlaceId`, and what stands in it to `THINGS` in `places.ts`. Anything with `solid` is walked around by wizards and bosses, stops shots unless it is `low`, and blocks nothing else.
2. Give it a view: a class with a `root`, an `air`, and a `draw` that shows what is spent. Put it in `PLACE_VIEWS` in `src/view/places/index.ts`. Its loose things, leaves and dust are listed in [graphics.md](graphics.md#to-add-something).
3. Give it a name, a story and tips in `place-text.ts`.
4. Give it music and background sounds, as [sound.md](sound.md) says.

`tests/places.test.ts` then checks that its things are inside the circle, far enough apart to walk between, and off the starting places.

## Decisions worth knowing

- **One circle, eight places.** The size of the arena is part of every boss's attacks and every spell's range. Changing it would have meant balancing the game again. Places differ in what they look like and in their one rule.
- **One rule to learn, not six.** What is spent comes back when a spell of the element that belongs there touches it. That also gives an element a use against a boss that resists it.
- **Nothing can hide the fight.** The landmark stands straight ahead, tall things stand outside the circle, and whatever gets between the camera and the wizard turns into a grid of dots that can be seen through.
- **Spells didn't need a second version for duels.** They still aim at `world.golem`, and in a duel a stand-in for the rival is there while each spell does its work.
- **Online, your own computer still decides where you walk.** In a duel a push is therefore sent to the wizard who is pushed, and a hit counts after 0.2 seconds, so a dodge that is still on its way saves them.
- **The number of lights is always six.** Three.js makes every surface anew when it changes, which stops the picture for half a second. So lava, lamps and crystals only look bright and glow, and one real light follows whoever holds the brightest spell. Before, each wizard had their own, and the game stopped for a moment whenever a friend joined.

## Assets

There are none to download, license or load: no pictures, models or recordings were added. Every place is made of shapes in code when it is first needed, like the characters and bosses. The nineteen reference pictures, and the five that the painted look follows, were used for direction only, and nothing in them is copied or included. Music and background sounds are made in code too.

## What was measured

On a laptop with Intel Iris Xe graphics, at 1280 by 720 and medium quality, when the places were made. Since then grass, loose things, glow and more were added: [graphics.md](graphics.md#what-was-measured) has the numbers of today.

| Place | Triangles | Draws | One frame, with everything in it |
|---|---|---|---|
| Rune Garden | 53,900 | 16 | 3.8 to 4.9 ms |
| Circle of Blades | 60,300 | 12 | 3.3 to 4.3 ms |
| Buried Hall | 39,100 | 11 | 3.4 to 4.3 ms |
| Elder's Bones | 29,700 | 9 | 3.7 to 4.4 ms |
| Last Hearth | 44,100 | 11 | 4.0 to 4.8 ms |
| Broken Stair | 33,200 | 12 | 3.5 to 4.3 ms |
| Elder Roots | 65,400 | 12 | 4.8 to 6.4 ms |
| Drowned Rotunda | 61,600 | 12 | 3.4 to 4.2 ms |

- 60 frames a second leaves 16.7 ms for each. The old island took 2.7 to 5.1 ms, so a place costs about 1 ms more.
- Many windows on one computer feel it more. With six open at once, a browser test took 45 seconds instead of 35. One at a time, it took 18 seconds before and after. So keep `workers: 1` in `playwright.config.ts`: with two, a few tests can run out of time.
- Making a place takes 65 to 145 ms, and starting a fight stops the picture for 0.15 to 0.27 seconds, once, behind the click.
- Only this place and the one before it are kept in memory.
- The game's code is 1.1 MB, or 350 kB as it is sent.

**Bosses.** `npm run balance` plays every build against every boss. The columns made the golem a little easier, so it has 290 health instead of 280. It is beaten in 85 to 99% of fights by the character, against 82 to 99% before. The other five are within one point of where they were. The simulated wizards don't go looking for pools, braziers, rods or wells, so for a player who does, those fights are easier than the numbers say.

**Duels.** `npm run balance duels` lets shadows fight each other, 700 times for each skill.

| | Half are over by | Arlo | Sable | Linden | Wick |
|---|---|---|---|---|---|
| Fair | 51 s | 42% | 53% | 53% | 52% |
| Fierce | 32 s | 51% | 61% | 47% | 40% |

The elements win between 43 and 56%, and who stands on which side makes no difference.

## Limits that remain

- **Duels are balanced by shadows, not people.** Between two fierce shadows Sable wins too often and Wick too seldom. `DUEL_WEAPON` and `SOFTER` in `duel.ts` are the numbers to change once people have played.
- **Nobody can choose a place by hand.** The boss or the kind of play decides it.
- **Finding an opponent is first come, first served.** Nobody is matched by skill, and there is no ranking. `src/online/finder.ts` knows who waits. A room where someone waits says so every 10 seconds, so nothing has to be stored, and two who wait in different rooms are brought together.
- **The match server has to be updated together with the game.** With an older one the game still works, but **Each other** does nothing, and what a place does in play doesn't happen online.
- **The frame times come from one computer.** Phones were checked for layout, not for speed. A slow one lowers the quality by itself, as before.
- **The dragon's tail** can sweep through scenery at the edge when it charges.

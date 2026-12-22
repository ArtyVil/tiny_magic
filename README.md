# Tiny Magic (Ashen) 

A wizard game for the browser. Speak a chant or draw a rune to cast. The better you cast it, the likelier it is to work, and a chant with changed words can turn into a different spell.

It has a practice area, four bosses (a stone golem, a fire dragon, a frost titan and a storm roc), six elements and fifteen changed spells. Choose who to fight from **Choose a boss** on the title or pause screen, alone or with up to three friends.

## Elements

There are six elements: Fire, Shield (stone), Wind, Lightning, Frost and Water. You carry exactly five. Open the spellbook and swap one element for another (pick one, then the one to swap it with). You can't carry more or fewer than five, and the five are locked while a fight is on. Only the elements you carry can be chanted or drawn, and a changed spell needs both of its elements.

| Boss | Weak to (×1.5) | Resists (×0.65) |
|---|---|---|
| Stone golem | Fire, Lightning | Water, Wind |
| Fire dragon | Water, Frost | Fire, Shield |
| Frost titan | Fire, Shield | Frost, Water |
| Storm roc | Wind, Frost | Shield, Lightning |

A changed spell takes the average of its two elements. Water casts **Surf**: a wide wave rolls forward from you, hits the boss once as it passes, shoves it back, and washes away rocks and fireballs in its path. It leaves a boss **soaked** for 5 seconds: Lightning hits it 1.5 times harder, Frost slows it 1.5 times longer, and fire can't burn it. The numbers are in `src/game/elements.ts`.

Each boss has its own sky, look and attacks, and every one has a warning of at least 1.5 seconds. Every attack and its answer is listed under the Bosses tab of the spellbook, and the boss menu shows what each boss is weak to and whether the five you carry can hurt it. All of it comes from one table in `src/game/bosses.ts`.

Each boss also has one mechanic of its own that changes how you fight it (all in `src/game/mechanics.ts`):

| Boss | Mechanic |
|---|---|
| Stone golem | **Stoneskin**: takes 40% less from every hit. Turn one of its rocks back at it with Wind to crack the skin for 10 seconds (25% extra damage). |
| Fire dragon | **Scorching heat**: burns anyone close, wider when enraged. Soaking it with Water puts the fire out. |
| Frost titan | **Frostbite**: its blows chill you, and a second one while chilled freezes you for 2 seconds so you cannot cast. |
| Storm roc | **Thunder marks**: rings appear where each wizard stands, and a bolt lands there 1.6 seconds later. Step out or dodge. |

- **Fire dragon** (rears up on its hind legs): a cone of fire, fans of three fireballs (five when enraged), a tail sweep and a dive.
- **Frost titan**: a ground slam, three ice shards, a wide frost blast and a slow, heavy charge.
- **Storm roc**: a long, narrow lightning beam, five feathers, a wing gust and a fast dive.

Lightning, wind or Surf stops any breath while it builds. A boss becomes enraged at half health.

Every element does something to every boss. Against a boss that is neither weak nor resistant, Lightning, Water, Frost and Wind do 13 and Fireball 12 plus 6 from burning. A Shield throws 5 back each time it blocks an attack. All are scaled by the boss's weakness, so a boss that is weak to wind or stone really is. Changed spells average their two elements.

**Merging.** Hold two different elements and press Space to merge them into the changed spell of those two, with 50% more power than their average. It costs both recharges. Left click still releases them one at a time.

**Team combos.** With friends, if two wizards release different single elements at the boss within about 1.2 seconds of each other, they merge into the changed spell of those two elements (fire and water make a geyser, storm and water a thunderstorm, and so on, all fifteen pairs) with 50% more power than the two average. Neither wizard needs to carry both elements, and the game says who made it.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run voice
npm run dev
```

`npm run voice` downloads the 41 MB speech model once and prepares it. Without it the game still runs, with drawing only.

## Play with friends

Two to four wizards fight a boss together (pick who in the lobby; changing it clears everyone's ready). Choose **Play with friends**, start a game, and send the 4-letter code or the link. The fight starts when everyone is ready.

- The boss has 90% more health for each extra wizard, rests less between attacks, and goes for whoever hurt it last.
- A wizard at 0 health falls. Stand beside them for 3 seconds to help them up. The team loses when everyone is down.
- Time doesn't slow while you draw, and menus don't pause the fight.
- If someone loses their connection, their place is kept for 30 seconds.

This needs the match server. To try it on one computer, run `npm run server` beside `npm run dev` and open two browser windows.

## Controls

| Action | Control |
|---|---|
| Move | W A S D |
| Aim | Mouse |
| Dodge | Shift |
| Chant | Hold E and speak, then let go |
| Draw a rune | Hold the right mouse button, draw one line, let go |
| Release the first held spell | Left click |
| Merge both held spells (or release both, if they can't merge) | Space |
| Spellbook, pause | Tab, Esc |

## How casting works

| Accuracy | What happens |
|---|---|
| 90% or more | Always works |
| Below 90% | The odds drop. A miss can be weak, fizzle or misfire. |
| Words swapped from another spell | The two spells may mix into a different one |
| Nothing clear was heard or drawn | Free retry |

The staff holds two spells for 12 seconds each, and a third cast replaces the oldest. Every spell released adds 2.5 seconds of recharge, so two at once cost 5 seconds.

A cleaner cast also hits harder: 100% accuracy hits 25% harder than 80%, and 60% or less hits 25% softer. Each cast of 90% or more in a row takes 0.4 seconds off every recharge, up to three casts. A weak cast, a fizzle or a misfire ends the streak, and a free retry doesn't.

The odds and strength are in `src/casting/odds.ts`, the recharge is `RECHARGE` and the number of held spells is `STAFF_SLOTS` in `src/game/world.ts`, and the golem is in `src/game/golem.ts`.

## Privacy

Speech is recognised on the player's own computer. Audio is never saved or sent. Playing alone, the game contacts no other site. With friends, the match server gets each player's chosen name, movements and the accuracy of each cast, and keeps nothing after the game.

## Publish it

```
npm run check
```

This builds the game into `dist/` and checks its size. Upload everything in `dist/` to any static host.

- The address must start with `https://`. Browsers block the microphone otherwise.
- No file is over 25 MB, the limit on some free hosts. The whole game is about 43 MB, and the first load is under 1 MB.

### Publish the match server

Without it, the published game leaves out **Play with friends**. It runs on a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```
npx wrangler login
npx wrangler deploy --config server/wrangler.jsonc
```

Then put the address it prints, starting with `wss://`, in `.env.production`, and build the game again. The published game uses `wss://tiny-magic-server.tiny-magic-ashen.workers.dev`.

## Test it

```
npm test                 # rules: casting, spells, golem, teams, saving
npm run e2e              # the real game in Chrome and Edge, about 15 minutes
npm run e2e:firefox      # first: npx playwright install firefox
npx playwright test --project=look   # screenshots and frame rate, for a person to judge
npx playwright test --project=mouse  # real mouse capture, in visible windows
```

On Windows, Playwright's Firefox can't start from a very long folder path.

## Test it with five people

The automated voice tests use computer-made voices. Only real people can show whether the chants and odds feel right. Choose people with different accents, and at least one who never plays games. Allow 15 minutes each.

1. Open the game and say only: "Beat the golem. Think out loud." Don't explain the controls.
2. Watch practice. Note the time until the first spell works, and where they get stuck.
3. Ask them to say each chant three times. For each one, write down what they said and which words the game crossed out. Don't record audio.
4. Let them fight until they win or have lost three times.
5. Ask:
   - When a spell failed, whose fault did it feel like: yours, the game's or bad luck?
   - Did you know why it failed?
   - Did you prefer speaking or drawing? Why?
   - Did you try changing the words? What did you expect?

Copy this for each person:

| Chant | Try 1 | Try 2 | Try 3 | Words the game got wrong |
|---|---|---|---|---|
| rise bright flame and burn | | | | |
| stand strong stone and guard | | | | |
| blow wild wind and push | | | | |
| fall cold frost and freeze | | | | |
| strike swift storm and break | | | | |

What to change:

- **The same word is missed by two or more people:** swap that word in `src/spells.ts`.
- **Failures feel like bad luck:** raise the odds between 60% and 90% in `src/casting/odds.ts`.
- **Nobody tries changing words:** make the hint in the spellbook clearer.

See [CREDITS.md](CREDITS.md) for the licences of everything the game uses.

# Tiny Magic (Ashen) 

A wizard game for the browser. Speak a chant or draw a rune to cast. The better you cast it, the likelier it is to work, and a chant with changed words can turn into a different spell.

This first version has a practice area, one golem fight, five spells and ten changed spells.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run voice
npm run dev
```

`npm run voice` downloads the 41 MB speech model once and prepares it. Without it the game still runs, with drawing only.

## Controls

| Action | Control |
|---|---|
| Move | W A S D |
| Aim | Mouse |
| Dodge | Shift |
| Chant | Hold E and speak, then let go |
| Draw a rune | Hold the right mouse button, draw one line, let go |
| Release the first held spell | Left click |
| Release both held spells at once | Space |
| Spellbook, pause | Tab, Esc |

## How casting works

| Accuracy | What happens |
|---|---|
| 90% or more | Always works |
| Below 90% | The odds drop. A miss can be weak, fizzle or misfire. |
| Words swapped from another spell | The two spells may mix into a different one |
| Nothing clear was heard or drawn | Free retry |

The staff holds two spells for 12 seconds each, and a third cast replaces the oldest. Every spell released adds 2.5 seconds of recharge, so two at once cost 5 seconds. The odds are in `src/casting/odds.ts`, the recharge is `RECHARGE` and the number of held spells is `STAFF_SLOTS` in `src/game/world.ts`, and the golem is in `src/game/golem.ts`.

## Privacy

Speech is recognised on the player's own computer. Audio is never saved or sent, and the game contacts no other site.

## Publish it

```
npm run check
```

This builds the game into `dist/` and checks its size. Upload everything in `dist/` to any static host.

- The address must start with `https://`. Browsers block the microphone otherwise.
- No file is over 25 MB, the limit on some free hosts. The whole game is about 43 MB, and the first load is under 1 MB.

## Test it

```
npm test                 # rules: casting, spells, golem, saving
npm run e2e              # the real game in Chrome and Edge, about 10 minutes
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

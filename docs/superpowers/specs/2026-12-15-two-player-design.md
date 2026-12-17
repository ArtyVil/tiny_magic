# Tiny Magic: two players over the internet

Status: draft for approval, 15 December 2026. Items marked **(my call)** are proposals that are part of what you are approving. Everything in the first design (`2026-12-12-tiny-magic-design.md`) still holds unless this document changes it.

## What it is and why

Two people on different computers, anywhere on the internet, play Tiny Magic together in one of two modes:

- **Co-op:** both wizards fight the stone golem together.
- **Duel:** wizard against wizard, with no golem.

The first design listed two-player duels as the second thing to add. This brings them in now, together with co-op, so friends can share the game.

**This succeeds if** two friends in different homes can connect with a short code in under a minute. They should then win a co-op fight or finish a duel, and feel that every hit they took was something they could have dodged or blocked.

## Goals

- Join with a short code or a link. No accounts and no installs.
- Both modes work with voice only, drawing only, or one player on each.
- Each player's own wizard responds at once, however slow the connection.
- A failed or dropped connection always explains itself and leaves the game playable alone.

## Not in this version

More than two players, finding strangers to play with, voice or text chat, rankings, spectators, rejoining after a page reload, and mixed spells between the two players in duels.

## Must never happen

- Audio, or the words a player said, leaves their computer. Only cast results are sent.
- A hit lands on a wizard with no visible warning on that player's own screen.
- One player's slow connection makes the other player's dodges or blocks fail.
- A "Connecting…" screen waits forever without an explanation.
- Everything in the first design's list still applies.

## Connecting (chosen by you: a free public service)

The two browsers talk to each other directly. A free public service is used only to introduce them. No server of ours is involved.

| Approach | Trade-off | Decision |
|---|---|---|
| A. Our own small relay server | Works on every network and keeps the "no other site" promise close to true, but needs hosting and an account | Rejected |
| B. A free public service introduces the browsers, which then talk directly | No server to run. Depends on someone else's service. Fails on roughly 1 in 10 strict home networks. A third party sees who connects to whom | **Chosen by you** |
| C. Players paste codes to each other by hand | No server at all, but clunky, and fails on the same networks as B | Rejected |

- **The service (my call):** use a library that introduces the browsers through several free public relays at once, so one relay going down doesn't stop play (Trystero over Nostr relays is the likely choice). The builder confirms that it is maintained, what its licence is, and that the relays only see a room code and connection details. If no such library is fit to use, PeerJS with its free public server is the fallback.
- **Finding each other's address** uses free public address-lookup ("STUN") servers. No relay ("TURN") server is used, because none is free and reliable. Where a direct connection fails, the game says so plainly (see below).
- **Privacy wording:** the README's privacy section and the credits must say what leaves the computer during online play, and to whom:
  - The connection services see a random room code and both players' network addresses.
  - The other player receives moves, cast results and settings that affect play.
  - Audio and heard words go to no one.
  - Single-player still contacts no one except to download the game.

### How a game is joined (my call)

```
 Title:    [Start practice] [Skip to the fight] [Play together] ...

 Play together:
   [Co-op: fight the golem together]   [Duel: wizard against wizard]

 Host:     Your code:  K7MPQ        [Copy link]
           Waiting for your friend… (you can share the code or the link)

 Join:     Enter code: [_____]  [Join]
```

- The host picks a mode and gets a 5-character code with no easily confused letters (no 0/O or 1/I), plus a link to the game with the code in it.
- The friend types the code, or opens the link, which fills it in.
- Both must run the same version of the game. If they don't, both are told which one should reload.
- **Time limits:** if no connection forms in 20 seconds, the game explains the likely reasons (a strict network, or the service being down). It suggests trying another network or a phone hotspot and offers Try again. The host's code stays valid until they cancel.
- **The friend must be able to open the game.** Either it is published at an `https://` address (README, "Publish it"), or the friend runs their own copy at `localhost`. The README explains both.

## Network rules both modes share (my call)

These rules make the game fair over a slow connection:

1. **Your own wizard is yours.** Each computer moves its own wizard, with no waiting. The other wizard is shown slightly behind and smoothed.
2. **You decide whether you were hit.** When something could hit a wizard, that wizard's own computer decides, using where it was, whether it was dodging and whether its Shield faced that way. So a dodge that worked on your screen always counts. The result is sent to the other computer.
3. **Casting stays local.** Chants and runes are judged on the caster's computer, and only the outcome and spell are sent. Odds, fizzles and misfires work as before.
4. **The host runs the golem** in co-op: its choices, its health and spells hitting it. The friend's computer keeps a full copy of the golem's state, sent regularly, so it could take over (see "Pausing and leaving").
5. **The target decides counters too (my call).** A golem attack aimed at a wizard is settled by that wizard's computer, including whether one of that player's own spells interrupted it in time. The host then applies the interruption to the golem. So a Lightning or Frost that stopped a charge on the friend's screen always counts, even if it reached the host late. A counter cast by one player to save the other is judged by the computer of the player under attack.
6. **Lag is shown** as a small connection indicator, with "Your friend's connection is slow" when it stays above about 250 ms.

## Drawing online (chosen by you: no slow-down)

- In single-player, drawing a rune slows the world to 30% speed. Online, the two computers share one arena, so **time never slows**, in either mode.
- To keep drawing a fair choice against speaking, a drawn spell's recharge online is shorter than the usual 2.5 seconds per spell released. The builder sets it from playtests. A starting point is 1.5 seconds (my call).
- Practice and single-player keep the slow-down unchanged.

## Co-op

- **Golem (my call):** about 60% more health, tuned so the fight still lasts 2 to 4 minutes. It goes after the closer wizard, but switches to whoever hurt it most in the last few seconds. Warnings stay at 1.5 seconds or more, as seen on the target's screen.
- **Spells:** each wizard has their own staff, two held spells and recharge. Spells never hurt the partner. A Shield also blocks hits from its front for a partner standing behind it.
- **Combined spells (my call):** if both players release spells within 1 second of each other, and both are aimed at the golem (within the casting range and aim help that area spells already use), and the pair is one of the ten mixes, the mixed spell also happens. This works for Shield and Wind too, which never touch the golem, so all ten mixes can be made together. Area and cloud mixes appear on the golem. Walls (Lava wall, Ice wall) appear between the golem and the nearer wizard, facing the golem. Each player's own spells still happen as normal. The mix counts as found for both players and is written into both spellbooks.
- **Knocked down, not out:** a wizard at 0 health is knocked down and can't cast. The partner reverses this by standing within 2 metres for 3 seconds, and the revived wizard gets half health. A misfire still can't knock you down. The fight is lost only when both are down at once.
- **Result screen:** time, each player's casts and average accuracy, and the mixes found, with combined ones marked.

## Duel

- **Rounds (my call):** best of three, each wizard starting with 100 health on opposite sides of the arena after a 3-second countdown. Rounds should last about a minute. If one reaches 2 minutes, the wizard with more health wins it.
- **Every hit can be seen coming.** No spell may hurt a wizard until at least 0.5 seconds after that wizard's screen shows its warning. Fireball already flies. Spells that strike at once against the golem (Lightning, Frost, Wind, Blast, Sandstorm) first show a marked line or cone on the ground for 0.5 seconds. Spells that land at a distance (Blizzard, Hail, Falling rocks, Tornado) mark their circle first. Falling rocks already does this.
- **Spells against a wizard (my call):**
  - Fire: hurts and burns.
  - Shield: blocks hits from the front.
  - Wind: pushes the other wizard back, and sends a spell that is still flying back towards its caster.
  - Frost: hurts a little and slows the other wizard's walking for 4 seconds.
  - Lightning: hurts, and cancels a chant or rune that is in progress. The cancelled cast costs nothing.
  - Mixes: keep the same idea as against the golem, under the 0.5-second rule.
  - The builder sets damage numbers so a round lasts about a minute.
- **Aim help:** area spells snap to the other wizard when aimed close, as they do with the golem. Steam stops this for the player inside it.
- **Readable staffs:** each held spell glows on the staff in its own colour and shows a symbol, so both players can see what the other has ready.
- **Misfires** can hurt you but never take your last point of health, so they can't lose you a round.
- **Result screen:** the round scores, then each player's casts, accuracy and mixes found.

## Pausing and leaving (my call)

- Online games can't be paused. Esc opens the menu while play goes on, and your wizard stands still. The other player sees "Your friend is in the menu".
- If the connection drops, or the other computer sends nothing for 2 seconds (for example because its tab is hidden and the browser has stopped it), play freezes on both computers. This is the one time play stops. Both see "Lost your friend" with a 15-second countdown, and play resumes if the friend comes back in time. After that:
  - **Co-op:** offers "Keep fighting alone", where the golem's health is scaled down to match, or "Leave". If the host was the one who dropped, the friend's computer takes over running the golem from its copy.
  - **Duel:** ends with no winner.
- Leaving the result screen returns both players to the title, still connected, so they can start again without a new code.

## Settings and saving

- Each player keeps their own settings.
- Found mixes are saved on each computer, as now.
- Practice stays single-player and unchanged.

## How we'll know it works

- **Automated tests, with a stand-in connection:** the rules for being hit, rounds, revival, combined spells and the dropped-connection paths.
- **Two-browser end-to-end tests,** with an artificial delay of 200 ms each way. They show that dodges and blocks made on one side always count, and that both modes can be finished.
- **One test through the real public service,** run by hand rather than in the normal suite, because it depends on outside servers.
- **A real game between two different homes** before calling it done, with one player on a phone hotspot.

## Left to the builder

- Code structure, and the message format between the computers.
- How the other wizard is smoothed.
- Damage and health numbers within the targets above.
- The exact look of the new menus, the warning markings and the second wizard's colour.
- Which connection library to use, within the rules under "The service".

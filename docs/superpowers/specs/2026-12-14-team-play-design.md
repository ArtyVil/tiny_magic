# Team play: design

Approved in conversation on 14 December 2026. Two to four friends fight the stone golem together. Single player does not change.

## How it plays
- **Joining.** *Play with friends* on the title gives a 4-letter code and a link. No accounts, no strangers. A fight that has started can't be joined.
- **Lobby.** Everyone shares the practice arena. The fight starts 3 seconds after everyone is ready, with at least two players. Opening a menu takes your ready back, so nobody starts inside a menu.
- **Wizards.** Each has a robe colour and a name overhead. Friends' health and held spells are at the edge of the screen.
- **Golem.** 90% more health for each extra wizard (70% until merging was added). Goes for whoever hurt it last, choosing only between attacks. If its target falls or drops out, it picks the nearest wizard standing.
- **Spells.** Never hurt friends. A misfire hurts only its caster. Walls and areas help everyone. Shield covers only its caster.
- **Down, not out.** At 0 health a wizard falls and loses held spells. A friend standing within 1.8 m for 3 seconds brings them back with 40 health. The team loses when everyone is down.
- **Drawing** doesn't slow time online. It slows walking to the chanting speed.
- **Menus** don't pause the fight. The wizard stands still and can be hit.
- **Dropping out.** A place is held for 30 seconds, and the golem ignores that wizard. After that the golem's health shrinks to match the team that is left.

## How it connects

| Approach | Trade-off |
|---|---|
| **Small match server (chosen)** | One fight for everyone, survives anyone leaving. Needs a free Cloudflare account to go online. |
| One player's computer hosts | Almost no server. Ends when the host leaves, and some networks block it. |
| Vercel functions | Already set up. Connections end after 5 minutes, and two players may reach different servers. |

- The server runs the same rules files as single player. It rolls the odds, and decides every hit, spell and revive.
- Each player's own computer moves their wizard, so moving never lags. The server checks the movement is possible.
- Accuracy scores are trusted. That is fine among friends, and not for ranked play.
- Voice never leaves the computer. Only the score is sent.
- A hit waits 0.2 seconds online, so a dodge or Shield made in time on the player's screen counts.

## Not in this version
Duels, matching with strangers, voice or text chat, saved progress, joining a fight part-way.

# Weapons: design

Asked for: a weapon of their own for each character (Arlo magic circles and a grimoire, Sable several orbs, Linden a staff, Wick several lanterns), and a way of fighting to match.

## What they all share

- A click with no spell held attacks with the weapon. Holding the button keeps attacking, and F attacks even while a spell is held. On a phone it is the Cast button. Until now such a click did nothing.
- It costs no mana and works while the magic recharges, so it fills the gaps between casts. It stays well below spells: a quarter to a third of the damage. Bosses have 30% more health against wizards with a weapon, so that fights don't get shorter.
- Accuracy still matters most: each accurate cast in a row (up to three) makes the weapon hit 10% harder.
- Every attack takes the next of the three chosen elements in turn, and hurts a boss as that element does.
- Every weapon shows the three chosen elements, and has three steps to fill, so one small row of three marks on the screen explains all four.
- The rules live in `src/game/weapons.ts` and run in the browser and on the match server. What flies is in `World.strikes`, apart from spells, so an older page ignores it. A wizard without a build has no weapon.

## The four

| | Arlo: grimoire and circles | Sable: three orbs | Linden: staff | Wick: three lanterns |
|---|---|---|---|---|
| Attack | A quick bolt out of a circle, 9 steps | The next orb flies to the boss and back, one for each element | A sweep, 3.6 steps | A flame that finds the boss from anywhere |
| Three in a row | Each hit leaves a circle hanging in the air, up to three | All three orbs hit within 4 seconds: the boss is slowed | The third hit is a ground slam that also heals friends close by and crushes the tree's saplings | Each hit catches a soul, and three let loose a burst that gives mana |
| With spells | A spell flies through the circles, and each fires after it | A spell takes every orb at hand with it | The swing after a spell is a ground slam | A spell catches a soul too |
| With movement | After a dodge the next attack is a beam through stacked circles | Closer is faster, since the orbs come back sooner | Has to be close | None needed |

## Looks

The pictures that were sent are other artists' work. They set the direction (what each thing is and the mood), and every model, circle and pattern is made new here, in the game's own low-poly style and out of its own runes.

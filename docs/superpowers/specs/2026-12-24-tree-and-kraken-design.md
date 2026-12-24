# The ancient tree and the tide kraken

**Asked for:** an ancient tree boss and a water boss.

## Decisions

- **Each asks for something the other four do not.** The tree never moves, so the fight is about the ground around it. The kraken moves the ground under you, so the fight is about when to act.
- **Weaknesses fill the gaps.** Nature had one boss weak to it and Lightning one; the kraken is weak to both. The tree is weak to Fire and Wind. Every element is now good against at least one boss and bad against at least one.
- **The tree is rooted.** `walk: 0` in `bosses.ts` means nothing pushes, pulls or walks it. A Fire whirl, which sweeps past other bosses, is caught in its branches and burns there for 3.4 seconds, so merging its two weaknesses is a good idea and not a trap.
- **Saplings** heal it slowly and can be cleared by walking, by four spells, or made harmless by keeping the tree on fire. Leaving them makes the fight longer but not hopeless.
- **Root lanes stay where they first show.** The answer is to step between them, not to outrun them.
- **High tide** is a choice: freeze it to move freely, or wade and hit harder with lightning. Online, wading is applied by each wizard's own computer, like walking, and the server never pulls a wizard back for being slow.
- **The breach** follows you, then stops 0.8 seconds before it lands. That is long enough to walk out on dry ground, but in the tide you must dodge.
- **How each is doing shows on it.** The tree's leaves go from green to gold to red, and the kraken flushes red.

## Balance

Simulated fights with a middling player (dodges 4 warnings in 5, one spell every 5 seconds at 80% accuracy), using each boss's two weaknesses: the tree is beaten 92% of the time in about 2 minutes, and the kraken 87% in about 1 minute 45 seconds. The other four come out between 78% and 97%. Teams of two to four take 65 to 80 seconds against either, about the same as against the dragon.

## Not chosen

- A turtle or a water serpent for the water boss: the serpent would look like the dragon, and a turtle has no quick attack to answer.
- Saplings that attack: too much to watch at once.

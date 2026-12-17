# Two Players Online Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two people on different computers play Tiny Magic together over the internet, either fighting the golem together (co-op) or against each other (duel).

**Architecture:**
- **Two worlds, one per computer.** Each computer keeps its own `World`. There, `w.player` is always the local wizard and `w.other` is the friend's wizard, mirrored from messages. Effects carry an `owner` (`'me' | 'other'`).
- **The rules talk to the network through messages.** Game rules only write `Message`s into `w.outbox`, and `receive(w, m)` applies incoming ones. So two worlds can be wired together in unit tests with no network at all.
- **A `Session` handles everything about the connection.** It manages codes, the version check, lost/back/gone and lag over a `Link`. The real `Link` uses Trystero, loaded only when the player chooses Play together. Tests use an in-memory pair, and e2e tests use a BroadcastChannel link with an artificial delay.
- **Who decides what:**
  - Each computer decides every hit on its own wizard.
  - The host decides everything about the golem, co-op combined spells and duel rounds.

**Tech Stack:** TypeScript, Three.js, Vite, Vitest, Playwright, and Trystero 0.27 (MIT, Nostr relays).

**Spec:** `docs/superpowers/specs/2026-12-15-two-player-design.md` (read it with `docs/superpowers/specs/2026-12-12-tiny-magic-design.md`, which still holds).

## Global Constraints

- Code: 5 characters with no 0/O or 1/I. The alphabet is `ABCDEFGHJKMNPQRSTUVWXYZ23456789`.
- If no connection forms in 20 seconds, explain the likely reasons, suggest another network or a phone hotspot, and offer Try again.
- The other computer counts as lost after it has sent nothing for 2 seconds. Play freezes on both, with a 15-second countdown.
- The connection counts as slow when the delay stays above about 250 ms. The message is "Your friend's connection is slow".
- Audio and heard words are never sent. Only cast results are sent.
- No spell may hurt a wizard until at least 0.5 seconds after that wizard's own screen shows its warning.
- Golem warnings stay at 1.5 seconds or more, as seen on the target's screen. The `WARNING` values are unchanged.
- Co-op golem health is about 60% more: `GOLEM_HEALTH * 1.6` = 480.
- Combined spells need both releases within 1 second, both aimed at the golem, and a pair that is one of the ten mixes.
- Revive: the partner stands within 2 metres for 3 seconds, and the revived wizard gets half health. A misfire never knocks you down.
- Duel: best of three, 100 health each, a 3-second countdown, and a 2-minute limit, after which the wizard with more health wins.
- Online, time never slows while drawing. A drawn spell's recharge online starts at 1.5 seconds; offline it stays 2.5 seconds.
- Online games can't be paused. Esc opens the menu while play goes on, your wizard stands still, and the other player sees "Your friend is in the menu".
- Practice stays single-player and unchanged. Single-player behaviour and its 175 existing unit tests must not change.
- First load (everything except `voice/`) stays under 8 MB. No file is over 25 MB. No `__tiny` test hook may appear in the build (`scripts/check-size.mjs`).
- The README states what leaves the computer during online play, and to whom.

## Review Focus

1. **A wrong or stale code** (no host in that room): the joiner sees the 20-second explanation, not an endless "Connecting…". Test: `session.test.ts › join times out after 20 seconds`.
2. **A third person opens a code that is already in use**: they're told the game already has two players. Test: `session.test.ts › a full room explains itself`.
3. **Lowercase, spaces or a dash in a typed code**: the code still works, and a character outside the alphabet gets a clear message. Test: `code.test.ts › normalises typed codes`.
4. **A message that arrives after the fight or round has ended** (a late release or hit): it changes nothing. Test: `remote.test.ts › messages after the end change nothing`.
5. **One player hides the tab mid-fight**: both freeze, and play resumes when they come back within 15 seconds. Test: `e2e/online.spec.ts › a hidden tab freezes both and comes back`.

## File map

| File | Responsibility |
|---|---|
| `src/game/world.ts` (modify) | `Online`, `w.other`, `w.outbox`, `w.frozen`, `w.started`, online drawing rules, smoothing the other wizard |
| `src/game/messages.ts` (new) | The `Message` type, shared by rules and network |
| `src/game/remote.ts` (new) | `receive`, `stateOf`, `golemSnapshot`: applying and producing messages |
| `src/game/effects.ts` (modify) | Owners, the duel spells against wizards, deflect, combined spells |
| `src/game/combat.ts` (modify) | Hits on the local wizard in every mode, downed and revive |
| `src/game/golem.ts` (modify) | Co-op health, choosing a target, the guest's copy of the golem, attack ids |
| `src/game/duel.ts` (new) | Rounds, run by the host |
| `src/net/code.ts` (new) | `makeCode`, `normaliseCode` |
| `src/net/link.ts` (new) | The `Link` interface and `linkedPair` (in memory) |
| `src/net/trystero-link.ts` (new) | The real `Link` |
| `src/net/local-link.ts` (new) | The BroadcastChannel `Link` with delay, test mode only |
| `src/net/session.ts` (new) | Connecting, hello and version, ping, lost/back/gone |
| `src/net/online.ts` (new) | Glue between the session and the world, called from `main.ts` each frame |
| `src/ui/screens.ts`, `src/ui/hud.ts`, `src/ui/styles.css` (modify) | New menus and HUD parts |
| `src/view/models.ts`, `src/view/scene.ts`, `src/view/spell-view.ts` (modify) | The second wizard, golem copy, duel warning marks |
| `src/main.ts`, `vite.config.ts`, `package.json`, `README.md`, `CREDITS.md`, `public/credits.txt`, `playwright.config.ts` (modify) | Wiring, version, docs, test projects |
| `tests/helpers.ts` (modify) | `pair`, `exchange`, `runBoth` |

---

### Task 1: A second wizard and owned effects (no behaviour change)

**Files:**
- Modify: `src/game/world.ts`, `src/game/effects.ts`, `src/game/combat.ts`
- Create: `src/game/messages.ts`
- Test: `tests/world.test.ts`, `tests/effects.test.ts`

**Interfaces:**
- Produces (`world.ts`):
  - `type Owner = 'me' | 'other'`
  - `interface Online { mode: 'coop' | 'duel'; host: boolean }`
  - `Player` gains `downed: boolean; slowLeft: number; holdLeft: number; reviving: number; away: boolean; casting: 'chant' | 'draw' | null`
  - `World` gains `online: Online | null; other: Player | null; otherStaff: SpellKind[]; outbox: Message[]; frozen: boolean; started: boolean`
  - `createWorld(phase: 'practice' | 'fight', online: Online | null = null): World`
    - When online, `other` is a new `Player` at the opposite start, `(0, -7)` facing `Math.PI`.
    - The duel has no golem.
    - `started` is `true` offline and `false` online.
  - `step` returns at once when `w.paused || w.frozen`.
- Produces (`effects.ts`):
  - `Effect` gains `owner: Owner; struck: boolean`.
  - `release(w, aim, spell = w.staff[0], owner: Owner = 'me'): Effect | undefined`
  - `place(w, kind, power, size, aim, at: {x,z}, owner: Owner, id?: number): Effect`. This is the old `begin`, exported. A given `id` keeps the sender's id for remote effects.
  - `casterOf(w, e: Effect): Player`
- Produces (`messages.ts`): the `Message` union below. Later tasks use these exact shapes.

```ts
export type Message =
  | { t: 'hello'; version: string; mode?: 'coop' | 'duel' }
  | { t: 'start' }
  | { t: 'me'; x: number; z: number; aim: number; hp: number; downed: boolean; dodging: boolean; staff: SpellKind[]; casting: 'chant' | 'draw' | null; away: boolean; slowed: boolean }
  | { t: 'release'; id: number; kind: SpellKind; power: number; size: number; aim: number; x: number; z: number; combined: boolean }
  | { t: 'deflect'; id: number; angle: number }
  | { t: 'golem'; g: GolemSnapshot }
  | { t: 'strike'; attackId: number; attack: Attack; x: number; z: number; angle: number; misses: boolean }
  | { t: 'interrupt'; attackId: number }
  | { t: 'found'; mix: MixId }
  | { t: 'fell' }
  | { t: 'round'; round: number; hostWins: number; guestWins: number; state: 'countdown' | 'fight' | 'between' | 'over'; left: number }
  | { t: 'over'; won: boolean }
  | { t: 'ping'; at: number } | { t: 'pong'; at: number }
  | { t: 'again' } | { t: 'bye' };
export type GolemSnapshot = Pick<Golem, 'x' | 'z' | 'angle' | 'hp' | 'state' | 'attack' | 'timer' | 'speedScale' | 'slowLeft' | 'burnLeft' | 'misses'> & { attackId: number; target: 'host' | 'guest' | null };
```

- [ ] **Step 1: Write the failing tests**

```ts
// tests/world.test.ts
test('an online world has a second wizard and starts unstarted', () => {
  const w = createWorld('fight', { mode: 'duel', host: true });
  expect(w.other).toMatchObject({ x: 0, z: -7, hp: 100, downed: false });
  expect(w.golem).toBeNull();
  expect(w.started).toBe(false);
  expect(createWorld('fight').other).toBeNull();
});
test('a frozen world does not move', () => {
  const w = createWorld('practice'); w.frozen = true;
  run(w, 1, { moveZ: 1 });
  expect(w.player.z).toBe(7);
});
// tests/effects.test.ts
test("a shield follows the wizard who cast it", () => {
  const w = createWorld('fight', { mode: 'coop', host: true });
  place(w, 'stone', 1, 1, 0, w.other!, 'other');
  w.other!.x = 3;
  step(w, 0.02, still, Math.random);
  expect(w.effects[0]).toMatchObject({ owner: 'other', x: 3 });
});
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/world.test.ts tests/effects.test.ts`. Expected: FAIL, because `createWorld` takes one argument and `place` is not exported.
- [ ] **Step 3: Implement.**
  - Add the fields above.
  - Every `w.player` reference inside effect movement (`stone` following, misfire) becomes `casterOf(w, e)`.
  - Use `.golem?` wherever the duel's `null` golem can reach: `stepGolem`, `settleGolem`, `toGolem`, `hud.update`, `scene.drawGolem`.
- [ ] **Step 4: Run all unit tests and the type check.** Run: `npm test && npx tsc --noEmit`. Expected: all pass, with the 175 earlier tests unchanged.
- [ ] **Step 5: Commit.** `git commit -m "let the world hold a second wizard and owned effects"`

### Task 2: Drawing online

**Files:** Modify `src/game/world.ts` and `src/main.ts` (pass how the spell was cast). Test: `tests/world.test.ts`

**Interfaces:**
- Produces:
  - `cast(w, score, random, how: 'chant' | 'rune' = 'chant'): CastResult`
  - `ReadySpell` gains `drawn: boolean`
  - `RECHARGE_DRAWN_ONLINE = 1.5`

- [ ] **Step 1: Write the failing tests**

```ts
test('online, drawing never slows time', () => {
  const w = createWorld('fight', { mode: 'coop', host: true });
  step(w, 0.05, { ...still, drawing: true }, Math.random);
  expect(w.time).toBeCloseTo(0.05);
});
test('online, a drawn spell recharges in 1.5 seconds and a spoken one in 2.5', () => {
  const w = createWorld('fight', { mode: 'coop', host: true });
  cast(w, score(1), never, 'rune'); run(w, 0.02, { release: true });
  expect(w.player.castPause).toBeCloseTo(1.5, 1);
  const solo = createWorld('practice');
  cast(solo, score(1), never, 'rune'); run(solo, 0.02, { release: true });
  expect(solo.player.castPause).toBeCloseTo(2.5, 1);
});
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/world.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - In `step`, apply `DRAW_TIME_SCALE` only when `!w.online`.
  - In `stepStaff`, the recharge is `w.online && spell.drawn ? RECHARGE_DRAWN_ONLINE : RECHARGE`.
  - In `main.ts`, `onStroke` passes `'rune'` through `submit` and `judge` into `cast`.
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "online drawing: no slow-down, shorter recharge"`

### Task 3: Messages between two worlds

**Files:** Create `src/game/remote.ts`. Modify `src/game/world.ts` and `tests/helpers.ts`. Test: `tests/remote.test.ts`

**Interfaces:**
- Consumes: the `Message` type, `place`, and `World.outbox` from Task 1.
- Produces:
  - `receive(w: World, m: Message): void`. This task handles `me`, `release`, `start` and `found`; later tasks add the rest.
  - `stateOf(w: World): Extract<Message, { t: 'me' }>`
  - `golemSnapshot(w: World): GolemSnapshot`. Co-op host only; Task 6 uses it.
  - `step` pushes `{ t: 'release', ... }` to `w.outbox` for each local release when `w.online`.
  - `step` moves `w.other` towards its last reported position with `k = 1 - Math.exp(-12 * dt)`. A gap of over 4 metres snaps at once.
- Produces (`tests/helpers.ts`):
  - `pair(mode: 'coop' | 'duel'): { host: World; guest: World }`. Both are started.
  - `exchange(a: World, b: World): void`. It hands each outbox to the other world through `receive`, then empties both.
  - `runBoth(a, b, seconds, inputA?, inputB?)`. It steps both worlds in 0.02 s frames and calls `exchange` every frame, along with `a`'s and `b`'s `stateOf` messages.

- [ ] **Step 1: Write the failing tests**

```ts
test("each world sees the other's wizard where it is", () => {
  const { host, guest } = pair('coop');
  runBoth(host, guest, 1, { moveX: 1 });
  expect(guest.other!.x).toBeCloseTo(host.player.x, 0);
});
test("a release appears in the other world, owned by the other wizard", () => {
  const { host, guest } = pair('coop');
  cast(host, score(1), never); runBoth(host, guest, 0.04, { release: true });
  expect(guest.effects).toMatchObject([{ kind: 'fire', owner: 'other' }]);
  expect(guest.otherStaff).toEqual([]);
});
test('messages after the end change nothing', () => {
  const { host, guest } = pair('duel'); guest.phase = 'won';
  receive(guest, { t: 'release', id: 9, kind: 'storm', power: 1, size: 1, aim: 0, x: 0, z: -7, combined: false });
  expect(guest.effects).toEqual([]);
});
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/remote.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `receive`, `stateOf` and the outbox pushes.** `receive` ignores every message except `me` when `w.phase` is `'won'` or `'lost'`.
- [ ] **Step 4: Run them and see them pass.** Run: `npx vitest run tests/remote.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "exchange wizards and releases between two worlds"`

### Task 4: Duel spells against wizards

**Files:** Modify `src/game/effects.ts`, `src/game/combat.ts`, `src/game/remote.ts` and `src/game/world.ts`. Test: `tests/duel.test.ts`

**Interfaces:**
- Consumes: `pair`, `runBoth`, `exchange` and `place` from earlier tasks.
- Produces:
  - `DUEL_WARNING = 0.5` in `effects.ts`.
  - `hurtMe(w, amount, from: {x,z} | null, o?: { steady?: boolean; cancels?: boolean }): void` in `combat.ts`. This is the old `hitPlayer` generalised; `hitPlayer` stays as a wrapper for golem attacks.
  - A `'cast-cancelled'` game event, which `main.ts` turns into `controls.cancel()`. Add `Controls.cancel(): void`, which drops the stroke or the chant like `letGo` does but without pausing.
  - `receive` handles `deflect`.

**Rule.** In a duel, an effect owned by `'other'` does nothing to `w.player` until `e.age >= DUEL_WARNING`. Its hits are judged only on the local computer, against `w.player`. Effects owned by `'me'` never change `w.other`. Instant spells (`storm`, `frost`, `wind`, `blast`, `sandstorm`) resolve once, at age 0.5, with `struck` set, and their `life` grows by 0.5 in duels. Hail's stones start after 0.5. A fireball that touches a wizard or the edge before age 0.5 stops there and explodes at 0.5. Damage against a wizard uses the same numbers as against the golem:

| Spell | On the local wizard (duel, owner `'other'`) |
|---|---|
| fire | explosion within `EXPLOSION*size`: `14*power`, then burn `2/s` for `3*power` s (steady) |
| storm | in the line `14*size` by `0.8*size`: `10*power`, cancels the cast |
| frost | in a 40° cone `9*size`: `4*power`, `slowLeft = 4*power` (walking ×0.5) |
| wind | in a 60° cone `8*size`: pushed `5*power` away from the caster |
| blast | in a 180° cone `4*size`: `22*power` |
| sandstorm | in a 60° cone `8*size`: pushed `4*power`, cancels the cast |
| lavawall / icewall | touching: `8*power/s` steady, or `slowLeft = max(slowLeft, 0.2)` |
| firewhirl / blizzard | within the radius: `6*power/s` steady, or `2*power/s` steady plus slow |
| hail / rocks | as against the golem, within the radius |
| tornado | pulled towards the centre for 3 s, then `8*power` and `holdLeft = 1*power` (can't move) |
| steam (owned by either) | while a wizard is inside the other wizard's steam, aim help can't snap to them |

- **Wind deflect:** when my wind's cone (60°, `8*size`) touches a flying `fire` or `firewhirl` owned by `'other'`, my computer turns it round towards `w.other`, sets its owner to `'me'`, and sends `{ t: 'deflect', id, angle }`. On receiving that, the other computer finds its own effect with that `id` and owner `'me'`, sets owner `'other'` and the new angle.
- **Aim help:** `target()` snaps to `w.other` in duels, under the same distance and angle rule it uses for the golem.

- [ ] **Step 1: Write the failing tests**

```ts
test('lightning shows its mark for 0.5 seconds before it can hurt', () => {
  const { host, guest } = pair('duel'); host.player.aim = Math.PI; // facing the guest at z -7
  cast(host, score(1, { spell: 'storm' }), never); runBoth(host, guest, 0.04, { release: true });
  runBoth(host, guest, 0.4);
  expect(guest.player.hp).toBe(100);
  runBoth(host, guest, 0.2);
  expect(guest.player.hp).toBe(90);
});
test("a dodge on the target's own screen always counts", () => {
  const { host, guest } = pair('duel'); host.player.aim = Math.PI;
  cast(host, score(1, { spell: 'storm' }), never); runBoth(host, guest, 0.04, { release: true });
  runBoth(host, guest, 0.36);
  runBoth(host, guest, 0.3, {}, { dodge: true });
  expect(guest.player.hp).toBe(100);
});
test('lightning cancels a cast in progress', () => { /* guest input chanting: true; expect events to contain 'cast-cancelled' */ });
test('frost slows the other wizard for 4 seconds', () => { /* guest.player.slowLeft ≈ 4 after 0.5 s; guest walks half as far */ });
test('wind sends a flying fireball back at its caster', () => {
  /* host fire flying at guest; guest releases wind; afterwards both worlds show the fire owned by the host's side
     ('me' in host, 'other' in guest) heading to the host, and the host loses health from the explosion */
});
test('a fireball at close range waits for 0.5 seconds before exploding', () => { /* guest 3 m away: hp 100 at 0.3 s, lower at 0.6 s */ });
test('a misfire never takes the last point of health in a duel', () => { /* hp 3, misfire: hp 1 */ });
test('steam stops aim help snapping to the wizard inside it', () => { /* guest inside guest-owned steam: host blizzard lands DEFAULT_REACH ahead, not on the guest */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/duel.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the rule and the table above.**
  - Hit checks take a target spot and body radius: `inCone(e, to, body, range, degrees)` and `inLine(...)`. Golem checks pass `GOLEM_BODY`, and wizard checks pass `PLAYER_BODY = 0.5` (export it from `golem.ts`).
  - `movePlayer` applies `slowLeft` (×0.5) and `holdLeft` (no movement), and counts both down.
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "duel spells hit wizards after a half-second warning"`

### Task 5: Duel rounds

**Files:** Create `src/game/duel.ts`. Modify `src/game/world.ts`, `src/game/combat.ts` and `src/game/remote.ts`. Test: `tests/duel.test.ts`

**Interfaces:**
- Produces:
  - `World` gains `duel: { round: number; wins: { me: number; other: number }; state: 'waiting' | 'countdown' | 'fight' | 'between' | 'over'; left: number } | null`. It is set in duels and starts as `'waiting'`.
  - `stepDuel(w, dt)`, called from `step`. On the host it runs the rounds and pushes `round` messages. On the guest it only counts `left` down.
  - `receive` handles `round` (the guest swaps `me` and `other`), `fell`, `start` and `again`.
- Rules (host):
  - `'waiting'` lasts until `w.started`.
  - Then `'countdown'` for 3 s. Spells can't be cast, and wizards can't move or release.
  - Then `'fight'` for 120 s. A local wizard at 0 health pushes `{ t: 'fell' }`; on the host, that, or the host itself reaching 0, ends the round. At 120 s, more health wins. A tie replays the round without a point.
  - Then `'between'` for 3 s: health resets to 100, positions to the starts, and the staffs, effects, `slowLeft` and `holdLeft` are cleared.
  - The first to 2 wins makes `'over'` and sets the phase to `'won'` or `'lost'` on each side.

- [ ] **Step 1: Write the failing tests**

```ts
test('a round starts after a 3-second countdown, with no casting before it', () => { /* duel.state countdown → fight at 3 s; cast during countdown gives outcome null */ });
test('first to two rounds wins the duel on both computers', () => {
  const { host, guest } = pair('duel');
  for (const _ of [1, 2]) { runBoth(host, guest, 3.1); guest.player.hp = 0; guest.outbox.push({ t: 'fell' }); runBoth(host, guest, 3.2); }
  expect([host.phase, guest.phase]).toEqual(['won', 'lost']);
  expect(host.duel!.wins).toEqual({ me: 2, other: 0 });
});
test('after 2 minutes the wizard with more health wins the round', () => { /* host hp 60, guest 40, run 123 s: host wins round 1 */ });
test('a tie at 2 minutes replays the round without a point', () => { /* both 50: wins stay 0-0, round number unchanged */ });
test('a new round resets health, places, staffs and effects', () => { /* after 'between': hp 100, player z 7 / other z -7, staff [] */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/duel.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `duel.ts` and wire it in.**
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "best-of-three duel rounds, decided by the host"`

### Task 6: The co-op golem

**Files:** Modify `src/game/golem.ts`, `src/game/combat.ts`, `src/game/effects.ts` and `src/game/remote.ts`. Test: `tests/coop.test.ts`

**Interfaces:**
- Produces:
  - `COOP_HEALTH = 480`.
  - `Golem` gains `attackId: number; target: Owner | null; hurt: { at: number; by: Owner; amount: number }[]`.
  - `hurtGolem(w, amount, kind, steady = false, by: Owner = 'me')`.
  - On the host, after each step, `step` pushes `{ t: 'golem', g: golemSnapshot(w) }` at most 20 times a second, and `{ t: 'strike', ... }` at each attack's strike.
  - `receive` handles `golem`, `strike`, `interrupt` and `over`.
- Rules:
  - **Host only.** The golem acts only on the host, and only once `w.started`.
  - **Target.** It chooses whichever wizard did the most damage in the last 4 s; otherwise the closer one. A downed wizard is never the target.
  - **Health.** Its health is `COOP_HEALTH`.
  - **Guest.**
    - The guest never runs `act`. It takes each snapshot and smooths its position like `w.other`.
    - On a `strike`, the guest runs that attack against its own wizard with the same code: slam radius; rocks it simulates itself; a charge it moves itself for `CHARGE_SECONDS`, ignoring snapshots for the position until it ends.
    - On the guest, `hurtGolem`, `pushGolem`, `slow` and burn don't change the golem's state, but still give `golem-hit` events.
  - **Every computer judges every golem attack against its own wizard only.** The host doesn't hit `w.other`.
  - **Counters (spec rule 5).**
    - When the guest's own spell would `interrupt` an attack whose snapshot `target` is the guest, the guest ignores that attack's later `strike` and sends `{ t: 'interrupt', attackId }`.
    - The host applies an `interrupt` only if `g.attackId` still matches and `g.state` is `'warn'` or `'attack'`.
    - When the target is the host, the host's own copy of the guest's spell decides.
  - **No friendly fire.** In co-op, effects owned by `'other'` never hurt, push, slow or cancel `w.player`. Test: `a partner's blast never hurts`.
  - **Partner's shield.** When judging a golem hit on `w.player`, a `stone` effect owned by `'other'` also blocks it if `w.player` is behind `w.other` (within 2 m and on the far side from the golem).
  - **End.** The host decides `won` (golem at 0 health) and `lost` (both downed, see Task 7), and sends `{ t: 'over', won }`.

- [ ] **Step 1: Write the failing tests**

```ts
test('the co-op golem has 480 health and waits until both have started', () => { /* host.golem.hp 480; unstarted: no 'warn' event in 10 s */ });
test('it goes after the closer wizard, then whoever hurt it most in the last 4 seconds', () => { /* … */ });
test('it never targets a downed wizard', () => { /* … */ });
test('the guest judges a slam against itself, and a dodge on its screen counts', () => {
  /* golem slams near both; guest dodges as the strike message arrives: guest hp 100, host hp 80 */
});
test("the guest's lightning during a warning aimed at it always stops that attack for the guest", () => {
  /* deliver the interrupt to the host only after the host has struck: guest hp unchanged; host golem is in 'rest' afterwards */
});
test("only the host's world changes the golem's health", () => { /* guest fire hits: guest.golem.hp unchanged until the next snapshot */ });
test("a partner's shield protects a wizard standing behind it", () => { /* … */ });
test("a partner's blast never hurts", () => { /* guest releases blast standing next to host: host hp 100 */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/coop.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the rules above.**
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS. Single-player golem tests are unchanged.
- [ ] **Step 5: Commit.** `git commit -m "co-op golem run by the host, each player judging their own hits"`

### Task 7: Knocked down, revive, and fighting alone

**Files:** Modify `src/game/combat.ts`, `src/game/world.ts` and `src/game/remote.ts`. Test: `tests/coop.test.ts`

**Interfaces:**
- Produces:
  - `REVIVE_SECONDS = 3`, `REVIVE_REACH = 2`.
  - `goAlone(w: World): void`. It sets `online` to `null`, keeps the phase, and scales the golem's health by `1 / 1.6`. If this computer was the guest, it starts running the golem from its copy.
  - Game events `'downed'` and `'revived'`.
- Rules:
  - In co-op, a hit that takes the local wizard to 0 sets `downed`.
  - A downed wizard can't move, cast or release, and the golem ignores it.
  - The downed computer counts `reviving` up while `w.other` is within 2 m and not downed, and resets it otherwise. At 3 s it sets `hp = PLAYER_HEALTH / 2` and `downed = false`.
  - The host ends the fight as lost when both are downed at the same moment in its view.
  - A misfire never knocks down, as the existing rule already does.

- [ ] **Step 1: Write the failing tests**

```ts
test('at 0 health a co-op wizard is knocked down, not out', () => { /* host.phase 'fight', player.downed true, can't move */ });
test('standing within 2 metres for 3 seconds revives at half health', () => { /* 2.9 s: still down; 3.1 s: hp 50 */ });
test('stepping away resets the revive', () => { /* … */ });
test('the fight is lost only when both are down', () => { /* both downed → both phases 'lost' after exchange */ });
test('fighting alone scales the golem down and lets the guest run it', () => { /* goAlone(guest): golem hp 480 → 300 and it attacks */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/coop.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "co-op: knocked down, revived, or fight on alone"`

### Task 8: Combined spells

**Files:** Modify `src/game/effects.ts` and `src/game/remote.ts`. Test: `tests/coop.test.ts`

**Interfaces:**
- Produces:
  - `COMBINE_SECONDS = 1`.
  - `w.recent: { owner: Owner; kind: SpellKind; at: number; aimed: boolean }[]`, on the host only.
  - Game event `{ type: 'combined', mix }`.
  - `receive` handles `found`. It adds the mix to `w.stats.found`, and `main.ts` saves it like any other found mix.
- Rules (host):
  - On each release, by either owner, record whether it was aimed at the golem: within `CASTING_RANGE` and `AIM_HELP` of the golem, from the caster.
  - If a record from the other owner is within 1 s, both kinds are base spells (`SpellId`), they differ, and both were aimed, then place `mixOf(a, b)` with the power of the weaker of the two.
    - Area and cloud mixes go at the golem.
    - `lavawall` and `icewall` go `GOLEM_BODY + 2` from the golem towards the nearer wizard, facing the golem.
  - Remove both records. Send `release` with `combined: true` and `found`.
  - Each player's own spells still happen.

- [ ] **Step 1: Write the failing tests**

```ts
test.each(MIX_IDS)('both players releasing at the golem within a second makes %s', mix => { /* MIX_PAIRS[mix]: host casts a, guest casts b, 0.5 s apart: both worlds have an effect of kind mix; both stats.found contain mix */ });
test('more than a second apart makes no combined spell', () => { /* 1.2 s apart */ });
test('a spell not aimed at the golem makes no combined spell', () => { /* guest aim turned 90° */ });
test('a lava wall appears between the golem and the nearer wizard, facing the golem', () => { /* position and angle */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/coop.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run all unit tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "co-op combined spells"`

### Task 9: Codes, links and the session

**Files:** Create `src/net/code.ts`, `src/net/link.ts` and `src/net/session.ts`. Test: `tests/code.test.ts` and `tests/session.test.ts`

**Interfaces:**
- Produces (`code.ts`):
  - `CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'`
  - `makeCode(random = Math.random): string`
  - `normaliseCode(typed: string): { code: string } | { problem: string }`. It uppercases and drops spaces and dashes. A wrong length or a character outside the alphabet returns a problem in plain words.
- Produces (`link.ts`):

```ts
export interface Link { send(m: Message): void; close(): void; onMessage: (m: Message) => void; onPeer: (here: boolean) => void; onProblem: (p: 'full' | 'service') => void }
export type OpenLink = (code: string) => Promise<Link>;
export function linkedPair(delayMs = 0): [OpenLink, OpenLink];  // in memory, for tests; the second open of a code joins the first
```

- Produces (`session.ts`):

```ts
export type SessionState =
  | { s: 'idle' } | { s: 'hosting'; code: string } | { s: 'joining'; code: string }
  | { s: 'connected'; ms: number; slow: boolean } | { s: 'lost'; left: number }
  | { s: 'failed'; why: 'no-connection' | 'full' | 'service' | 'version'; mine?: string; theirs?: string }
  | { s: 'gone' };
export class Session {
  constructor(open: () => Promise<OpenLink>, version: string);
  state: SessionState; mode: 'coop' | 'duel' | null; host: boolean;
  onState: (s: SessionState) => void; onMessage: (m: Message) => void;  // game messages only
  hostGame(mode: 'coop' | 'duel', random?: () => number): Promise<string>;
  join(code: string): Promise<void>;
  send(m: Message): void;
  frame(now: number): void;  // called from the frame loop: pings, timeouts, lost/back/gone
  leave(): void;             // sends bye, closes
}
```

- Rules:
  - **Hello.** The joiner sends `hello {version}` when its peer appears. The host replies `hello {version, mode}`, and both become `connected`.
  - **Versions.** If they differ, both go to `failed: 'version'` with `mine` and `theirs`. The UI says the one with the older version should reload or update.
  - **Joining.** The joiner fails with `'no-connection'` if it isn't connected 20 000 ms after `join`. The host waits with no time limit.
  - **Pings.** `frame` sends `ping` every 1000 ms, and a received `ping` is answered with `pong`. `ms` is the average round trip of the last 5 pongs; `slow` means `ms > 250`.
  - **Lost, back and gone.** It goes `lost` after 2000 ms with no message of any kind, and back to `connected` on any message. `left` counts down from 15, and it goes `gone` at 0, after sending `bye` and closing.
  - **Problems.** A `bye` that arrives means `gone`. `onProblem('full')` gives `failed: 'full'`, and `'service'` gives `failed: 'service'`.
  - **Sending.** Pings are sent from `frame` only, so a hidden tab, whose frames stop, goes silent.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/code.test.ts
test('codes use 5 letters with no 0, O, 1 or I', () => { for (let i = 0; i < 500; i++) expect(makeCode()).toMatch(/^[A-HJKMNP-Z2-9]{5}$/); });
test('normalises typed codes', () => {
  expect(normaliseCode(' k7m-pq ')).toEqual({ code: 'K7MPQ' });
  expect(normaliseCode('K0MPQ')).toHaveProperty('problem');
  expect(normaliseCode('K7MP')).toHaveProperty('problem');
});
// tests/session.test.ts — two Sessions over linkedPair(), driven with frame(t)
test('host and friend connect, and agree on the mode', async () => { /* both 'connected'; joiner.mode 'duel'; host.host true */ });
test('join times out after 20 seconds', async () => { /* no host: frame(19_999) joining; frame(20_000) failed no-connection */ });
test('different versions are explained on both sides', async () => { /* failed version, mine/theirs */ });
test('a full room explains itself', async () => { /* onProblem('full') → failed full */ });
test('silence for 2 seconds is lost, a message brings it back, 15 more seconds is gone', async () => { /* … */ });
test('a slow connection is reported above 250 ms', async () => { /* linkedPair(150): ms ≈ 300, slow true */ });
```

- [ ] **Step 2: Run them and see them fail.** Run: `npx vitest run tests/code.test.ts tests/session.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them and see them pass.** Run: `npx vitest run tests/code.test.ts tests/session.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "connection codes and the session"`

### Task 10: The real connection and the test connection

**Files:** Create `src/net/trystero-link.ts` and `src/net/local-link.ts`. Modify `package.json`, `vite.config.ts`, `src/vite-env.d.ts` (or the existing global types) and `scripts/check-size.mjs` (only if it needs to know about the new chunk). Test: the build check.

**Interfaces:**
- Produces:
  - `openTrystero: OpenLink`. It calls `joinRoom({ appId: 'tiny-magic/two-player', password: code, maxUsers: 2 }, 'room-' + code)` with one `makeAction('m')` channel for `Message`s. `onUserJoin` and `onUserLeave` map to `onPeer`, and the `room-full` error maps to `onProblem('full')`.
  - `openLocal(delayMs: number): OpenLink`. It uses a `BroadcastChannel('tiny-magic-' + code)`, plus a hello handshake so each side sees `onPeer(true)`.
  - `__VERSION__`, defined from `package.json`'s `version`.
- Rules:
  - **Loading.** `main.ts` gets the link only through `await import('./net/trystero-link')`, so Trystero stays out of the first load. The local link is chosen only when `import.meta.env.MODE === 'test'` and the URL has `?link=local` (with an optional `&delay=200`).
  - **Before writing any code**, check from the installed Trystero 0.27 types that `makeAction` returns `{ send, onMessage }` and how the room-full error is reported. Adjust the calls if they differ, and note it in the commit.

- [ ] **Step 1: Install.** Run: `npm install trystero@0.27.0 --save-exact`. Expected: `package.json` lists `"trystero": "0.27.0"`.
- [ ] **Step 2: Implement both links and the version define.**
- [ ] **Step 3: Build and check the size.** Run: `npm run check`. Expected: PASS. "First load" stays under 8 MB, and no file contains `__tiny`.
- [ ] **Step 4: Commit.** `git commit -m "connect through Trystero, or a local test channel"`

### Task 11: Wiring it into the game, and the second wizard on screen

**Files:** Create `src/net/online.ts`. Modify `src/main.ts`, `src/view/models.ts`, `src/view/scene.ts` and `src/view/spell-view.ts`.

**Interfaces:**
- Consumes: `Session`, `receive` and `stateOf` from Tasks 3 and 9, `goAlone`, and the game events from Tasks 4 to 8.
- Produces:
  - `class Online { constructor(session: Session); begin(world: World): void; beforeStep(w: World): void; afterStep(w: World, now: number): void; }`
    - `beforeStep` applies the messages that arrived. It also sets `w.frozen` while the session is `lost`, and clears it when the session is `connected`.
    - `afterStep` sends `stateOf(w)` 20 times a second and empties `w.outbox` into the session.
  - `makeWizard(robe = COLORS.robe)`. The friend's wizard uses a second robe colour, chosen by the builder.
- Rules for `main.ts`:
  - **Menus.** Online, `onPause` and `onBook` open their menu without pausing the world. Input becomes `still`, and `player.away` is `true` while a menu is open.
  - **Starting.** Once both players have pressed Start, the host sends `start`, and both set `w.started`.
  - **Leaving the result screen** sends `again`, and both return to the connected lobby (Task 12).
  - **Cancelled casts.** A `'cast-cancelled'` event calls `controls.cancel()` and `hud.note('Your cast was broken.')`.
  - **The test hook** (`__tiny`) also exposes `online` and `session`.
- Scene:
  - Draw `w.other` with the second model and its `otherStaff` orbs, using the same staff code as the local wizard.
  - Draw the golem from the guest's copy as it is now.
  - **Duel warning marks:** while an effect owned by `'other'` is under `DUEL_WARNING` old, show its line, cone or circle on the ground in the spell's colour. This uses the same kind of mesh as `slamMark` and `chargeMark`.

- [ ] **Step 1: Implement `Online`, the `main.ts` changes and the scene changes.**
- [ ] **Step 2: Type-check, run the unit tests, and run the single-player e2e tests to confirm nothing changed.** Run: `npx tsc --noEmit && npm test && npx playwright test --project=game`. Expected: all PASS.
- [ ] **Step 3: Commit.** `git commit -m "wire online play into the game and draw the second wizard"`

### Task 12: Menus and HUD for playing together

**Files:** Modify `src/ui/screens.ts`, `src/ui/hud.ts`, `src/ui/styles.css` and `src/main.ts`. Test: `tests/e2e/online.spec.ts` (written in Task 13; this task checks by hand with two local tabs, as below).

**Interfaces:**
- Produces: `Actions` gains `together(): void; host(mode): void; join(code: string): void; start(): void; again(): void; leaveOnline(): void; alone(): void`.
- Screens. The copy is fixed by the spec where it is quoted.
  - **Title:** adds `Play together`.
  - **Together:** `Co-op: fight the golem together` and `Duel: wizard against wizard`. Each leads to Host or Join.
  - **Host:** `Your code:` and the code, `Copy link` (copies `location.origin + location.pathname + '?join=' + code`), `Waiting for your friend…`, and `Cancel`.
  - **Join:** a code input, `Join`, and the `normaliseCode` problem shown under the input. Opening the game with `?join=CODE` opens this screen with the code filled in. It still needs a click, because sound and mouse capture need one.
  - **Connecting failed:** for `no-connection`, explain a strict network or the service being down, suggest another network or a phone hotspot, and offer `Try again`. For `full`, say the game already has two players. For `version`, show both versions and which side should reload. For `service`, say the connection service isn't answering.
  - **Connected lobby:** `Connected to your friend`, then `Start`, the mode, and `Leave`.
  - **Lost:** `Lost your friend` with the seconds left. After `gone`, co-op offers `Keep fighting alone` and `Leave`; a duel shows "The duel ended with no winner" and `Leave`.
  - **Results:**
    - Co-op: time, each player's casts and average accuracy, and the mixes found, with combined ones marked "(together)". The friend's casts and accuracy arrive in the `over` message; extend it with `casts` and `qualitySum`.
    - Duel: the round score, then each player's casts, accuracy and mixes found.
- HUD:
  - The friend's or rival's health bar.
  - The rival's held spells, with rune icons, while in a duel.
  - "Your friend is in the menu" while `w.other.away`.
  - "You're down. Your friend can revive you by standing next to you.", with revive progress.
  - The duel round banner (3, 2, 1, and the round score).
  - A small connection indicator in ms, and "Your friend's connection is slow" while `slow`.

- [ ] **Step 1: Implement the screens and HUD parts.**
- [ ] **Step 2: Check by hand with two tabs.** Run: `npx vite --mode test`, then open two tabs at `/?link=local&delay=200`. Host co-op in one and join with the code in the other. Expected: both wizards are visible and the golem attacks. Esc in one shows "Your friend is in the menu" in the other.
- [ ] **Step 3: Commit.** `git commit -m "menus and HUD for playing together"`

### Task 13: End-to-end tests, the real-service check, and documentation

**Files:** Create `tests/e2e/online.spec.ts`, `tests/e2e/online-real.manual.ts` and a `tests/e2e/two.ts` helper. Modify `playwright.config.ts`, `README.md`, `CREDITS.md` and `public/credits.txt`.

**Interfaces:**
- Produces:
  - `openTwo(browser, mode): Promise<{ host: Page; guest: Page }>` in `tests/e2e/two.ts`. It opens two pages in one context at `/?link=local&delay=200`, using the fake mouse capture from `game.ts` `open`. It hosts, joins with the shown code, and presses Start on both.
  - Playwright projects: `online` (`online.spec.ts`, Chrome), added to `npm run e2e`; and `online-real` (`online-real.manual.ts`), which is not in any script. The real one uses two separate browser contexts and the real Trystero link (no `?link`).
- Docs:
  - README "Play together": how to host and join; that the friend needs the game at an `https://` address or their own `localhost` copy; that some strict networks can't connect; and the `online` and `online-real` test commands.
  - README privacy section, as the spec's privacy wording says:
    - The connection services see a random room code and both players' network addresses.
    - The other player receives moves, cast results and settings that affect play.
    - Audio and heard words go to no one.
    - Single-player still contacts no one except to download the game.
  - Credits: Trystero (MIT), with its notice.

- [ ] **Step 1: Write the e2e tests**

```ts
test('co-op: both see each other and can win', async ({ browser }) => {
  /* openTwo coop; guest moves: host's world.other moves; set host golem hp 1 via __tiny and hit it: both show the co-op result */
});
test('co-op: a dodge on the guest screen counts despite a 200 ms delay', async ({ browser }) => { /* … */ });
test('duel: a round is won and the score shows on both', async ({ browser }) => { /* … */ });
test('Esc online opens the menu without pausing, and the friend is told', async ({ browser }) => { /* … */ });
test('a hidden tab freezes both and comes back', async ({ browser }) => {
  /* emulate hidden on guest (stop its frames): host shows "Lost your friend" within 3 s; restore: both play on */
});
test('a friend who leaves for good: co-op can fight on alone', async ({ browser }) => { /* close guest; after 17 s host clicks "Keep fighting alone" */ });
```

- [ ] **Step 2: Run them.** Run: `npx playwright test --project=online`. Expected: PASS.
- [ ] **Step 3: Run the real-service check once by hand.** Run: `npx playwright test --project=online-real`. Expected: PASS, with a working internet connection. Note the result in the commit message.
- [ ] **Step 4: Write the README and credits changes. Run the full checks.** Run: `npm test && npm run check && npm run e2e`. Expected: all PASS.
- [ ] **Step 5: Commit.** `git commit -m "test two players end to end and document online play"`

---

## After the plan

The spec asks for a real game between two different homes, with one player on a phone hotspot, before calling it done. That can only be done by you and a friend. Record what happened in the README's test notes.

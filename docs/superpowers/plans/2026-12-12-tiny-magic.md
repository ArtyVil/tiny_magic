# Tiny Magic Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first playable version of Tiny Magic: a practice area and one golem fight, with five spells cast by voice or by drawing.

**Architecture:** Casting rules and the fight are plain TypeScript with no graphics, so they can be tested fast and exactly. Three.js draws the fight state, and HTML on top shows the interface. Voice runs in a Web Worker on the player's computer and loads separately, so the game starts without it.

**Tech Stack:** TypeScript 7.0.2, Vite 8.4.2, Three.js 0.187.0, vosk-browser 0.0.8 with vosk-model-small-en-us-0.15, Vitest 5.1.2, Playwright 1.66.0 (using installed Chrome, `channel: 'chrome'`).

**Spec:** `docs/superpowers/specs/2026-12-12-tiny-magic-design.md`

## Global Constraints

- A cast with accuracy of 90% or more never fails by chance.
- Audio is never saved or sent anywhere. The game makes no request to another host.
- Nothing is copied from Small Magic or Meowgic. Every outside asset is listed in `CREDITS.md` with its licence.
- First load without voice is under 8 MB. No published file is over 25 MB.
- 60 fps at 1280 × 720 on Intel Iris Xe, never below 45 during the biggest spell.
- Current desktop Chrome, Edge and Firefox. Static files only.
- Every result is shown as text and sound as well as colour.
- `docs/reference/casting-test.js` is the reference for scoring values. Rewrite it in TypeScript; don't import it.

## Review Focus

1. The window loses focus while E or the right mouse button is held: the cast ends cleanly and nothing stays stuck. (Task 9)
2. E is tapped without speaking: free retry, no pause, and the ready spell is kept. (Tasks 2 and 6)
3. The microphone is blocked, or unplugged mid-game: a clear message appears and drawing still works. (Task 5)
4. The tab is hidden during a fight: the game pauses, and the player is not hit by a burst of missed time. (Tasks 6 and 9)
5. Saved data is corrupt or storage is refused: the game starts with an empty spellbook instead of breaking. (Tasks 4 and 10)

## Files

| File | Responsibility |
|---|---|
| `src/spells.ts` | Spell, chant, rune and mix data; shared types |
| `src/casting/odds.ts`, `chant.ts`, `rune.ts`, `clarity.ts` | Odds, chant scoring, rune scoring, background noise |
| `src/voice/download.ts`, `listener.ts`, `capture.worklet.ts` | Fetch and keep the voice files; microphone to words |
| `src/game/world.ts`, `effects.ts`, `golem.ts` | Fight state, what spells do, enemy behaviour |
| `src/view/scene.ts`, `spell-view.ts`, `quality.ts` | 3D arena and characters, spell visuals, automatic quality |
| `src/ui/hud.ts`, `screens.ts`, `store.ts`, `sound.ts`, `styles.css` | Interface, menus, saved data, sound |
| `src/controls.ts`, `src/main.ts` | Input; joins everything together |
| `scripts/prepare-voice.mjs` | Splits the voice model into publishable parts |

---

### Task 1: Project, spell data and odds

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/spells.ts`, `src/casting/odds.ts`. Test: `tests/odds.test.ts`

**Interfaces (Produces):**

```ts
// spells.ts
type SpellId = 'fire' | 'stone' | 'wind' | 'frost' | 'storm';
type MixId = 'steam' | 'lavawall' | 'firewhirl' | 'blast' | 'icewall' | 'blizzard' | 'hail' | 'sandstorm' | 'rocks' | 'tornado';
type RuneId = 'triangle' | 'circle' | 'wave' | 'star' | 'zigzag';
interface Spell { id: SpellId; name: string; chant: string[]; rune: RuneId }
const SPELLS: Spell[]; const MIX_NAMES: Record<MixId, string>; const VOCAB: string[];
function mixOf(a: SpellId, b: SpellId): MixId;       // same answer in either order
// odds.ts
type Outcome = 'work' | 'altered' | 'weak' | 'misfire' | 'fizzle';
type Odds = Partial<Record<Outcome, number>>;
function oddsFor(quality: number, mixed: boolean): Odds;
function roll(odds: Odds, random: number): Outcome;  // random is in [0, 1)
```

- [ ] **Step 1:** Run `git init`. Add `node_modules`, `dist`, `public/voice`, `report`, `casting-test` and `.claude` to `.gitignore`. Install the exact versions above. Add scripts `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`) and `e2e` (`playwright test`).
- [ ] **Step 2:** Write the failing tests:

```ts
test.each([
  [0.95, false, { work: 1 }],
  [0.9,  true,  { altered: 1 }],
  [0.75, false, { work: 0.775, weak: 0.1575, fizzle: 0.0675 }],
  [0.6,  true,  { altered: 0.88, fizzle: 0.12 }],
  [0.3,  false, { work: 0.1, misfire: 0.27, fizzle: 0.63 }],
  [0.29, false, { fizzle: 1 }],
])('odds at %s, mixed %s', (q, m, want) => {
  const got = oddsFor(q, m);
  for (const k of ['work','altered','weak','misfire','fizzle'] as const)
    expect(got[k] ?? 0).toBeCloseTo(want[k] ?? 0, 4);
});
test('odds always total 1', () => { for (let q = 0; q <= 1; q += 0.01) for (const m of [true, false])
  expect(Object.values(oddsFor(q, m)).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6); });
test('a clean cast never fails', () => { for (let r = 0; r < 1; r += 0.001) expect(roll(oddsFor(0.9, false), r)).toBe('work'); });
test('ten distinct mixes, same in either order', () => {
  const ids = SPELLS.map(s => s.id), seen = new Set<string>();
  for (const a of ids) for (const b of ids) if (a !== b) { expect(mixOf(a, b)).toBe(mixOf(b, a)); seen.add(mixOf(a, b)); }
  expect(seen.size).toBe(10); });
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, modules not found.
- [ ] **Step 4:** Implement both files. Chants, mix pairs and names come from the spec tables. Round quality to two decimals before choosing a band.
- [ ] **Step 5:** Run `npm test` (PASS) and `npm run build` (no errors).
- [ ] **Step 6:** Commit, including `docs/` and `tests/fixtures/`: `add project, spell data and casting odds`.

### Task 2: Chant scoring and noise check

**Files:** Create `src/casting/chant.ts`, `src/casting/clarity.ts`. Test: `tests/chant.test.ts`

**Interfaces:**
- Consumes: `SPELLS`, `VOCAB`, `mixOf` (Task 1)
- Produces:

```ts
interface HeardWord { word: string; conf: number }            // '[unk]' means not a spell word
type RetryReason = 'no-words' | 'unclear' | 'too-noisy' | 'too-short';
type CastScore =
  | { kind: 'judged'; spell: SpellId; quality: number; mix: MixId | null; great: boolean; hits: boolean[]; swapped: string[] }
  | { kind: 'retry'; reason: RetryReason };                   // hits and swapped are [] for runes
function scoreChant(heard: HeardWord[], clarity: number): CastScore;
function clarityOf(levels: number[]): number;  // 85th percentile loudness / 10th percentile, ignoring zeros; Infinity if empty
```

- [ ] **Step 1:** Write failing tests. `say(text, clarity = 10)` gives every word a confidence of 1.

| Input | Expected |
|---|---|
| `rise bright flame and burn` | fire, quality 1, mix null |
| `rise bright flame burn` | fire, quality 0.958 |
| `rise bright flame and` | fire, quality 0.75 |
| `rise bright` | fire, quality 0.375 |
| `rise bright frost and burn` | fire, quality 0.667, mix `steam`, swapped `['frost']` |
| `stand strong stone and break` | stone, quality 0.75, mix `rocks` |
| `great rise bright flame and burn` | fire, quality 1, great true |
| `burn and flame bright rise` | quality below 0.3 |
| a correct chant plus one repeated word | quality 0.95 |
| no words; only `great` | retry `no-words` |
| `[unk] [unk] rise` | retry `unclear` |
| a full chant with every confidence 0.5 | retry `unclear` |
| `rise bright flame`, clarity 2.9 | retry `too-noisy` |
| full chant, clarity 1.5 | judged, quality 1 |
| `rise bright flame`, clarity 3 | judged |

  Also: every chant in `SPELLS` scores 1 for its own spell, and `clarityOf([0, 0.1, 0.1, 0.1, 0.5, 0.5])` is 5.
- [ ] **Step 2:** Run `npm test -- chant`. Expected: FAIL.
- [ ] **Step 3:** Implement, using the reference file's in-order weighted match (weights 1.25, 1, 2, 0.25, 1.5). Choose the mix by the element word, then the final word, then the first one heard.
- [ ] **Step 4:** Run `npm test` (PASS). Commit: `add chant scoring and noise check`.

### Task 3: Rune scoring

**Files:** Create `src/casting/rune.ts`. Test: `tests/rune.test.ts`

**Interfaces:**
- Consumes: `CastScore` (Task 2), `SPELLS`, `mixOf`
- Produces: `type Point = [number, number]`; `const RUNE_SHAPES: Record<RuneId, Point[]>`; `function scoreRune(stroke: Point[], screenHeight: number): CastScore`

- [ ] **Step 1:** Write failing tests with a seeded random helper that adds a smooth wobble (size as a fraction of the rune's width), 60 strokes per case:
  - Each ideal shape scores at least 0.97 for its own spell when reversed, moved, scaled ×0.5 and ×2, or tilted 15°.
  - Wobble 0.06: the right spell in 60 of 60, with median quality at least 0.75.
  - Wobble 0.15: the right spell in at least 45 of 60.
  - **The first half of every rune never scores 0.6 or more for that rune's own spell.** This is the spiral fault from the test.
  - Fewer than 8 points, or under 80 px long: retry `too-short`.
  - Height above half of `screenHeight`: `great` is true. At exactly half: false.
  - A stroke averaged halfway between circle and triangle returns a non-null mix or a quality below 0.9.
  - A 2,000-point stroke scores in under 50 ms.
- [ ] **Step 2:** Run `npm test -- rune`. Expected: FAIL.
- [ ] **Step 3:** Implement from the reference: smooth, resample to 64 points, normalise, then compare with templates in both directions, tilted −20° to 20°. Closed shapes get 16 start points. The wave is two full periods of a sine, four times as wide as it is tall. Mix rule: best below 0.9, runner-up above 0.3, and a gap under 0.12. If the half-rune test fails for a shape, compare stroke length divided by rune size with the template's, and scale quality down by the ratio when it is below 0.75.
- [ ] **Step 4:** Run `npm test` (PASS). Commit: `add rune scoring`.

### Task 4: Voice files and download

**Files:** Create `scripts/prepare-voice.mjs`, `src/voice/download.ts`. Test: `tests/download.test.ts`

**Interfaces (Produces):**

```ts
interface VoiceManifest { version: string; size: number; parts: { file: string; size: number }[] }
type DownloadProblem = 'stalled' | 'failed' | 'incomplete';
class DownloadError extends Error { problem: DownloadProblem }
function downloadVoice(o: { base: string; onProgress(got: number, total: number): void;
  fetchFn?: typeof fetch; cache?: Cache | null; stallMs?: number }): Promise<Blob>;   // stallMs defaults to 20000
```

- [ ] **Step 1:** Write `prepare-voice.mjs`. It downloads `https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip`, checks the size is 41,205,931 bytes, repacks it as a `.tar.gz` with one top folder named `model`, and writes parts of at most 20 MB plus `manifest.json` to `public/voice/`. Run it; expected: every part is at most 20 MB, and the sizes add up to the manifest's `size`.
- [ ] **Step 2:** Write failing tests with a fake `fetch`: parts join in order; progress only rises and ends at `total`; no data for `stallMs` rejects with `stalled` and aborts the request; a 404 rejects with `failed`; a short part rejects with `incomplete`; a second call with a filled cache makes no part requests; a cached part of the wrong size is deleted and fetched again; a cache whose `put` throws still succeeds.
- [ ] **Step 3:** Run `npm test -- download` (FAIL), implement, and run again (PASS).
- [ ] **Step 4:** Commit: `add voice download with progress, retry and caching`.

### Task 5: Listening

**Files:** Create `src/voice/listener.ts`, `src/voice/capture.worklet.ts`, `playwright.config.ts`, `tests/e2e/voice.html`. Test: `tests/e2e/voice.spec.ts`

**Interfaces:**
- Consumes: `downloadVoice`, `VOCAB`, `clarityOf`, `HeardWord`
- Produces:

```ts
type VoiceState = 'loading' | 'ready' | 'failed' | 'blocked' | 'unplugged';
class Listener {
  state: VoiceState;
  onState: (s: VoiceState, detail: string) => void;
  onPartial: (text: string) => void;
  load(onProgress: (got: number, total: number) => void): Promise<void>;
  start(): Promise<void>;                                       // first call asks for the microphone
  stop(): Promise<{ heard: HeardWord[]; clarity: number }>;     // safe to call when not started
}
```

- [ ] **Step 1:** Write failing Playwright tests. The page replaces `getUserMedia` with a stream that plays a fixture from `tests/fixtures/voice/`, mixed with seeded noise. Noise levels are those that gave clarity of about 5 to 7 (moderate) and 1.6 to 1.9 (loud) in the casting test.
  - Quiet and moderate: all 12 full chants per level score at least 0.9 for the right spell.
  - Quiet and moderate: `swap` gives mix `steam`, and `half` scores between 0.3 and 0.6. Loud: both are retries. `chat` is a retry at every level.
  - Loud: every full chant either scores at least 0.9 or is a retry.
  - `stop()` resolves within 1 second.
  - `getUserMedia` rejecting gives state `blocked`. The track's `ended` event gives `unplugged`, and the next `start()` asks again.
  - No request goes to any host except the test server.
- [ ] **Step 2:** Run `npm run e2e -- voice`. Expected: FAIL.
- [ ] **Step 3:** Implement. Load `vosk.js` with a dynamic import, so it stays out of the first load. Limit the recogniser to `VOCAB` plus `[unk]`. Capture with the AudioWorklet, keep listening for 350 ms after `stop()`, then ask for the final result with a 3 second limit. Audio buffers are dropped once they are passed on.
- [ ] **Step 4:** Run again (PASS). Commit: `add on-device voice listening`.

### Task 6: Fight state and the ready spell

**Files:** Create `src/game/world.ts`. Test: `tests/world.test.ts`

**Interfaces:**
- Consumes: `CastScore`, `oddsFor`, `roll`
- Produces:

```ts
type SpellKind = SpellId | MixId;
interface ReadySpell { kind: SpellKind; power: number; great: boolean; readyIn: number; left: number }
interface CastResult { score: CastScore; odds: Odds | null; outcome: Outcome | null; kind: SpellKind | null }
interface Input { moveX: number; moveZ: number; aim: number; dodge: boolean; release: boolean; chanting: boolean; drawing: boolean }
interface World { time: number; phase: 'practice' | 'fight' | 'won' | 'lost'; paused: boolean;
  player: { x: number; z: number; hp: number; castPause: number }; ready: ReadySpell | null;
  golem: Golem | null; effects: Effect[]; stats: { casts: number; qualitySum: number; retriesInRow: number; found: MixId[] } }
type GameEvent = { type: string; [k: string]: unknown };
function createWorld(phase: 'practice' | 'fight'): World;
function cast(w: World, score: CastScore, random: () => number): CastResult;
function step(w: World, dt: number, input: Input, random: () => number): GameEvent[];
```

Values: arena radius 14, player health 100, walk speed 5 (× 0.6 while chanting), dodge 4 units over 0.25 s with a 1.2 s wait, world speed × 0.3 while drawing. Countdown of the ready spell uses world time. Until Tasks 7 and 8, `Effect` and `Golem` are declared in `world.ts` as `{ kind: SpellKind; x: number; z: number; left: number }` and `{ x: number; z: number; hp: number }`.

- [ ] **Step 1:** Write failing tests:
  - A working cast is ready at once for 12 s. A great one has `readyIn` 1, power 1.5, and cannot be released before then.
  - `weak` gives power 0.5. `altered` sets `kind` to the mix and adds it to `stats.found` once.
  - A new success replaces the ready spell. A fizzle keeps it and sets `castPause` to 1. During the pause, `cast` changes nothing and returns `outcome: null`.
  - A retry changes nothing except `retriesInRow`, which returns to 0 after a judged cast.
  - A misfire makes a 25% strength effect at the player. With 1 health left, the player survives it.
  - Walking outward for 60 s never leaves the arena.
  - `step(w, 30, …)` advances time by at most 0.1 s, and a paused world does not change.
- [ ] **Step 2:** Run `npm test -- world` (FAIL), implement, and run again (PASS).
- [ ] **Step 3:** Commit: `add fight state and ready spell`.

### Task 7: What spells do

**Files:** Create `src/game/effects.ts`; modify `src/game/world.ts`. Test: `tests/effects.test.ts`

**Interfaces (Produces):** `interface Effect { id: number; kind: SpellKind; x: number; z: number; angle: number; age: number; life: number; power: number }`; `function release(w: World, aim: number): void`; `function stepEffects(w: World, dt: number): GameEvent[]`

Starting values at power 1. Damage and duration scale with power.

| Kind | Effect |
|---|---|
| fire | Projectile, speed 16; 14 damage within 2.5, then 2 per second for 3 s |
| stone | Blocks frontal damage (120°) for 5 s |
| wind | Cone 60°, range 8; pushes 5 and turns rocks around |
| frost | Cone 40°, range 9; 4 damage, half speed for 4 s |
| storm | Instant line, range 14; 10 damage; interrupts a warning |
| steam | Radius 5 for 6 s; attacks aimed at a player inside miss 60% of the time |
| lavawall | 6 wide for 6 s; 8 damage per second on touch |
| firewhirl | Moves at 4 for 5 s; 6 damage per second within 2 |
| blast | 22 damage within 4 of the player's front |
| icewall | 6 wide for 6 s; blocks rocks, half speed on touch |
| blizzard | Radius 6 for 5 s; 2 damage per second, half speed |
| hail | 6 hits of 4 damage over 2 s, within 4 of the aim point |
| sandstorm | Cone 60°, range 8; pushes 4 and interrupts |
| rocks | 28 damage within 3, after 1.5 s, in a marked circle |
| tornado | Pulls within 7 for 3 s, then holds for 1 s; 8 damage |

- [ ] **Step 1:** Write failing tests: one per table row, using a still golem in range and checking its damage, speed, position or interruption. Also: a golem out of range is unaffected; power 0.5 halves damage; a shield stops a frontal hit but not one from behind.
- [ ] **Step 2:** Run `npm test -- effects` (FAIL), implement, and run again (PASS).
- [ ] **Step 3:** Commit: `add effects for all fifteen spells`.

### Task 8: The golem

**Files:** Create `src/game/golem.ts`; modify `src/game/world.ts`. Test: `tests/golem.test.ts`, `tests/fight.test.ts`

**Interfaces (Produces):** `interface Golem { x: number; z: number; angle: number; hp: number; state: 'walk' | 'warn' | 'attack' | 'rest' | 'held'; attack: 'slam' | 'throw' | 'charge' | null; timer: number; speedScale: number }`; `function stepGolem(w: World, dt: number, random: () => number): GameEvent[]`

Values: health 300, walk speed 2.2, 20 damage per hit. Warnings: slam 1.5 s, throw 1.8 s, charge 1.6 s. Rest 1.6 s between attacks. Slam radius 4, rock speed 11, charge speed 10. At 150 health or less, the rest time and walk are 25% faster; **warnings never drop below 1.5 s**. In practice, the target dummy is a `Golem` that never moves or attacks and returns to full health 2 s after its last hit.

- [ ] **Step 1:** Write failing tests: each attack lands on a still player, for 20 damage; each answer listed in the spec's table avoids it; storm during a warning cancels the attack; five hits end in `lost`; zero health ends in `won`; warnings stay at 1.5 s or more at half health.
- [ ] **Step 2:** Write a failing fight test. A scripted player dodges on 80% of warnings, makes one attack cast every 5 s at quality 0.8, and is played over 40 seeds. At least 30 fights are won, and the median winning time is between 120 and 240 seconds.
- [ ] **Step 3:** Run `npm test -- golem fight` (FAIL), implement, and run again (PASS). Tune only health, damage and rest time to meet the fight test.
- [ ] **Step 4:** Commit: `add golem and balance the fight`.

### Task 9: Arena, characters and controls

**Files:** Create `src/view/scene.ts`, `src/controls.ts`, `src/main.ts`. Test: `tests/e2e/play.spec.ts`

**Interfaces (Produces):** `class SceneView { constructor(canvas: HTMLCanvasElement); draw(w: World, aim: number, pitch: number, dt: number): void; resize(): void; setQuality(level: 0 | 1 | 2 | 3): void }`; `class Controls { read(): Input; onStroke(fn: (s: Point[]) => void): void; onChant(start: () => void, stop: () => void): void; strokeSoFar(): Point[] }`. In test mode only, `window.__tiny` exposes `{ world, listener }`.

- [ ] **Step 1:** Write failing Playwright tests: the page reaches `practice` with voice requests blocked; W moves the player; drawing a triangle with the right button held makes `fire` ready; a left click releases it; losing window focus while drawing or chanting ends it, and the next cast works; hiding the tab pauses the game; the right-click menu never opens; no console errors.
- [ ] **Step 2:** Run `npm run e2e -- play` (FAIL).
- [ ] **Step 3:** Implement. Use pointer lock. While the right button is held, mouse movement draws from the screen centre and the camera stays still. Build the island, wizard, dummy, golem and dusk sky from simple shapes in code. The golem's three warnings must be recognisable by pose alone.
- [ ] **Step 4:** Run again (PASS). Take screenshots of practice and of each warning, look at them, and fix anything unreadable. Commit: `add playable arena and controls`.

### Task 10: Interface, menus and saved data

**Files:** Create `src/ui/hud.ts`, `src/ui/screens.ts`, `src/ui/store.ts`, `src/ui/styles.css`; modify `src/main.ts`. Test: `tests/store.test.ts`, `tests/e2e/interface.spec.ts`

**Interfaces (Produces):** `interface Settings { volume: number; mouse: number; shake: number; flashes: boolean; quality: 'auto' | 0 | 1 | 2 | 3; largeText: boolean }`; `function loadStore(s?: Storage): { settings: Settings; found: MixId[] }`; `function saveStore(d: { settings: Settings; found: MixId[] }, s?: Storage): void`

- [ ] **Step 1:** Write failing store tests: a round trip works; invalid JSON, unknown mixes, out-of-range numbers and a `Storage` that throws all give valid defaults.
- [ ] **Step 2:** Write failing Playwright tests:
  - The on-screen result shows the words heard or missed, accuracy, odds and outcome as text for 3 s.
  - Retry messages say the cast cost nothing. The third in a row suggests drawing.
  - Practice ticks off each spell, can be skipped, and starts the fight.
  - Tab opens the spellbook with five spells, plus ten mixes that stay unnamed until found. Found mixes survive a reload.
  - Voice progress shows real megabytes. A failure shows the reason and a working retry button, while drawing still works.
  - Winning and losing show time, casts, average accuracy and mixes found. Try again starts in under 1 second without reloading.
  - Every setting takes effect and survives a reload. All menus work by keyboard, and nothing overlaps at 1024 × 600.
- [ ] **Step 3:** Run both (FAIL), implement the layout in the spec's sketch, and run again (PASS).
- [ ] **Step 4:** Look at screenshots at 1280 × 720 and 1024 × 600. Commit: `add interface, spellbook, results and settings`.

### Task 11: Spell visuals, sound and automatic quality

**Files:** Create `src/view/spell-view.ts`, `src/view/quality.ts`, `src/ui/sound.ts`, `CREDITS.md`; modify `src/view/scene.ts`, `src/main.ts`. Test: `tests/quality.test.ts`, `tests/e2e/spells.spec.ts`

**Interfaces (Produces):** `class QualityControl { constructor(start: 0 | 1 | 2 | 3); sample(frameMs: number): 0 | 1 | 2 | 3 }`; `function playSound(name: SpellKind | Outcome | 'retry' | 'warn' | 'hit' | 'win' | 'lose'): void`

- [ ] **Step 1:** Write failing quality tests: 3 s averaging under 50 fps lowers the level by one; one slow frame does not; it waits 5 s between changes, never goes below 0, and never rises by itself.
- [ ] **Step 2:** Implement `quality.ts` (PASS). Levels change resolution scale (0.6, 0.75, 1, then device pixels up to 1.5), particle count and shadows.
- [ ] **Step 3:** Build visuals for all fifteen spells, with shared particle buffers capped at 4,000. Make sounds with Web Audio in code, so there is nothing to download. `flashes: false` removes full-screen flashes, and `shake: 0` removes shake.
- [ ] **Step 4:** Write and run a Playwright test that releases each of the fifteen kinds and takes a screenshot. Look at all fifteen: each must be recognisable and not hide the golem's warning.
- [ ] **Step 5:** Fill in `CREDITS.md` with Three.js (MIT), vosk-browser (Apache 2.0) and the Vosk model (Apache 2.0), and link it from the menu. Commit: `add spell visuals, sound and automatic quality`.

### Task 12: Prove it and package it

**Files:** Create `tests/e2e/release.spec.ts`, `scripts/check-size.mjs`, `README.md`

**Interfaces:** Consumes everything above. Produces `dist/`, ready to upload.

- [ ] **Step 1:** Write `check-size.mjs`: fail if any file in `dist/` is over 25 MB, or if everything outside `dist/voice` and the vosk chunk is over 8 MB. Run `npm run build && node scripts/check-size.mjs`. Expected: both pass.
- [ ] **Step 2:** Write and run release tests against the built files: (made with `vite build --mode test`, so `window.__tiny` lets the script see warnings and dodge): win a fight in real time using only drawn runes, and another using only spoken fixtures. The drawn fight runs with voice requests blocked. The release build must not contain `__tiny`; check this in `check-size.mjs`. Then confirm a stalled download leaves the game playable.
- [ ] **Step 3:** Measure frame rate in a visible Chrome window at 1280 × 720 on the Iris Xe laptop: 60 s of fighting, then the heaviest spell. Expected: about 60 fps, and no 1-second stretch under 45. If it fails, fix it and measure again.
- [ ] **Step 4:** Run the smoke test in Edge and Firefox. Firefox needs `npx playwright install firefox`, so say so before downloading.
- [ ] **Step 5:** Write `README.md`: how to run, build and publish (https is required), plus a one-page script for testing with five people, covering what to ask and how to record misheard chants without recording audio.
- [ ] **Step 6:** Run `npm test && npm run e2e && npm run build`. Expected: all pass. Commit: `add release checks and readme`.

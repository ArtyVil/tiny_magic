import { expect, test, type Page } from '@playwright/test';
import { BOSS_LIST } from '../../src/game/elements';
import type { PlaceId } from '../../src/game/places';
import { PIECES } from '../../src/sound/pieces';
import { open, practise, world, type W } from './game';

interface Heard { lufs: number; peak: number; broken: boolean; balance: number; bands: number[] }
const PLACES = Object.keys(PIECES) as PlaceId[];
const studio = async (page: Page) => { await page.goto('/tests/e2e/sound.html'); await page.waitForFunction(() => (window as W).ready); };
const render = (page: Page, o: W) => page.evaluate(o => (window as W).render(o), o) as Promise<Heard>;

test('every instrument plays in tune, high and low', async ({ page }) => {
  await studio(page);
  const range: Record<string, number[]> = {
    harp: [48, 61, 74], oud: [52, 59, 66], zither: [62, 71, 83], bells: [69, 78, 88], chimes: [62, 71, 81], thumbs: [60, 73, 86], marimba: [48, 61, 75],
    flute: [64, 73, 83], reed: [62, 70, 79], horn: [50, 62, 77], strings: [55, 61, 68], bows: [40, 52, 66], choir: [55, 62, 72], bass: [33, 40, 47], squeeze: [55, 60, 66],
  };
  for (const [name, notes] of Object.entries(range)) for (const midi of notes) {
    const off = await page.evaluate(([name, midi]) => (window as W).outOfTune(name, midi), [name, midi] as const) as number;
    expect(Math.abs(off), `${name} plays ${midi} ${off.toFixed(1)} hundredths off`).toBeLessThan(12);
  }
});

for (const place of PLACES) test(`${place}: the music is as loud as everywhere else, fuller in danger, and over the surroundings`, async ({ page }) => {
  await studio(page);
  const calm = await render(page, { place, level: 0, around: 0, seconds: 14 }), fight = await render(page, { place, level: 1, around: 0, seconds: 14 }), danger = await render(page, { place, level: 2, around: 0, seconds: 14 });
  const around = await render(page, { place, music: 0, seconds: 14 });
  for (const h of [calm, fight, danger, around]) expect([h.broken, h.peak < 0.8, h.balance > 0.5 && h.balance < 2]).toEqual([false, true, true]);
  expect(calm.lufs).toBeGreaterThan(-28.5);
  expect(fight.lufs).toBeGreaterThan(-25);
  expect(danger.lufs).toBeLessThan(-19);
  expect(danger.lufs).toBeGreaterThan(calm.lufs + 1);
  expect(fight.bands[0], 'the bass leaves room for the tune').toBeLessThan(65);
  expect(around.lufs).toBeGreaterThan(-42);
  expect(around.lufs).toBeLessThan(fight.lufs - 5);
});

/** Listens to what reaches the speakers. */
const listen = (page: Page) => page.addInitScript(() => {
  const connect = AudioNode.prototype.connect as (...a: unknown[]) => unknown, w = window as W;
  AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
    if (a[0] === this.context.destination && !(this.context instanceof OfflineAudioContext)) {
      const ear = this.context.createAnalyser(), d = new Float32Array(ear.fftSize = 16384), f = new Float32Array(ear.frequencyBinCount), high = Math.round(2000 / this.context.sampleRate * ear.fftSize);
      ear.smoothingTimeConstant = 0;
      connect.call(this, ear);
      w.bright = () => { ear.getFloatFrequencyData(f); return 10 * Math.log10(f.subarray(high).reduce((s, v) => s + 10 ** (v / 10), 0) + 1e-12); };
      w.loud = () => { ear.getFloatTimeDomainData(d); return 10 * Math.log10(d.reduce((s, v) => s + v * v, 0) / d.length + 1e-12); };
    }
    return connect.apply(this, a);
  } as typeof AudioNode.prototype.connect;
});
/** How loud it is over about two seconds, or only what is above 2000 Hz. */
const loudness = (page: Page, what: 'loud' | 'bright' = 'loud') => page.evaluate(async what => { let sum = 0; for (let i = 0; i < 8; i++) { await new Promise(r => setTimeout(r, 260)); sum += 10 ** ((window as W)[what]() / 10); } return 10 * Math.log10(sum / 8); }, what) as Promise<number>;
const slide = (page: Page, label: string, to: number) => page.getByRole('dialog', { name: 'Settings' }).getByLabel(label, { exact: true }).fill(String(to));

test('music begins with the first click, steps back for a chant and a menu, and goes with the sliders', async ({ page }) => {
  await listen(page);
  const problems = await open(page);
  expect(await page.evaluate(() => 'loud' in window)).toBe(false); // browsers allow no sound before that
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(2500);
  const title = await loudness(page);
  expect(title).toBeGreaterThan(-60);
  await slide(page, 'Music', 0);
  const birds = await loudness(page);
  expect(birds).toBeLessThan(title - 2);
  expect(birds).toBeGreaterThan(-80);
  await slide(page, 'Background sounds', 0);
  await expect.poll(() => loudness(page)).toBeLessThan(-95);
  await slide(page, 'Music', 0.6);
  await expect.poll(() => loudness(page)).toBeGreaterThan(-60);
  expect(await page.evaluate(() => { const s = (window as W).__tiny.saved.settings; return [s.volume, s.music, s.around]; })).toEqual([0.6, 0.6, 0]);
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await expect.poll(async () => (await world(page)).phase).toBe('fight');
  await page.evaluate(() => { const g = (window as W).__tiny.world.golem; g.timer = 1e9; g.hp = g.maxHp / 2; });
  await page.waitForTimeout(3500);
  const fight = await loudness(page), bright = await loudness(page, 'bright');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await loudness(page, 'bright'), 'under a menu').toBeLessThan(bright - 10);
  expect(await loudness(page), 'under a menu').toBeGreaterThan(fight - 14);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => loudness(page, 'bright'), 'after the menu').toBeGreaterThan(bright - 8);
  await page.evaluate(() => { (window as W).__tiny.controls.read = (read => function (this: unknown) { return { ...read.call(this), chanting: true }; })((window as W).__tiny.controls.read); });
  await page.waitForTimeout(500);
  expect(await loudness(page), 'while chanting').toBeLessThan(fight - 18);
  expect(problems).toEqual([]);
});

test('the music follows you: practice, every boss, a duel, and back', async ({ page }) => {
  await listen(page);
  const problems = await open(page);
  await page.evaluate(async () => {
    const from = performance.getEntriesByType('resource').find(r => r.name.includes('/sound/score.ts'))!.name; // the very file the game loaded
    const { Score } = await import(from), step = Score.prototype.step;
    Score.prototype.step = function (scene: W) { (window as W).scene = { ...scene }; step.call(this, scene); };
  });
  const plays = (place: PlaceId, level: number) => expect.poll(() => page.evaluate(() => { const { place, level, muffled } = (window as W).scene ?? {}; return [place, level, muffled]; })).toEqual([place, level, false]);
  await practise(page);
  await plays('training', 0);
  for (const boss of BOSS_LIST) {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Choose a boss' }).click();
    await page.getByTestId(`boss-card-${boss}`).getByRole('button', { name: 'Fight' }).click();
    await plays(boss, 1);
    await page.evaluate(() => { const { golem } = (window as W).__tiny.world; golem.timer = 1e9; golem.hp = golem.maxHp / 2; });
    await plays(boss, 2);
    expect(await loudness(page), boss).toBeGreaterThan(-60);
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Duel a shadow' }).click();
  await page.getByRole('button', { name: 'Start the duel' }).click();
  await plays('duel', 1);
  expect(problems).toEqual([]);
});

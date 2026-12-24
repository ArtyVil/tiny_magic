import { expect, test, type Page } from '@playwright/test';
import type { Row } from '../../../scripts/bench/cases';
import { RUNE_SHAPES } from '../../../src/casting/rune';
import { castOf } from '../../../src/spells';
import { open, world, type W } from '../game';

// Measures how long casting takes in Chrome: npx playwright test casting --project=look
test.setTimeout(240_000);
const slowDown = async (page: Page, rate: number) => (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
const table = (title: string, rows: { name: string; middle: number; p95: number; most: number }[]) =>
  console.log([`\n${title}`, ...rows.map(r => `${r.name.padEnd(68)} middle ${r.middle.toFixed(2)}  95% ${r.p95.toFixed(2)}  slowest ${r.most.toFixed(2)}`)].join('\n'));

for (const rate of [1, 4]) test(`the rules alone, on ${rate === 1 ? 'this computer' : 'one four times slower'}`, async ({ page }) => {
  await page.goto('http://localhost:5199/tests/e2e/voice.html'); // any page from here will do
  await slowDown(page, rate);
  const path = '/scripts/bench/cases.ts', rows = await page.evaluate(async p => (await import(/* @vite-ignore */ p)).bench(0.12), path) as Row[];
  table(`The rules alone, processor ${rate}x slower, milliseconds`, rows);
  for (const r of rows.filter(q => q.name.startsWith('All of it'))) expect(r.p95, r.name).toBeLessThan(4 * rate);
});

for (const rate of [1, 4]) test(`a cast in the real game, on ${rate === 1 ? 'this computer' : 'one four times slower'}`, async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tiny-magic', JSON.stringify({ build: { character: 'wick', elements: ['storm', 'fire', 'stone'] }, settings: { quality: 0 } }));
    const w = window as W, next = window.requestAnimationFrame.bind(window);
    w.took = { hand: [], frame: [], usual: [] };
    let from = 0;
    window.addEventListener('mouseup', () => { from = performance.now(); }, true);
    window.addEventListener('mouseup', e => { if (e.button === 2) w.took.hand.push(performance.now() - from); });
    // Each frame, with and without the drawing. The rest is the rules, the sounds and the writing on the screen.
    window.requestAnimationFrame = fn => next(now => {
      const t = w.__tiny, had = t?.world.player.staff.length, start = performance.now();
      w.drawing = 0;
      fn(now);
      const all = performance.now() - start;
      if (t && !t.world.paused) w.took[t.world.player.staff.length > had ? 'frame' : 'usual'].push({ rest: all - w.drawing, all });
    });
  });
  await open(page, { characters: true, path: 'http://localhost:5198/' });
  await page.evaluate(() => {
    const { view } = (window as W).__tiny, draw = view.draw.bind(view);
    view.draw = (...a: unknown[]) => { const s = performance.now(); draw(...a); (window as W).drawing += performance.now() - s; };
  });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
  await slowDown(page, rate);
  const strokes = (['lantern', 'fire', 'mine', 'storm', 'flare', 'boulder', 'lighthouse', 'wisps'] as const).map(id => {
    const c = RUNE_SHAPES[castOf(id).rune], each = Math.ceil(60 / (c.length - 1));
    return c.slice(1).flatMap(([x, y], i) => Array.from({ length: each }, () => [(x - c[i][0]) * 100 / each, (y - c[i][1]) * 100 / each]));
  });
  await page.evaluate(async all => {
    const t = (window as W).__tiny, wait = (ms: number) => new Promise(done => setTimeout(done, ms));
    const mouse = (type: string, o: MouseEventInit) => t.view.canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, ...o }));
    t.random = () => 0;
    for (let i = 0; i < 96; i++) {
      Object.assign(t.world.player, { ready: {}, mana: 100, castPause: 0, staff: [] });
      mouse('mousedown', { button: 2 });
      for (const [movementX, movementY] of all[i % all.length]) mouse('mousemove', { movementX, movementY });
      await wait(50); // the stroke is on the screen
      mouse('mouseup', { button: 2 });
      await wait(100);
      mouse('mousedown', { button: 0 }); // let it go, so that spells are in the air for the next one
      mouse('mouseup', { button: 0 });
      await wait(50);
    }
  }, strokes);
  const { hand, frame, usual } = await page.evaluate(() => (window as W).took) as { hand: number[]; frame: { rest: number; all: number }[]; usual: { rest: number; all: number }[] };
  expect(frame.length).toBeGreaterThan(80);
  const row = (name: string, all: number[]) => { const s = [...all].sort((a, b) => a - b); return { name, middle: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)], most: s[s.length - 1] }; };
  table(`${frame.length} casts in the real game, processor ${rate}x slower, milliseconds`, [
    row('Letting go of the button: reading the rune and checking the cast', hand),
    row('The frame that casts it, without drawing', frame.map(f => f.rest)), row('The same for the other frames', usual.map(f => f.rest)),
    row('The frame that casts it, with drawing', frame.map(f => f.all)), row('The same for the other frames', usual.map(f => f.all)),
  ]);
});

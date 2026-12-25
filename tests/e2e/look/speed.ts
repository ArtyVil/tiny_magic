import { expect, test, type Page } from '@playwright/test';
import { startBot } from '../bot';
import { open, type W } from '../game';
import { BOSSES } from '../../../src/game/bosses';
import { CHARACTERS } from '../../../src/game/characters';
import { BOSS_LIST } from '../../../src/game/elements';
import { CHARACTER_IDS } from '../../../src/spells';

// Measures real speed in a visible window: npx playwright test speed --project=look
test.use({ headless: false, baseURL: 'http://localhost:5198', viewport: { width: 1280, height: 720 } });
test.setTimeout(180_000);
// About 15 seconds after it starts, Chrome does chores of its own that can stop the picture for half a second.
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.waitForTimeout(25_000);
  await page.close();
});

/** An empty page shows how many pictures a second this screen and browser can reach at all. */
const limit = (page: Page) => page.evaluate(async () => {
  const times: number[] = [];
  for (let last = await new Promise<number>(requestAnimationFrame); times.length < 150;) {
    const now = await new Promise<number>(requestAnimationFrame);
    times.push(now - last);
    last = now;
  }
  return 1000 / times.sort((a, b) => a - b)[75];
});

/** Plays for a while with a big spell every 4 seconds, or every 0.7 when `busy`. */
const measure = (page: Page, seconds: number, busy: boolean) => page.evaluate(async ([length, heavy]) => {
  const t = (window as W).__tiny, w = t.world, kinds = ['blizzard', 'steam', 'tornado', 'firewhirl', 'fire', 'sandstorm'], times: number[] = [];
  let last = await new Promise<number>(requestAnimationFrame), next = last;
  const end = last + Number(length) * 1000;
  while (last < end) {
    const now = await new Promise<number>(requestAnimationFrame);
    times.push(now - last);
    last = now;
    w.player.hp = w.player.maxHp;
    w.golem.hp = heavy ? w.golem.maxHp * 0.4 : w.golem.maxHp; // a busy fight is one with a furious boss
    if (now >= next && !w.staff.length) {
      w.staff = [{ kind: kinds[times.length % kinds.length], power: heavy ? 1.5 : 1, size: heavy ? 1.5 : 1, great: false, readyIn: 0, left: 9 }];
      next = now + (heavy ? 700 : 4000);
    }
  }
  // The slowest whole second, and the average.
  let worst = Infinity;
  for (let i = 0; i < times.length; i++) {
    let sum = 0, n = 0;
    while (sum < 1000 && i + n < times.length) sum += times[i + n++];
    if (sum >= 1000) worst = Math.min(worst, (n * 1000) / sum);
  }
  const total = times.reduce((a, b) => a + b, 0);
  return { average: Math.round((times.length * 1000) / total), worstSecond: Math.round(worst), longest: Math.round(Math.max(...times)), quality: t.view.renderer.getPixelRatio() };
}, [seconds, busy] as const);

const start = async (page: Page, id: keyof typeof CHARACTERS) => {
  const most = await limit(page);
  await page.addInitScript(d => localStorage.setItem('tiny-magic', d), JSON.stringify({ build: { character: id, elements: CHARACTERS[id].start } }));
  await open(page, { characters: true });
  return most;
};
const fight = async (page: Page, name: string, most: number, seconds: number) => {
  await startBot(page);
  await page.keyboard.down('KeyF'); // goes on attacking with the weapon
  const normal = await measure(page, seconds, false), heavy = await measure(page, seconds, true);
  console.log('SPEED', name, JSON.stringify({ most: Math.round(most), normal, heavy }));
  expect(normal.average).toBeGreaterThanOrEqual(Math.floor(most * 0.95));
  expect(Math.min(normal.worstSecond, heavy.worstSecond)).toBeGreaterThanOrEqual(45);
};

for (const id of CHARACTER_IDS) test(`frame rate on this computer, as ${CHARACTERS[id].name}`, async ({ page }) => {
  const most = await start(page, id);
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await fight(page, id, most, 12);
});

for (const boss of BOSS_LIST) test(`frame rate on this computer, against the ${BOSSES[boss].name}`, async ({ page }) => {
  const most = await start(page, 'arlo');
  await page.getByRole('button', { name: 'Choose a boss' }).click();
  await page.getByTestId(`boss-card-${boss}`).getByRole('button', { name: 'Fight' }).click();
  await fight(page, boss, most, 8);
});

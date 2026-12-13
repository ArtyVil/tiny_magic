import { expect, test } from '@playwright/test';
import { startBot } from '../bot';
import { open, type W } from '../game';

// Measures real speed in a visible window: npx playwright test speed --project=look
test.use({ headless: false, baseURL: 'http://localhost:5198', viewport: { width: 1280, height: 720 } });
test.setTimeout(180_000);

test('frame rate on this computer', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await startBot(page);
  const measure = (seconds: number, busy: boolean) => page.evaluate(async ([length, heavy]) => {
    const t = (window as W).__tiny, w = t.world, kinds = ['blizzard', 'steam', 'tornado', 'firewhirl', 'fire', 'sandstorm'], times: number[] = [];
    let last = await new Promise<number>(requestAnimationFrame), next = last;
    const end = last + Number(length) * 1000;
    while (last < end) {
      const now = await new Promise<number>(requestAnimationFrame);
      times.push(now - last);
      last = now;
      w.player.hp = 100;
      w.golem.hp = 300;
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
  const normal = await measure(60, false), heavy = await measure(20, true);
  console.log('SPEED', JSON.stringify({ normal, heavy }));
  expect(normal.average).toBeGreaterThanOrEqual(57);
  expect(Math.min(normal.worstSecond, heavy.worstSecond)).toBeGreaterThanOrEqual(45);
});

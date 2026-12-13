import { expect, test } from '@playwright/test';
import { allowMicrophone, drawRune, fakeMicrophone, open, practise, say, world, type W } from './game';

// A short check of the built game in the other browsers it should work in.
test.use({ baseURL: 'http://localhost:5198' });

test('draws, speaks and releases a spell', async ({ page, browserName }, info) => {
  await fakeMicrophone(page);
  const problems = await open(page, { voice: true });
  await practise(page);
  await drawRune(page, 'circle');
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('stone');
  await page.mouse.click(640, 360);
  await expect.poll(async () => (await world(page)).effects.map((e: W) => e.kind)).toContain('stone');

  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await allowMicrophone(page);
  await say(page, '0-fire');
  await expect.poll(async () => (await world(page)).staff[0]?.kind, { timeout: 15_000 }).toBe('fire');
  await page.screenshot({ path: `test-results/look/smoke-${info.project.name}.png` });
  console.log(`${info.project.name} (${browserName} ${page.context().browser()!.version()}) works`);
  expect(problems).toEqual([]);
});

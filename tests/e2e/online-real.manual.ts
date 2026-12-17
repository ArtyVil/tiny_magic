import { expect, test } from '@playwright/test';
import { open, world } from './game';

/**
 * Plays together through the real free connection service, from two separate browser profiles.
 * Needs the internet, so no script runs it: npx playwright test --project=online-real
 */
test('two browsers connect through the real service and see each other', async ({ browser }) => {
  test.setTimeout(90_000);
  const contexts = [await browser.newContext(), await browser.newContext()];
  const [host, guest] = await Promise.all(contexts.map(c => c.newPage()));
  for (const page of [host, guest]) await open(page);
  await host.getByRole('button', { name: 'Play together' }).click();
  await host.getByRole('button', { name: 'Host co-op' }).click();
  const code = (await host.getByTestId('code').textContent())!.trim();
  await guest.goto(`/?join=${code}`);
  await guest.getByRole('button', { name: 'Join', exact: true }).click();
  // The free relays can be slow or busy. Joining gives up after 20 seconds, as a player would see.
  for (const page of [host, guest]) await expect(page.getByRole('heading', { name: 'Connected to your friend' })).toBeVisible({ timeout: 25_000 });
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect.poll(async () => { const w = await world(guest); return [Math.round(w.other.x), Math.round(w.other.z)]; }, { timeout: 15_000 }).toEqual([-2, 7]);
  for (const c of contexts) await c.close();
});

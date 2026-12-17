import { expect, type Browser, type Page } from '@playwright/test';
import { open, world } from './game';

/**
 * Two tabs of one browser, playing together through a BroadcastChannel in place of the internet.
 * Messages arrive after `delay` milliseconds. Returns the host's tab, the guest's tab, and the errors each has logged.
 */
export async function openTwo(browser: Browser, mode: 'coop' | 'duel', delay = 0, o: { start?: boolean } = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5199' });
  const host = await context.newPage(), guest = await context.newPage();
  const path = `/?link=local&delay=${delay}`;
  const problems = { host: await open(host, { path }), guest: await open(guest, { path }) };
  await host.getByRole('button', { name: 'Play together' }).click();
  await host.getByRole('button', { name: mode === 'coop' ? 'Host co-op' : 'Host a duel' }).click();
  const code = (await host.getByTestId('code').textContent())!.trim();
  await guest.getByRole('button', { name: 'Play together' }).click();
  await guest.getByRole('button', { name: 'Join a friend' }).click();
  await guest.getByLabel('The code your friend sent').fill(code);
  await guest.getByRole('button', { name: 'Join', exact: true }).click();
  for (const page of [host, guest]) await expect(page.getByRole('heading', { name: 'Connected to your friend' })).toBeVisible();
  if (o.start !== false) await startBoth(host, guest);
  return { host, guest, problems, code, context };
}

export async function startBoth(host: Page, guest: Page) {
  for (const page of [host, guest]) await page.getByRole('button', { name: 'Start', exact: true }).click();
  for (const page of [host, guest]) await expect.poll(async () => (await world(page)).started).toBe(true);
}

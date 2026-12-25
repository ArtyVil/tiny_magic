import { test } from '@playwright/test';
import { open, type W } from '../game';
test('accounts', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-real-ip': `look${Math.random()}` });
  const name = `Look${Date.now().toString(36).slice(-6)}`, shot = (n: string) => page.screenshot({ path: `test-results/look/accounts-${n}.png` });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Sign in' }).click(); await shot('sign-in');
  await page.getByRole('button', { name: 'Make an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill(name); await page.getByLabel('Password').fill('moss and lanterns'); await shot('sign-up');
  await page.getByRole('button', { name: 'Make the account' }).click(); await page.getByTestId('recovery-code').waitFor(); await shot('code');
  await page.getByRole('button', { name: 'I’ve written it down' }).click();
  await page.request.get(`http://127.0.0.1:8789/test/super?name=${name}`);
  await page.evaluate(() => fetch('/api/admin/notice', { method: 'PUT', body: '{"text":"Two new bosses arrive on New Year’s Day. Thank you for playing!"}' }));
  await page.reload(); await page.waitForFunction(() => (window as W).__tiny.account.live); await page.getByTestId('notice').waitFor(); await shot('title');
  await page.getByRole('button', { name: `${name}’s account` }).click(); await shot('own');
  await page.getByRole('button', { name: 'Admin page' }).click(); await page.getByTestId('players').getByRole('listitem').first().waitFor(); await shot('players');
  for (const tab of ['Notice', 'Totals and log', 'Characters']) { await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(400); await shot(tab.toLowerCase().replaceAll(' ', '-')); }
  await page.getByRole('tab', { name: 'Terminal' }).click();
  for (const line of ['admins', 'rights', 'totals', 'deny Bob delete']) { await page.getByLabel('Command', { exact: true }).fill(line); await page.keyboard.press('Enter'); await page.waitForTimeout(500); }
  await shot('terminal'); await page.setViewportSize({ width: 390, height: 844 }); await shot('phone-terminal'); await page.getByRole('tab', { name: 'Characters' }).click(); await page.waitForTimeout(400);
  await shot('phone-characters');
  await page.getByRole('tab', { name: 'Players' }).click(); await page.waitForTimeout(400); await shot('phone-players');
  await page.reload(); await page.waitForFunction(() => (window as W).__tiny.account.live); await page.waitForTimeout(500); await shot('phone-title');
  await page.getByRole('button', { name: 'Settings' }).click(); await shot('phone-settings');
  await page.setViewportSize({ width: 1024, height: 600 }); await page.keyboard.press('Escape'); await page.waitForTimeout(300); await shot('short-title');
  await page.evaluate(() => fetch('/api/admin/notice', { method: 'PUT', body: '{"text":""}' }));
});

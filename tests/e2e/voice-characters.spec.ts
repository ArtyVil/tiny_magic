import { expect, test, type Page } from '@playwright/test';
import type { CastScore } from '../../src/casting/chant';
import { CHARACTER_IDS, signaturesOf } from '../../src/spells';

type Heard = { ms: number; text: string; score: CastScore };
type W = Record<string, any>;

let page: Page;
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  await page.goto('http://localhost:5199/tests/e2e/voice.html');
  await page.waitForFunction(() => 'loaded' in window);
  await page.evaluate(() => (window as W).loaded);
});
test.afterAll(() => page.close());
const hear = (file: string) => page.evaluate(f => (window as W).hear(f), file) as Promise<Heard>;

// Every element spell is listened for as well, which is harder than in the game, where a wizard has nine of them.
for (const character of CHARACTER_IDS) test(`${character}: every chant of their own is read correctly by both speakers, and in noise never as another spell`, async () => {
  await page.evaluate(c => (window as W).playAs(c), character);
  for (const [name, level] of [['quiet', 0], ['moderate noise', 0.05], ['loud noise', 0.2]] as const) {
    await page.evaluate(l => (window as W).setNoise(l), level);
    for (const voice of ['0', '1']) for (const { id } of signaturesOf(character)) {
      const { score, ms, text } = await hear(`${voice}-${id}`), about = `${name}, speaker ${voice}, ${id}: heard "${text}"`;
      if (level > 0.1 && score.kind === 'retry') continue; // a free retry is fine when it is this loud
      expect(score, about).toMatchObject({ kind: 'judged', spell: id });
      expect((score as { quality: number }).quality, about).toBeGreaterThanOrEqual(0.9);
      expect(ms, about).toBeLessThan(1000);
    }
  }
  await page.evaluate(() => (window as W).setNoise(0));
});

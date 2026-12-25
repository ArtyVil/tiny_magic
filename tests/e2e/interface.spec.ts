import { expect, test, type Page } from '@playwright/test';
import { drawRune, open, practise, world, type W } from './game';
import { MIX_NAMES, SPELLS, spellsOf, ELEMENTS } from '../../src/spells';

/** Replaces the microphone with words of our choosing. */
const fakeVoice = (page: Page) => page.evaluate(() => {
  const l = (window as W).__tiny.listener;
  l.state = 'ready';
  l.microphone = true;
  l.start = async () => {};
  l.stop = async () => ({ heard: (window as W).say.split(' ').filter(Boolean).map((word: string) => ({ word, conf: 1 })), clarity: (window as W).clarity ?? 9 });
});
async function chant(page: Page, words: string, clarity = 9) {
  await page.evaluate(([w, c]) => { (window as W).say = w; (window as W).clarity = c; }, [words, clarity] as const);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(60);
  await page.keyboard.up('KeyE');
}
const result = (page: Page) => page.getByTestId('cast');
/** Makes every roll of the dice come out the same. */
const fixLuck = (page: Page, value: number) => page.evaluate(v => { (window as W).__tiny.random = () => v; }, value);

test('a cast shows the words, accuracy, odds and outcome for three seconds', async ({ page }) => {
  const problems = await open(page);
  await practise(page);
  await fakeVoice(page);
  await fixLuck(page, 0.1);
  await chant(page, 'rise bright flame and');
  const box = result(page);
  await expect(box).toContainText('Fireball');
  await expect(box).toContainText('75%');
  await expect(box).toContainText('Missed “burn”');
  await expect(box).toContainText('Works 78%');
  await expect(box).toContainText('Weak 16%');
  await expect(box).toContainText('Fizzles 7%');
  await page.waitForTimeout(2300);
  await expect(box).toBeVisible();
  await expect(box).toBeHidden({ timeout: 2000 });
  expect(problems).toEqual([]);
});

test('every outcome is named in words', async ({ page }) => {
  await open(page);
  await practise(page);
  await fakeVoice(page);
  for (const [words, luck, text] of [
    ['rise bright flame and burn', 0.5, 'Fireball is ready'],
    ['great stand strong stone and guard', 0.5, 'Great Shield is ready'],
    ['rise bright flame and', 0.85, 'Weak Fireball is ready'],
    ['rise bright frost and burn', 0.1, 'changed into Steam cloud'],
    ['rise bright', 0.5, 'Misfire'],
    ['rise bright flame and', 0.99, 'Fizzled'],
  ] as const) {
    await fixLuck(page, luck);
    await chant(page, words);
    await expect(result(page)).toContainText(text);
    await page.waitForTimeout(1100); // a fizzle pauses casting
  }
  await fixLuck(page, 0.1);
  await drawRune(page, 'star');
  await expect(result(page)).toContainText('Frost is ready');
});

test('free retries say they cost nothing, and the third suggests drawing', async ({ page }) => {
  await open(page);
  await practise(page);
  await fakeVoice(page);
  await chant(page, '');
  await expect(result(page)).toContainText('no spell words');
  await expect(result(page)).toContainText('cost nothing');
  await chant(page, 'rise bright', 2);
  await expect(result(page)).toContainText('background noise');
  await expect(result(page)).not.toContainText('right mouse button');
  await chant(page, '[unk] [unk] rise');
  await expect(result(page)).toContainText('right mouse button');
});

test('practice ticks off each spell and leads to the fight', async ({ page }) => {
  await open(page);
  await practise(page);
  const steps = page.getByTestId('lesson');
  await expect(steps).toHaveCount(7);
  const list = page.locator('[data-hud=lessons]');
  for (const lesson of [0, 1, 2]) {
    await expect(list).toContainText(`Lesson ${lesson + 1} of 3`);
    for (const { id } of ELEMENTS) {
      const spell = spellsOf(id)[lesson];
      await drawRune(page, spell.rune);
      await expect.poll(async () => (await world(page)).staff.at(-1)?.kind).toBe(spell.id);
    }
  }
  await expect(list).toContainText('You know every spell');
  await page.keyboard.press('KeyQ'); // back to the first page
  await expect(steps.filter({ hasText: 'Fireball' })).toContainText('Learned');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await world(page)).phase).toBe('fight');
  await expect(page.getByTestId('golem-health')).toBeVisible();
});

test('practice can be skipped from the title', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await expect.poll(async () => (await world(page)).phase).toBe('fight');
});

test('the spellbook hides mixes until they are found, and remembers them', async ({ page }) => {
  await open(page);
  await practise(page);
  await fakeVoice(page);
  await page.keyboard.press('Tab');
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  for (const s of SPELLS) await expect(book).toContainText(s.chant.join(' '));
  await book.getByRole('tab', { name: 'Changed spells' }).click();
  await expect(book.getByText('Not found yet')).toHaveCount(21);
  for (const name of Object.values(MIX_NAMES)) await expect(book).not.toContainText(name);
  expect((await world(page)).paused).toBe(true);
  await expect(page.getByTestId('voice')).toBeHidden(); // it would cover the book
  await page.keyboard.press('Escape');
  await expect(book).toBeHidden();
  await expect(page.getByTestId('voice')).toBeVisible();
  await chant(page, 'rise bright flame and freeze');
  await expect(result(page)).toContainText(/Steam cloud|Fizzled/);
  if (!(await world(page)).stats.found.length) { await page.waitForTimeout(1200); await fixLuck(page, 0); await chant(page, 'rise bright flame and freeze'); }
  await expect.poll(async () => (await world(page)).stats.found).toEqual(['steam']);
  await page.reload();
  await page.waitForFunction(() => (window as W).__tiny);
  await page.getByRole('button', { name: 'Spellbook' }).click();
  await book.getByRole('tab', { name: 'Changed spells' }).click();
  await expect(book).toContainText('Steam cloud');
  await expect(book.getByText('Not found yet')).toHaveCount(20);
});

test('voice progress is shown in megabytes, a failure is explained, and retry works', async ({ page }) => {
  let broken = true, hold: (() => void) | null = null;
  await page.route(/:\d+\/voice\//, async r => {
    const url = r.request().url();
    if (url.includes('manifest')) return r.fulfill({ json: { version: 'x', size: 47e6, parts: [{ file: 'a.bin', size: 5e6 }, { file: 'b.bin', size: 42e6 }] } });
    if (url.includes('a.bin')) return r.fulfill({ body: Buffer.alloc(5e6) });
    await new Promise<void>(done => { hold = done; });
    return broken ? r.fulfill({ status: 503 }) : r.abort();
  });
  await open(page, { voice: true });
  const voice = page.getByTestId('voice');
  await expect(voice).toContainText('5 of 47 MB');
  await expect.poll(() => hold !== null).toBe(true);
  hold!();
  await expect(voice).toContainText('503');
  await expect(voice).toContainText(/draw/i);
  broken = false;
  hold = null;
  await voice.getByRole('button', { name: 'Try again' }).click();
  await expect(voice).toContainText('5 of 47 MB');
  await practise(page);
  await drawRune(page, 'zigzag');
  await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('storm');
});

test('the first chant explains the microphone before asking for it', async ({ page }) => {
  await open(page);
  await practise(page);
  await page.evaluate(() => {
    const l = (window as W).__tiny.listener;
    l.state = 'ready';
    l.prepare = async () => { l.microphone = true; return true; };
  });
  await page.keyboard.press('KeyE');
  const ask = page.getByRole('dialog', { name: 'Use your voice' });
  await expect(ask).toContainText(/never leaves|stays on this computer/);
  expect((await world(page)).paused).toBe(true);
  await ask.getByRole('button', { name: 'Allow microphone' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
});

for (const [how, change, title] of [
  ['won', (w: W) => { w.golem.hp = 1; }, 'The golem falls'],
  ['lost', (w: W) => { w.player.hp = 1; w.golem.state = 'warn'; w.golem.attack = 'throw'; w.golem.timer = 0.1; }, 'The golem wins'],
] as const)
  test(`a ${how} fight shows how it went, and restarts at once`, async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Skip to the fight' }).click();
    await page.mouse.move(640, 360);
    await fixLuck(page, 0);
    await page.evaluate(() => { const w = (window as W).__tiny.world; w.player.z = 0; });
    await drawRune(page, 'zigzag');
    await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe('storm');
    await page.evaluate(`(${change.toString()})(window.__tiny.world)`);
    if (how === 'won') await page.mouse.click(500, 360);
    const end = page.getByRole('dialog', { name: title });
    await expect(end).toBeVisible({ timeout: 8000 });
    await expect(end).toContainText('Casts');
    await expect(end).toContainText('Average accuracy');
    await expect(end).toContainText('Time');
    const again = end.getByRole('button', { name: 'Try again' });
    await again.click();
    await expect.poll(async () => { const w = await world(page); return [w.phase, w.paused, w.golem.hp, w.stats.casts]; }, { timeout: 1000 }).toEqual(['fight', false, 290, 0]);
  });

test('settings take effect and are remembered, using only the keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).focus();
  await page.keyboard.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Settings' });
  await expect(panel).toBeVisible();
  const before = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await panel.getByLabel('Mouse speed').focus();
  await page.keyboard.press('End');
  await panel.getByLabel('Larger text').focus();
  await page.keyboard.press('Space');
  await panel.getByLabel('Full-screen flashes').focus();
  await page.keyboard.press('Space');
  await panel.getByLabel('Graphics quality').selectOption('0');
  const now = () => page.evaluate(() => { const t = (window as W).__tiny; return { speed: t.controls.speed, size: getComputedStyle(document.documentElement).fontSize, ratio: t.view.renderer.getPixelRatio(), saved: t.saved.settings }; });
  const after = await now();
  expect(after.speed).toBe(3);
  expect(parseFloat(after.size)).toBeGreaterThan(parseFloat(before));
  expect(after.ratio).toBe(0.6);
  expect(after.saved).toMatchObject({ flashes: false, quality: 0, largeText: true });
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => (window as W).__tiny);
  expect(await now()).toEqual(after);
});

for (const large of [false, true])
  test(`every setting fits on a phone held upright${large ? ' with larger text' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(largeText => localStorage.setItem('tiny-magic', JSON.stringify({ settings: { largeText, touch: 'on' } })), large);
    await open(page);
    await page.getByRole('button', { name: 'Settings' }).click();
    const panel = page.getByRole('dialog', { name: 'Settings' });
    await expect(panel.locator('.setting')).toHaveCount(10);
    expect(await panel.evaluate(p => { const { right } = p.getBoundingClientRect(); return [...p.querySelectorAll('.setting > *')].filter(e => e.getBoundingClientRect().right > right - 20 || e.scrollWidth > e.clientWidth + 1 && e.tagName === 'LABEL').map(e => e.id || e.textContent); })).toEqual([]);
  });

test('keyboard focus stays inside an open menu', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]') || document.activeElement === document.body)).toBe(true);
  }
});

for (const large of [false, true])
  test(`nothing overlaps or is cut off on a small screen${large ? ' with larger text' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await open(page);
    if (large) await page.evaluate(() => { document.documentElement.classList.add('large'); });
    await practise(page);
    await fakeVoice(page);
    await chant(page, 'great rise bright frost and burn rise');
    await expect(result(page)).toBeVisible();
    const boxes = await page.locator('[data-hud]:visible').evaluateAll(all => all.map(e => {
      const r = e.getBoundingClientRect();
      return { name: (e as HTMLElement).dataset.hud!, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }));
    expect(boxes.length).toBeGreaterThanOrEqual(4);
    for (const a of boxes) {
      expect(a.left >= 0 && a.top >= 0 && a.right <= 1024 && a.bottom <= 600, `${a.name} is on screen ${JSON.stringify(a)}`).toBe(true);
      for (const b of boxes) if (a.name < b.name)
        expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${a.name} and ${b.name} overlap ${JSON.stringify([a, b])}`).toBe(true);
    }
    for (const key of ['Tab', 'Escape'] as const) {
      await page.keyboard.press(key);
      const d = page.getByRole('dialog').first();
      if (key === 'Tab') expect(await d.evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= 600; })).toBe(true);
    }
  });

const fireball = spellsOf('fire')[0];
test('casting changes no more of the page than it needs, so it stays quick', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tiny-magic', JSON.stringify({ settings: { quality: 1 } }))); // changing it on its own also asks for the size
  await open(page);
  await practise(page);
  await page.evaluate(() => { (window as W).__tiny.random = () => 0; });
  const again = () => page.evaluate(() => Object.assign((window as W).__tiny.world.player, { castPause: 0, staff: [] }));
  await drawRune(page, fireball.rune);
  await expect(page.locator('[data-spell=fire]')).toContainText('Learned');
  await again();
  await page.evaluate(() => {
    const w = window as W;
    w.changes = w.asked = 0;
    new MutationObserver(m => { w.changes += m.length; }).observe(document.querySelector('.hud-lessons ul')!, { childList: true });
    // Asking the page for a size makes the browser lay all of it out again, there and then.
    for (const name of ['clientWidth', 'clientHeight']) {
      const own = Object.getOwnPropertyDescriptor(Element.prototype, name)!;
      Object.defineProperty(Element.prototype, name, { configurable: true, get() { w.asked++; return own.get!.call(this); } });
    }
  });
  await drawRune(page, fireball.rune);
  await expect(page.getByTestId('slot').first()).toContainText(fireball.name);
  expect(await page.evaluate(() => [(window as W).changes, (window as W).asked])).toEqual([0, 0]);
});

test('a rune is drawn at the size of the window, also after that changes', async ({ page }) => {
  await open(page);
  await practise(page);
  const size = () => page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#stroke')!; return [c.width, c.height]; });
  await drawRune(page, fireball.rune, 100, { hold: true });
  await expect.poll(size).toEqual([1280, 720]);
  await page.mouse.up({ button: 'right' });
  await page.setViewportSize({ width: 1000, height: 600 });
  await drawRune(page, fireball.rune, 100, { hold: true });
  await expect.poll(size).toEqual([1000, 600]);
  await page.mouse.up({ button: 'right' });
});

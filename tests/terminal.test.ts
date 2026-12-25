import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { createApp } from '../accounts/app';
import { makeSuper, migrate, type Setup } from '../accounts/migrate';
import { SPECIAL } from '../src/game/specials';
import { Account } from '../src/online/account';
import { Terminal } from '../src/ui/terminal';

// What is typed goes through the game's own code to the real accounts server.
let pg: PGlite, db: Setup, app: (r: Request) => Promise<Response>;
beforeAll(async () => {
  pg = await PGlite.create();
  db = { run: text => pg.exec(text), ask: async (text, values) => (await pg.query<any>(text, values)).rows };
  await migrate(db);
  app = createApp({ query: db.ask, secret: 'a secret', cost: { N: 2 ** 10, r: 8, p: 1 } });
}, 60_000);
afterAll(() => pg.close());
afterEach(() => SPECIAL.clear());

let addresses = 0;
/** Someone at a terminal: what they type, and the lines they get back as one text. */
async function person(name: string, role?: 'admin' | 'super') {
  const map = new Map<string, string>(), address = `10.2.0.${++addresses}`;
  let cookie = '';
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) } as unknown as Storage;
  const account = new Account(storage, (async (path: string, init: RequestInit) => {
    const answer = await app(new Request(`https://game.example${path}`, { method: init.method, body: init.body, headers: { 'x-real-ip': address, ...(cookie && { cookie }) } })), set = answer.headers.get('set-cookie');
    if (set) cookie = set.includes('Max-Age=0') ? '' : set.split(';')[0];
    return answer;
  }) as typeof fetch);
  expect(await account.signUp(name, 'moss and lanterns')).toHaveProperty('code');
  if (role === 'super') { await db.ask(`update accounts set role = 'admin' where role = 'super'`); await makeSuper(db, name); }
  if (role === 'admin') await db.ask(`update accounts set role = 'admin' where name = $1`, [name]);
  await account.refresh();
  const terminal = new Terminal(account);
  return { account, type: async (line: string) => (await terminal.run(line)).join('\n') };
}
const row = async (name: string) => (await db.ask('select role, blocked, rights from accounts where name = $1', [name]))[0];

test('the super admin gives and takes rights by typing, and the admin’s own terminal follows', async () => {
  const boss = await person('Boss', 'super'), bob = await person('Bob', 'admin');
  await person('Bobby');
  expect(await boss.type('deny bob delete, log')).toBe('Bob may now: block, reset, appoint, notice.');
  expect(await boss.type('ALLOW Bob log')).toBe('Bob may now: block, reset, appoint, notice, log.');
  expect(await boss.type('rights Bob')).toBe('Bob may: block, reset, appoint, notice, log.');
  expect(await boss.type('admins')).toMatch(/Bob: admin, last on .*Rights: block, reset, appoint, notice, log\nBoss \(you\): admin/);
  expect(await bob.type('delete Bobby')).toContain('Bobby and everything'); // their page doesn't know yet, but the server does
  expect(await bob.type('Bobby')).toBe('Your admin rights don’t include that.');
  expect(await bob.type('rights')).toContain('no   delete: delete players');
  expect(await bob.type('delete Bobby')).toContain('don’t include that');
  expect(await bob.type('help')).not.toContain('delete <name>');
  expect(await row('Bobby')).toBeDefined();

  expect(await boss.type('deny Bob all')).toBe('Bob may now: none.');
  expect(await boss.type('deny Bob')).toContain('Say which right');
  expect(await boss.type('allow Bob flying')).toContain('There is no right called “flying”');
  expect(await boss.type('allow Bobby log')).toBe('Only admins have rights. Make them an admin first.');
  expect(await boss.type('allow Boss log')).toBe('You have every right already.');
  expect(await boss.type('log 3')).toMatch(/Boss changed what Bob may do \(deny block/);
});

test('an ordinary admin never hears of what only the super admin can type', async () => {
  const ann = await person('Ann', 'admin'), help = await ann.type('help');
  for (const word of ['allow', 'deny', 'dismiss', 'characters', 'give', 'take', 'tune']) {
    expect(await ann.type(`${word} Boss all`)).toBe(`There is no command “${word}”. Type help to see them all.`);
    expect(await ann.type(`help ${word}`)).toBe(`There is no command “${word}”.`);
    expect(help).not.toMatch(new RegExp(`^${word}`, 'm'));
  }
  expect([help, await ann.type('admins'), await ann.type('show Boss'), await ann.type('rights Boss'), await ann.type('log')].join()).not.toMatch(/super|Rights:|changed what/);
  for (const line of ['show Boss', 'block Boss', 'reset Boss', 'appoint Boss', 'delete Boss']) expect(await ann.type(line)).toMatch(/^Nobody is called Boss\./);
  expect([await ann.type('players'), await ann.type('admins'), await ann.type('log 100')].join()).not.toContain('Boss');
  await person('Amy', 'admin');
  expect(await ann.type('block Amy')).toBe('Admins can’t change other admins.');
  expect((await row('Boss')).role).toBe('super');
});

test('an admin looks after players and the notice, and deleting asks for the name first', async () => {
  const ann = await person('Anna', 'admin');
  await person('Tim');
  expect(await ann.type('block tim')).toBe('Tim is signed out and can’t sign in.');
  expect((await row('Tim')).blocked).toBe(true);
  expect(await ann.type('show TIM')).toContain('Tim: player, blocked');
  expect(await ann.type('unblock Tim')).toBe('Tim can sign in again.');
  expect(await ann.type('signout Tim')).toContain('on every device');
  expect(await ann.type('reset Tim')).toMatch(/([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  expect(await ann.type('post  Two <b>new</b>  bosses')).toBe('Posted: Two <b>new</b> bosses');
  expect(await ann.type('notice')).toBe('Two <b>new</b> bosses');
  expect(await ann.type('unpost')).toContain('gone');
  expect(await ann.type('notice')).toBe('There is no notice.');
  expect(await ann.type('totals')).toMatch(/^Accounts: \d+\. /);
  expect(await ann.type('log 1')).toMatch(/: Anna took down the notice\.$/);
  expect(await ann.type('players ti')).toMatch(/^Tim: player, last on/);

  for (const no of ['', 'yes', 'help']) { await ann.type('delete Tim'); expect(await ann.type(no)).toBe('Nothing was deleted.'); }
  expect(await row('Tim')).toBeDefined();
  await ann.type('delete Tim');
  expect(await ann.type('tim')).toBe('Tim was deleted.');
  expect(await row('Tim')).toBeUndefined();
});

test('what makes no sense is explained and changes nothing', async () => {
  const ann = await person('Annie', 'admin');
  expect(await ann.type('')).toBe('');
  expect(await ann.type('fly')).toBe('There is no command “fly”. Type help to see them all.');
  expect(await ann.type('constructor')).toContain('There is no command');
  expect(await ann.type('block')).toBe('Say whose name.');
  expect(await ann.type('block Nobody-Here')).toContain('Nobody is called Nobody-Here');
  expect(await ann.type('block Annie')).toContain('This is your own account');
  expect(await ann.type("block ' or true --")).toContain('Nobody is called');
  const tom = await person('Tom'); // a player who opens the page by a trick gets nowhere
  expect(await tom.type('players')).toBe('Only admins can do that.');
  expect(await tom.type('allow Tom all')).toContain('There is no command');
});

test('the super admin gives out and tunes special characters', async () => {
  const boss = await person('Chief', 'super');
  await person('Cleo', 'admin');
  expect(await boss.type('characters')).toBe('There are no special characters yet.');
  SPECIAL.add('wick');
  expect(await boss.type('give Wick cleo')).toBe('Wick belongs to Cleo now.');
  expect(await boss.type('tune wick health 1.5')).toContain('health ×1.5');
  expect(await boss.type('tune wick mana 0.8')).toContain('mana ×0.8');
  expect(await boss.type('characters')).toBe('wick: Cleo. health ×1.5, speed ×1, strength ×1, mana ×0.8, regen ×1');
  for (const bad of ['tune wick health 9', 'tune wick health', 'tune wick hat 1', 'tune wick health x']) expect(await boss.type(bad)).toContain('Use: tune');
  expect(await boss.type('give arlo Cleo')).toContain('There are: wick.');
  expect(await boss.type('take wick')).toBe('Wick belongs to nobody now.');
});

import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../accounts/app';
import { migrate, type Setup } from '../accounts/migrate';
import { loadout, kitOf, tune, type Build } from '../src/game/loadout';
import { SPECIAL, readTuning } from '../src/game/specials';
import { Account, join } from '../src/online/account';
import { DEFAULTS, loadStore, readSaved, saveStore, type Saved } from '../src/ui/store';

// The game's side of accounts, against the real server with a real database in memory.
let pg: PGlite, db: Setup, app: (r: Request) => Promise<Response>;
beforeAll(async () => {
  pg = await PGlite.create();
  db = { run: text => pg.exec(text), ask: async (text, values) => (await pg.query<any>(text, values)).rows };
  await migrate(db);
  app = createApp({ query: db.ask, secret: 'a secret', cost: { N: 2 ** 10, r: 8, p: 1 } });
}, 60_000);
afterAll(() => pg.close());
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => { vi.useRealTimers(); SPECIAL.clear(); tune('wick', readTuning(null)); });

const GOOD = 'moss and lanterns', SABLE: Build = { character: 'sable', elements: ['frost', 'water', 'stone'] }, ARLO: Build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] }, WICK: Build = { character: 'wick', elements: ['storm', 'fire', 'stone'] };
let devices = 0;
/** A browser with its own storage, cookies and connection. */
function device() {
  const map = new Map<string, string>(), sent: string[] = [], address = `10.1.0.${++devices}`;
  const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) } as unknown as Storage;
  const d = { storage, map, sent, online: true, cookie: '', open: () => new Account(storage, send) };
  const send = (async (path: string, init: RequestInit) => {
    if (!d.online) throw new TypeError('Failed to fetch');
    sent.push(`${init.method} ${path}`);
    const answer = await app(new Request(`https://game.example${path}`, { method: init.method, body: init.body, headers: { 'x-real-ip': address, ...(d.cookie && { cookie: d.cookie }) } })), set = answer.headers.get('set-cookie');
    if (set) d.cookie = set.includes('Max-Age=0') ? '' : set.split(';')[0];
    return answer;
  }) as typeof fetch;
  return d;
}
let players = 0;
const name = () => `Sync${++players}`;
const guest = (d: ReturnType<typeof device>, more: Partial<Saved>) => saveStore({ settings: { ...DEFAULTS }, found: [], build: null, run: null, casts: {}, ...more }, d.storage);
const savedFor = async (who: string) => (await db.ask('select s.* from saves s join accounts a on a.id = s.account where a.name = $1', [who]))[0];

test('a guest’s progress moves into a new account, and shows up on a second device', async () => {
  const phone = device(), who = name();
  guest(phone, { found: ['steam', 'hail'], build: SABLE, run: 21.5, settings: { ...DEFAULTS, volume: 0.2, quality: 1 } });
  const a = phone.open();
  await a.start();
  expect([a.on, a.kept, a.saved.found]).toEqual([true, null, ['steam', 'hail']]);
  expect(await a.signUp(who, GOOD)).toEqual({ code: expect.stringMatching(/^[A-Z2-9-]{19}$/) });
  expect(await a.flush()).toBe(true);
  expect(await savedFor(who)).toMatchObject({ found: ['steam', 'hail'], run: 21.5, build: SABLE, settings: { volume: 0.2 } });
  expect(await savedFor(who)).not.toHaveProperty('settings.quality');

  const laptop = device();
  guest(laptop, { found: ['geyser'], build: ARLO, run: 30, settings: { ...DEFAULTS, volume: 0.9, quality: 3 } });
  const b = laptop.open(), settings = b.saved.settings;
  expect(await b.signIn(who, GOOD)).toBeNull();
  expect(b.saved).toMatchObject({ run: 21.5, build: SABLE, settings: { volume: 0.2, quality: 3 } }); // the account's, except what belongs to the device
  expect(new Set(b.saved.found)).toEqual(new Set(['steam', 'hail', 'geyser']));
  expect(b.saved.settings).toBe(settings);
  await b.flush();
  expect((await savedFor(who)).found).toEqual(['geyser', 'hail', 'steam']);
  expect(loadStore(laptop.storage)).toMatchObject({ found: [], build: null, run: null }); // it has moved, not been copied
});

test('someone stays signed in, and a change goes to the account shortly after', async () => {
  const d = device(), who = name(), first = d.open();
  await first.signUp(who, GOOD);
  await first.flush();
  const a = d.open(); // the page was reloaded
  expect(a.kept?.name).toBe(who);
  await a.start();
  expect([a.live, a.kept!.unsent]).toEqual([true, false]);
  d.sent.length = 0;
  for (const found of ['steam', 'hail'] as const) { a.saved.found.push(found); a.save(); }
  expect(a.kept!.unsent).toBe(true);
  expect(d.sent).toEqual([]);
  await vi.advanceTimersByTimeAsync(1600);
  await a.flush();
  expect(d.sent).toEqual(['PUT /api/save']); // both at once
  expect([(await savedFor(who)).found, a.kept!.unsent]).toEqual([['hail', 'steam'], false]);
});

test('casts are counted here at once, and sent together after a while', async () => {
  const d = device(), who = name(), a = d.open();
  await a.signUp(who, GOOD);
  await a.flush();
  d.sent.length = 0;
  for (let i = 1; i <= 5; i++) { expect(a.count('fire')).toBe(i); await vi.advanceTimersByTimeAsync(3000); }
  expect(d.sent).toEqual([]);
  expect(loadStore(d.storage, a.kept!.id).casts).toEqual({ fire: 5 });
  await vi.advanceTimersByTimeAsync(6000);
  await a.flush();
  expect(d.sent).toEqual(['PUT /api/save']);
  expect((await savedFor(who)).casts).toEqual({ fire: 5 });
  a.count('wind');
  a.save(); // anything else goes at once, and takes the casts along
  await vi.advanceTimersByTimeAsync(1600);
  await a.flush();
  expect((await savedFor(who)).casts).toEqual({ fire: 5, wind: 1 });
});

test('what a guest cast is added to the account once, and the same account on two devices is not counted twice', async () => {
  const phone = device(), who = name();
  guest(phone, { casts: { fire: 60 } });
  const again = phone.open();
  await again.signUp(who, GOOD);
  await again.flush();
  expect((await savedFor(who)).casts).toEqual({ fire: 60 });
  expect(loadStore(phone.storage).casts).toEqual({});
  const laptop = device();
  guest(laptop, { casts: { fire: 45, frost: 2 } });
  const b = laptop.open();
  await b.signIn(who, GOOD);
  expect(b.saved.casts).toEqual({ fire: 105, frost: 2 });
  await b.flush();
  expect((await savedFor(who)).casts).toEqual({ fire: 105, frost: 2 });
  const back = phone.open();
  await back.start();
  await back.flush();
  expect(back.saved.casts).toEqual({ fire: 105, frost: 2 });
  await back.signOut();
  expect(back.saved.casts).toEqual({});
  await back.signIn(who, GOOD);
  expect(back.saved.casts).toEqual({ fire: 105, frost: 2 });
});

test('what is done without a connection is sent when it is back, and counts over the older choice', async () => {
  const d = device(), who = name(), a = d.open();
  Object.assign(a.saved, { build: SABLE });
  a.save();
  await a.signUp(who, GOOD);
  await a.flush();
  d.online = false;
  const b = d.open(); // started with no connection at all
  await b.start();
  expect([b.kept?.name, b.live, b.ended, b.saved.build]).toEqual([who, false, false, SABLE]);
  Object.assign(b.saved, { build: ARLO, found: ['steam'] });
  b.save();
  expect(await b.flush()).toBe(false);
  d.online = true;
  const c = d.open();
  await c.start();
  expect(c.saved).toMatchObject({ build: ARLO, found: ['steam'] });
  expect(await c.flush()).toBe(true);
  expect(await savedFor(who)).toMatchObject({ build: ARLO, found: ['steam'] });
});

test('a connection that comes back in the middle of a visit is found again', async () => {
  const d = device(), a = d.open();
  await a.signUp(name(), GOOD);
  await a.flush();
  d.online = false;
  a.saved.run = 12;
  a.save();
  expect(await a.flush()).toBe(false);
  expect(a.kept!.unsent).toBe(true);
  d.online = true;
  await vi.advanceTimersByTimeAsync(31_000);
  await a.flush();
  expect(a.kept!.unsent).toBe(false);
});

test('signing out leaves nothing of the player behind, and the next one starts with their own', async () => {
  const d = device(), a = d.open(), one = name(), two = name();
  await a.signUp(one, GOOD);
  Object.assign(a.saved, { found: ['steam'], build: SABLE });
  a.save();
  expect(await a.signOut()).toBeNull();
  expect([a.kept, a.saved.found, a.saved.build, d.cookie]).toEqual([null, [], null, '']);
  expect(JSON.stringify([...d.map])).not.toContain('steam');
  expect((await savedFor(one)).found).toEqual(['steam']); // it was sent first
  await a.signUp(two, GOOD);
  await a.flush();
  expect((await savedFor(two)).found).toEqual([]);
});

test('signing out without a connection says so and changes nothing', async () => {
  const d = device(), a = d.open();
  await a.signUp(name(), GOOD);
  d.online = false;
  expect(await a.signOut()).toContain('can’t be reached');
  expect(a.kept).not.toBeNull();
});

test('a session that ended keeps the progress here until the next sign-in', async () => {
  const d = device(), a = d.open(), who = name();
  await a.signUp(who, GOOD);
  await a.flush();
  await db.ask('delete from sessions');
  a.saved.found.push('steam');
  a.save();
  expect(await a.flush()).toBe(false);
  expect([a.live, a.ended, a.saved.found]).toEqual([false, true, ['steam']]);
  await vi.advanceTimersByTimeAsync(100_000);
  expect(await a.signIn(who, GOOD)).toBeNull();
  await a.flush();
  expect((await savedFor(who)).found).toEqual(['steam']);

  // Somebody else signs in here instead, and later the first one comes back.
  await db.ask('delete from sessions');
  a.saved.found.push('hail');
  a.save();
  await a.flush();
  await a.signUp(name(), GOOD);
  expect(a.saved.found).toEqual([]);
  await a.signOut();
  await a.signIn(who, GOOD);
  expect(new Set(a.saved.found)).toEqual(new Set(['steam', 'hail']));
});

test('a deleted account leaves the progress in the browser, for a guest', async () => {
  const d = device(), a = d.open(), who = name();
  await a.signUp(who, GOOD);
  Object.assign(a.saved, { found: ['steam'], run: 11 });
  a.save();
  expect(await a.leave('wrong')).toContain('isn’t your password');
  expect(await a.leave(GOOD)).toBeNull();
  expect([a.kept, a.saved.found, loadStore(d.storage).run]).toEqual([null, ['steam'], 11]);
  expect(await savedFor(who)).toBeUndefined();
});

test('a special character is only for the admin it belongs to, with their numbers, and goes when the rights do', async () => {
  SPECIAL.add('wick');
  const d = device(), a = d.open(), who = name(), normal = loadout(kitOf(WICK))!.maxHp;
  expect([a.owns('wick'), a.owns('arlo')]).toEqual([false, true]);
  await a.signUp(who, GOOD);
  await db.ask(`update accounts set role = 'admin' where name = $1`, [who]);
  await db.ask(`insert into specials select 'wick', id, '{"health":2}' from accounts where name = $1`, [who]);
  const b = d.open();
  await b.start();
  expect(b.owns('wick')).toBe(true);
  expect(loadout(kitOf(WICK))!.maxHp).toBe(normal * 2);
  expect(await b.pass('wick')).toMatch(/^[\w-]{43}$/);
  expect(await b.pass('arlo')).toBeUndefined();
  b.saved.build = WICK;
  b.save();
  await b.flush();
  await db.ask(`update accounts set role = 'player' where name = $1`, [who]);
  const c = d.open();
  await c.start();
  expect([c.owns('wick'), c.saved.build]).toEqual([false, null]);
  expect(await c.pass('wick')).toBeUndefined();
});

test('an edited browser doesn’t give a guest a special character', () => {
  SPECIAL.add('wick');
  const d = device();
  guest(d, { build: WICK });
  expect(d.open().saved.build).toBeNull();
  d.map.set('tiny-magic-account', '{"id":7}');
  expect(d.open().kept).toBeNull();
});

test.each([
  ['a page instead of an answer', async () => new Response('<!doctype html>', { status: 404 }), false],
  ['a server without accounts', async () => Response.json({ text: '' }, { status: 501 }), false],
  ['no answer', async () => { throw new TypeError('Failed to fetch'); }, false],
  ['a database that sleeps', async () => Response.json({ text: 'Not now.' }, { status: 503 }), true],
])('with %s the game goes on, and signing in is offered only where it makes sense', async (_, send, on) => {
  const a = new Account(device().storage, send as typeof fetch);
  await a.start();
  a.saved.run = 9;
  a.save();
  expect([a.on, a.kept, a.saved.run]).toEqual([on, null, 9]);
  expect(typeof await a.signIn('Ada', GOOD)).toBe('string');
});

test('putting progress together loses nothing', () => {
  const here = readSaved({ found: ['steam'], run: 9, build: ARLO, settings: { volume: 0.1 } }), there = { found: ['hail'], run: 12, build: SABLE, settings: { volume: 0.7 } };
  expect(join(there, here, false)).toMatchObject({ run: 9, build: SABLE, settings: { volume: 0.7 } });
  expect(join(there, here, true)).toMatchObject({ run: 9, build: ARLO, settings: { volume: 0.1 } });
  expect(new Set(join(there, here, true).found)).toEqual(new Set(['steam', 'hail']));
  expect(join(null, here, false)).toEqual(here);
});

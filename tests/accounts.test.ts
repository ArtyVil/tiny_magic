import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { createApp, noAccounts } from '../accounts/app';
import { makeSuper, migrate, type Setup } from '../accounts/migrate';
import { checkPassword, hashPassword, newCode, tidyCode } from '../accounts/secrets';
import { SPECIAL } from '../src/game/specials';
import { RIGHT_IDS } from '../src/online/rights';

let pg: PGlite, db: Setup, app: (r: Request) => Promise<Response>;
beforeAll(async () => {
  pg = await PGlite.create();
  db = { run: text => pg.exec(text), ask: async (text, values) => (await pg.query<any>(text, values)).rows };
  await migrate(db);
  app = createApp({ query: db.ask, secret: 'a secret', cost: { N: 2 ** 10, r: 8, p: 1 } });
}, 60_000);
afterAll(() => pg.close());
afterEach(() => { SPECIAL.clear(); vi.restoreAllMocks(); });

const HOST = 'https://game.example', GOOD = 'moss and lanterns';
let addresses = 0;
/** Someone's browser, with its own address and cookies. */
function browser(address = `10.0.0.${++addresses}`) {
  let cookie = '';
  const ask = async (method: string, path: string, body?: unknown, more: Record<string, string> = {}) => {
    const answer = await app(new Request(`${HOST}/api${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'x-real-ip': address, host: 'game.example', ...(method !== 'GET' && { origin: HOST }), ...(cookie && { cookie }), ...more } }));
    const set = answer.headers.get('set-cookie');
    if (set) cookie = set.includes('Max-Age=0') ? '' : set.split(';')[0];
    return { status: answer.status, set, headers: answer.headers, ...(await answer.json()) } as Record<string, any>;
  };
  return { ask, get cookie() { return cookie; }, set cookie(v) { cookie = v; } };
}
let players = 0;
async function player(name = `Player${++players}`) {
  const b = browser(), made = await b.ask('POST', '/join', { name, password: GOOD });
  expect(made.status, made.text).toBe(200);
  return Object.assign(b, { name, id: made.account.id as string, code: made.code as string });
}
async function admin(name?: string) {
  const p = await player(name);
  await db.ask(`update accounts set role = 'admin' where id = $1`, [p.id]);
  return p;
}
async function superAdmin() {
  const p = await player();
  await db.ask(`update accounts set role = 'admin' where role = 'super'`); // only the tests can do this
  expect(await makeSuper(db, p.name.toUpperCase())).toEqual({ name: p.name });
  return p;
}
const roleOf = async (id: string) => (await db.ask('select role from accounts where id = $1', [id]))[0]?.role;

test('migrations run once', async () => {
  expect(await migrate(db)).toEqual([]);
});

test('a player signs up, stays signed in, signs out and signs in again on another device', async () => {
  const p = await player('Ada');
  expect(p.code).toMatch(/^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/);
  expect((await p.ask('GET', '/me')).account).toMatchObject({ name: 'Ada', admin: false, can: [], specials: [], save: null });
  const other = browser(), signedIn = await other.ask('POST', '/in', { name: 'aDA', password: GOOD });
  expect(signedIn.account.name).toBe('Ada');
  const old = p.cookie;
  expect((await p.ask('POST', '/out', {})).status).toBe(200);
  p.cookie = old; // a copy of the cookie is worth nothing afterwards
  expect((await p.ask('GET', '/me')).account).toBeNull();
  expect((await other.ask('GET', '/me')).account.name).toBe('Ada');
});

test('the cookie can’t be read by scripts or sent by other sites', async () => {
  const b = browser(), { set } = await b.ask('POST', '/join', { name: 'Cookie', password: GOOD });
  expect(set).toMatch(/^__Host-tiny-magic=[\w-]{43}; Path=\/; Max-Age=7776000; HttpOnly; SameSite=Strict; Secure$/);
});

test('neither passwords, codes nor sessions can be read from the database', async () => {
  const p = await player();
  const all = JSON.stringify([await db.ask('select * from accounts'), await db.ask('select * from sessions'), await db.ask('select * from tries')]);
  for (const secret of [GOOD, p.code, p.cookie.split('=')[1], '10.0.0.']) expect(all).not.toContain(secret);
  expect((await db.ask('select password from accounts where id = $1', [p.id]))[0].password).toMatch(/^scrypt\$1024\$8\$1\$/);
});

test('hashes differ each time, and only the right password fits', async () => {
  const [a, b] = await Promise.all([hashPassword(GOOD), hashPassword(GOOD)]);
  expect(a).not.toBe(b);
  expect(a).toMatch(/^scrypt\$32768\$8\$3\$/); // what the real server uses
  expect(await Promise.all([checkPassword(GOOD, a), checkPassword(`${GOOD}!`, a), checkPassword(GOOD, undefined)])).toEqual([true, false, false]);
  const code = newCode();
  expect(tidyCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(code);
});

test.each([
  ['ab', GOOD], ['fifteen-letters', GOOD], ['a b c', GOOD], ['<b>hi</b>', GOOD], ['admin', GOOD], [7, GOOD], [undefined, GOOD],
  ['Newbie', 'short'], ['Newbie', 'password1'], ['Newbie', 'aaaaaaaaaa'], ['Newbie', 'newbie12345'], ['Newbie', 'x'.repeat(201)], ['Newbie', undefined],
])('the name %j with the password %j is refused', async (name, password) => {
  expect((await browser().ask('POST', '/join', { name, password })).status).toBe(400);
});

test('a name belongs to one player, whatever its capitals', async () => {
  await player('Grace');
  expect(await browser().ask('POST', '/join', { name: 'GRACE', password: GOOD })).toMatchObject({ status: 409, text: expect.stringContaining('already has that name') });
});

test('a wrong name and a wrong password get the same answer', async () => {
  const p = await player(), b = browser();
  const wrong = await b.ask('POST', '/in', { name: p.name, password: 'not this one' }), nobody = await b.ask('POST', '/in', { name: 'Nobody', password: 'not this one' });
  expect([wrong.status, nobody.status, wrong.text]).toEqual([401, 401, nobody.text]);
  expect(b.cookie).toBe('');
});

test('guessing stops after eight tries from one address, also with the right password, and others can still sign in', async () => {
  const p = await player(), b = browser();
  for (let i = 0; i < 8; i++) expect((await b.ask('POST', '/in', { name: p.name, password: `wrong guess ${i}` })).status).toBe(401);
  const stopped = await b.ask('POST', '/in', { name: p.name, password: GOOD });
  expect(stopped).toMatchObject({ status: 429, text: expect.stringMatching(/Wait 1[45] minutes/) });
  expect(Number(stopped.headers.get('retry-after'))).toBeGreaterThan(800);
  expect((await browser().ask('POST', '/in', { name: p.name, password: GOOD })).status).toBe(200);
  await db.ask(`update tries set until = now() - interval '1 second'`);
  expect((await b.ask('POST', '/in', { name: p.name, password: GOOD })).status).toBe(200);
});

test('many addresses together can’t go on guessing one name, nor one address many names', async () => {
  const p = await player();
  await db.ask(`insert into tries values ($1, 100, now() + interval '1 hour')`, [`in ${p.name.toLowerCase()}`]);
  expect((await browser().ask('POST', '/in', { name: p.name, password: 'wrong guess' })).status).toBe(429);
  await db.ask('delete from tries');
  const b = browser();
  await b.ask('POST', '/in', { name: 'Nobody', password: 'x' });
  await db.ask(`update tries set count = 40 where who not like '% % %' and who not like 'in nobody%'`);  expect((await b.ask('POST', '/in', { name: 'Someone', password: 'x' })).status).toBe(429);
  await db.ask('delete from tries');
});

test('one address can’t make endless accounts', async () => {
  const b = browser();
  await db.ask('delete from tries');
  await b.ask('POST', '/join', { name: 'First-one', password: GOOD });
  await db.ask('update tries set count = 10');
  expect((await b.ask('POST', '/join', { name: 'One-more', password: GOOD })).status).toBe(429);
  await db.ask('delete from tries');
});

test('the recovery code sets a new password once, and signs everyone else out', async () => {
  const p = await player(), b = browser(), next = 'a different phrase';
  expect((await b.ask('POST', '/recover', { name: p.name, code: 'AAAA-AAAA-AAAA-AAAA', password: next })).status).toBe(401);
  const done = await b.ask('POST', '/recover', { name: p.name, code: p.code.toLowerCase(), password: next });
  expect(done).toMatchObject({ status: 200, account: { name: p.name } });
  expect(done.code).not.toBe(p.code);
  expect((await p.ask('GET', '/me')).account).toBeNull();
  expect((await browser().ask('POST', '/recover', { name: p.name, code: p.code, password: GOOD })).status).toBe(401);
  expect((await browser().ask('POST', '/in', { name: p.name, password: GOOD })).status).toBe(401);
  expect((await browser().ask('POST', '/in', { name: p.name, password: next })).status).toBe(200);
});

test('changing the password, making a new code and deleting the account ask for the password', async () => {
  const p = await player(), other = browser();
  await other.ask('POST', '/in', { name: p.name, password: GOOD });
  for (const path of ['/password', '/code', '/leave']) expect((await p.ask('POST', path, { now: 'wrong', password: 'a different phrase' })).status, path).toBe(403);
  expect((await p.ask('POST', '/password', { now: GOOD, password: 'a different phrase' })).status).toBe(200);
  expect((await p.ask('GET', '/me')).account.name).toBe(p.name); // this device stays
  expect((await other.ask('GET', '/me')).account).toBeNull();
  const { code } = await p.ask('POST', '/code', { now: 'a different phrase' });
  expect((await browser().ask('POST', '/recover', { name: p.name, code: p.code, password: GOOD })).status).toBe(401);
  expect(code).toMatch(/^[A-Z2-9-]{19}$/);
  await p.ask('PUT', '/save', { found: ['steam'], run: 9 });
  expect((await p.ask('POST', '/leave', { now: 'a different phrase' })).status).toBe(200);
  for (const table of ['sessions', 'saves']) expect(await db.ask(`select * from ${table} where account = $1`, [p.id])).toEqual([]);
  expect((await p.ask('GET', '/me')).account).toBeNull();
});

test('a visit keeps someone signed in for another 90 days, and an old session ends', async () => {
  const p = await player();
  expect((await p.ask('GET', '/me')).set).toBeNull();
  await db.ask(`update sessions set until = now() + interval '30 days' where account = $1`, [p.id]);
  expect((await p.ask('GET', '/me')).set).toContain('Max-Age=7776000');
  expect((await db.ask(`select until > now() + interval '89 days' as long from sessions where account = $1`, [p.id]))[0].long).toBe(true);
  await db.ask(`update sessions set until = now() - interval '1 second' where account = $1`, [p.id]);
  expect((await p.ask('GET', '/me')).account).toBeNull();
});

test('progress from two devices is put together', async () => {
  const p = await player(), build = { character: 'arlo', elements: ['fire', 'wind', 'storm'] };
  await p.ask('PUT', '/save', { found: ['steam', 'hail'], run: 20.5, build, settings: { volume: 0.4 }, casts: { fire: 40, wind: 7 } });
  expect((await p.ask('PUT', '/save', { found: ['geyser'], run: 31, casts: { fire: 12, frost: 3, nonsense: 9, stone: -1 } })).save).toEqual({ found: ['geyser', 'hail', 'steam'], run: 20.5, casts: { fire: 40, wind: 7, frost: 3 }, build, settings: { volume: 0.4 } });
  await p.ask('PUT', '/save', { found: [], run: 14.2, settings: { volume: 1 } });
  expect((await p.ask('GET', '/me')).account.save).toEqual({ found: ['geyser', 'hail', 'steam'], run: 14.2, casts: { fire: 40, wind: 7, frost: 3 }, build, settings: { volume: 1 } });
  for (const bad of [{}, { found: 'steam' }, { found: ['<script>'] }, { found: [1] }, { found: Array(101).fill('a') }]) expect((await p.ask('PUT', '/save', bad)).status).toBe(400);
  expect((await p.ask('PUT', '/save', { found: ['x'.repeat(24)], more: 'y'.repeat(10_000) })).status).toBe(413);
});

test('someone who isn’t signed in, and an ordinary player, are refused everything admins do', async () => {
  const p = await player(), victim = await player(), guest = browser();
  const calls: [string, string, unknown?][] = [
    ['GET', '/admin/players'], ['GET', '/admin/about'], ['PUT', '/admin/notice', { text: 'hello' }], ['POST', '/pass', { character: 'wick' }],
    ...['block', 'unblock', 'sign out', 'reset code', 'delete', 'appoint', 'dismiss'].map(what => ['POST', '/admin/players', { id: victim.id, what }] as [string, string, unknown]),
    ['POST', '/admin/players', { id: p.id, what: 'appoint' }],
  ];
  for (const [method, path, body] of calls) {
    expect((await guest.ask(method, path, body)).status, path).toBe(401);
    expect((await p.ask(method, path, body)).status, path).toBe(403);
  }
  for (const method of ['GET', 'PUT']) expect((await p.ask(method, '/admin/characters', method === 'PUT' ? {} : undefined)).status).toBe(404);
  // Saying so in the request changes nothing either.
  await p.ask('PUT', '/save', { found: [], role: 'admin', admin: true, settings: { role: 'super' } });
  const sly = await browser().ask('POST', '/join', { name: 'Sly', password: GOOD, role: 'super', admin: true });
  expect(sly.account).toMatchObject({ admin: false, can: [] });
  expect(await roleOf(p.id)).toBe('player');
  expect((await victim.ask('GET', '/me')).account.name).toBe(victim.name);
});

test('an admin finds, blocks, signs out, resets, appoints and deletes players', async () => {
  const a = await admin(), p = await player('Marigold'), act = (what: string, id = p.id) => a.ask('POST', '/admin/players', { id, what });
  expect((await a.ask('GET', '/admin/players?find=ARIG')).players).toMatchObject([{ name: 'Marigold', admin: false, blocked: false, you: false }]);
  expect(Object.keys((await a.ask('GET', '/admin/players?find=marigold')).players[0]).sort()).toEqual(['admin', 'blocked', 'created', 'id', 'name', 'seen', 'you']);

  expect((await act('sign out')).name).toBe('Marigold');
  expect((await p.ask('GET', '/me')).account).toBeNull();
  await p.ask('POST', '/in', { name: p.name, password: GOOD });
  await act('block');
  expect((await p.ask('GET', '/me')).account).toBeNull();
  expect(await p.ask('POST', '/in', { name: p.name, password: GOOD })).toMatchObject({ status: 403, text: expect.stringContaining('blocked') });
  expect((await browser().ask('POST', '/recover', { name: p.name, code: p.code, password: GOOD })).status).toBe(401);
  expect((await act('appoint')).status).toBe(409);
  await act('unblock');

  const { code } = await act('reset code');
  expect((await browser().ask('POST', '/recover', { name: p.name, code, password: 'a different phrase' })).status).toBe(200);
  expect((await browser().ask('POST', '/recover', { name: p.name, code, password: GOOD })).status).toBe(401);
  const late = (await act('reset code')).code;
  await db.ask(`update accounts set reset_until = now() - interval '1 second' where id = $1`, [p.id]);
  expect((await browser().ask('POST', '/recover', { name: p.name, code: late, password: GOOD })).status).toBe(401);

  const q = await player();
  await act('appoint', q.id);
  expect((await q.ask('GET', '/admin/about')).status).toBe(200); // at once, without signing in again
  await act('delete');
  expect(await db.ask('select * from accounts where id = $1', [p.id])).toEqual([]);
  expect((await act('block')).status).toBe(404);
  expect((await a.ask('GET', '/admin/about')).log.slice(0, 2)).toMatchObject([{ admin: a.name, what: 'delete', whom: 'Marigold' }, { what: 'appoint', whom: q.name }]);
});

test('an admin can’t touch other admins, and finds no trace of the super admin', async () => {
  const a = await admin(), b = await admin(), s = await superAdmin(), gone = '00000000-0000-4000-8000-000000000000';
  for (const what of ['block', 'unblock', 'sign out', 'reset code', 'delete', 'appoint', 'dismiss']) {
    const act = (id: string) => a.ask('POST', '/admin/players', { id, what }), [other, hidden, nobody] = [await act(b.id), await act(s.id), await act(gone)];
    expect(other).toMatchObject({ status: 403, text: 'Admins can’t change other admins.' });
    expect([hidden.status, hidden.text]).toEqual([nobody.status, nobody.text]); // as if there were no such account
  }
  for (const by of [a, s]) for (const query of [`find=${s.name}`, `name=${s.name}`, `admins&find=${s.name}`]) expect((await by.ask('GET', `/admin/players?${query}`)).players).toEqual([]);
  expect((await a.ask('GET', `/admin/players?everyone&name=${s.name}`)).players).toEqual([]);
  expect((await s.ask('GET', `/admin/players?everyone&name=${s.name}`)).players).toMatchObject([{ name: s.name, you: true }]); // their own terminal
  const { players, admins } = (await a.ask('GET', '/admin/about')).totals, [real] = await db.ask(`select count(*)::int as players, count(*) filter (where role <> 'player')::int as admins from accounts`);
  expect([players, admins]).toEqual([real.players - 1, real.admins - 1]);
  expect((await a.ask('GET', '/admin/characters')).text).toBe((await a.ask('GET', '/admin/nothing')).text);
  expect((await a.ask('GET', '/me')).account.can).toEqual(RIGHT_IDS);

  await s.ask('POST', '/admin/players', { id: b.id, what: 'dismiss' });
  await s.ask('PUT', '/admin/notice', { text: 'Hello' });
  expect(await roleOf(b.id)).toBe('player');
  expect((await b.ask('GET', '/admin/about')).status).toBe(403);
  const theirs = await a.ask('GET', '/admin/about'), own = await s.ask('GET', '/admin/about');
  expect(JSON.stringify([theirs, await a.ask('GET', '/admin/players')])).not.toMatch(/super|dismiss/);
  expect(own.log.map((l: any) => l.what)).toContain('dismiss');
  await db.ask(`insert into log (admin, what, whom) values ($1, 'appoint', 'Someone')`, [s.name]); // written before such lines were hidden
  expect(JSON.stringify([theirs, await a.ask('GET', '/admin/about')])).not.toContain(s.name);
  expect(own.log[0]).toMatchObject({ admin: s.name, what: 'post notice' });
});

test('the super admin decides what each admin may do, and the server holds them to it at once', async () => {
  const s = await superAdmin(), a = await admin(), p = await player(), set = (body: unknown, by = s) => by.ask('PUT', '/admin/rights', body);
  const needs: [string, string, string, unknown?][] = [
    ...(['block', 'unblock', 'sign out'].map(what => ['block', 'POST', '/admin/players', { id: p.id, what }]) as [string, string, string, unknown][]),
    ['reset', 'POST', '/admin/players', { id: p.id, what: 'reset code' }], ['notice', 'PUT', '/admin/notice', { text: '' }], ['log', 'GET', '/admin/about'],
    ['appoint', 'POST', '/admin/players', { id: p.id, what: 'appoint' }], ['delete', 'POST', '/admin/players', { id: p.id, what: 'delete' }],
  ];
  expect((await set({ id: a.id, deny: RIGHT_IDS })).rights).toEqual([]);
  expect((await a.ask('GET', '/me')).account).toMatchObject({ admin: true, can: [] });
  for (const [, ...call] of needs) expect(await a.ask(...call), String(call)).toMatchObject({ status: 403, text: 'Your admin rights don’t include that.' });
  expect(await roleOf(p.id)).toBe('player');
  for (const [right, ...call] of needs) { // each right opens its own door, and only that one
    expect((await set({ id: a.id, allow: [right], deny: RIGHT_IDS.filter(r => r !== right) })).rights).toEqual([right]);
    if (call[2] && (call[2] as any).what === 'delete') await db.ask(`update accounts set role = 'player' where id = $1`, [p.id]);
    for (const [other, ...no] of needs) if (other !== right && !(right === 'notice' && other === 'log')) expect((await a.ask(...no)).status, `${right}: ${no}`).toBe(403);
    expect((await a.ask(...call)).status, String(call)).toBe(200);
  }
  await set({ id: a.id, allow: ['notice'], deny: ['log'] });
  expect(Object.keys(await a.ask('GET', '/admin/about')).sort()).toEqual(['headers', 'notice', 'set', 'status']); // no totals and no log with it
});

test('nobody but the super admin can change rights, and no admin can hand on more than they have', async () => {
  const s = await superAdmin(), a = await admin(), b = await admin(), p = await player(), nothing = await a.ask('PUT', '/admin/nothing', {});
  await s.ask('PUT', '/admin/rights', { id: a.id, deny: ['delete', 'log'] });
  for (const id of [a.id, b.id, p.id, s.id]) expect(await a.ask('PUT', '/admin/rights', { id, allow: ['delete'] })).toMatchObject({ status: 404, text: nothing.text });
  expect((await p.ask('PUT', '/admin/rights', { id: p.id, allow: ['delete'] })).status).toBe(404);
  expect((await browser().ask('PUT', '/admin/rights', { id: a.id, allow: ['delete'] })).status).toBe(401);
  await a.ask('POST', '/admin/players', { id: p.id, what: 'appoint' });
  expect((await p.ask('GET', '/me')).account.can).toEqual(['block', 'reset', 'appoint', 'notice']);
  await s.ask('POST', '/admin/players', { id: p.id, what: 'dismiss' });
  await s.ask('POST', '/admin/players', { id: p.id, what: 'appoint' });
  expect((await p.ask('GET', '/me')).account.can).toEqual(RIGHT_IDS);

  expect((await s.ask('PUT', '/admin/rights', { id: s.id, deny: ['log'] })).status).toBe(403);
  expect((await s.ask('PUT', '/admin/rights', { id: (await player()).id, allow: ['log'] })).status).toBe(409);
  for (const bad of [{ allow: ['super'] }, { allow: 'log' }, { allow: ['characters'] }, {}]) expect((await s.ask('PUT', '/admin/rights', { id: a.id, ...bad })).status, JSON.stringify(bad)).toBe(400);
  expect((await s.ask('GET', `/admin/players?name=${a.name}`)).players[0].rights).toEqual(['block', 'reset', 'appoint', 'notice']);
  expect(JSON.stringify([await b.ask('GET', '/admin/players?admins'), await b.ask('GET', '/admin/about')])).not.toMatch(/rights|allow|deny/); // other admins don't hear of it
  expect((await s.ask('GET', '/admin/about')).log.map((l: any) => l.what)).toContain('deny delete, log');
});

test('there is one super admin, who can’t be made or removed through the game, and nobody ever follows them', async () => {
  const first = await admin(), second = await superAdmin();
  await expect(makeSuper(db, first.name)).rejects.toThrow('nobody else can become one');
  expect([await roleOf(first.id), await roleOf(second.id)]).toEqual(['admin', 'super']);
  await expect(db.ask(`update accounts set role = 'super' where id = $1`, [first.id])).rejects.toThrow(/one_super/);
  for (const what of ['delete', 'dismiss', 'block']) expect((await second.ask('POST', '/admin/players', { id: second.id, what })).status).toBe(403);
  expect((await second.ask('POST', '/leave', { now: GOOD })).status).toBe(403);
  expect((await second.ask('POST', '/admin/players', { id: first.id, what: 'delete' })).status).toBe(200);
  expect(await makeSuper(db, 'nobody-here')).toBeNull();
  // Without the password and the recovery code, the command still lets the same account back in.
  const { code } = (await makeSuper(db, second.name))!, back = await browser().ask('POST', '/recover', { name: second.name, code, password: 'a new and better one' });
  expect(back.account.can).toContain('admins');
});

test('a notice is posted, shown to everyone and taken down', async () => {
  const a = await admin();
  expect((await a.ask('PUT', '/admin/notice', { text: '  A new\n boss  arrives <b>soon</b> ' })).text).toBe('A new boss arrives <b>soon</b>');
  const seen = await browser().ask('GET', '/notice');
  expect(seen.text).toBe('A new boss arrives <b>soon</b>'); // the game puts it in as text
  expect(seen.headers.get('cache-control')).toContain('s-maxage=60');
  expect((await a.ask('PUT', '/admin/notice', { text: 'x'.repeat(201) })).status).toBe(400);
  await a.ask('PUT', '/admin/notice', { text: ' ' });
  expect((await browser().ask('GET', '/notice')).text).toBe('');
});

test('the list of players comes in pages, and signs with a meaning in SQL are only letters', async () => {
  await db.ask(`insert into accounts (name, password, recovery) select 'Page-' || lpad(n::text, 3, '0'), '', '' from generate_series(1, 60) n`);
  const a = await admin(), first = await a.ask('GET', '/admin/players?find=page-'), next = await a.ask('GET', `/admin/players?find=page-&after=${first.players.at(-1).name}`);
  expect([first.players.length, first.more, next.players.length, next.more]).toEqual([50, true, 10, false]);
  for (const find of ['%', '_a', "' or 1=1 --"]) expect((await a.ask('GET', `/admin/players?find=${encodeURIComponent(find)}`)).players).toEqual([]);
  expect((await a.ask('POST', '/admin/players', { id: "' or true --", what: 'delete' })).status).toBe(404);
});

test('a special character goes to one admin, and only they get a pass, which works once', async () => {
  SPECIAL.add('wick');
  const s = await superAdmin(), a = await admin(), b = await admin(), p = await player();
  expect((await s.ask('GET', '/admin/characters')).characters).toEqual([{ character: 'wick', account: null, tuning: { health: 1, speed: 1, strength: 1, mana: 1, regen: 1 } }]);
  expect((await s.ask('PUT', '/admin/characters', { character: 'wick', account: p.id })).status).toBe(409);
  expect((await s.ask('PUT', '/admin/characters', { character: 'arlo', account: a.id })).status).toBe(404);
  expect((await a.ask('PUT', '/admin/characters', { character: 'wick', account: a.id })).status).toBe(404);
  await s.ask('PUT', '/admin/characters', { character: 'wick', account: a.id, tuning: { health: 1.5, speed: 99, strength: 'x' } });
  const tuning = { health: 1.5, speed: 2, strength: 1, mana: 1, regen: 1 };
  expect((await a.ask('GET', '/me')).account.specials).toEqual([{ character: 'wick', tuning }]);
  expect((await b.ask('GET', '/me')).account.specials).toEqual([]);
  expect((await b.ask('POST', '/pass', { character: 'wick' })).status).toBe(403);

  const use = (pass: string) => browser().ask('POST', '/pass/use', { pass }, { origin: HOST }), take = async () => (await a.ask('POST', '/pass', { character: 'wick' })).pass as string;
  const pass = await take();
  expect(await use(pass)).toMatchObject({ status: 200, character: 'wick', tuning });
  expect((await use(pass)).status).toBe(404);
  const late = await take();
  await db.ask(`update passes set until = now() - interval '1 second'`);
  expect((await use(late)).status).toBe(404);
  const before = await take();
  await s.ask('POST', '/admin/players', { id: a.id, what: 'dismiss' }); // no longer an admin, so no longer theirs
  expect((await use(before)).status).toBe(404);
  expect((await s.ask('GET', '/admin/characters')).characters[0].account).toBeNull();
  expect((await s.ask('GET', '/admin/characters')).characters[0].tuning).toEqual(tuning);
});

test('requests from other sites, and ones that make no sense, are refused', async () => {
  const p = await player();
  for (const origin of ['https://evil.example', 'null', 'https://game.example.evil.example']) expect((await p.ask('PUT', '/save', { found: [] }, { origin })).status).toBe(403);
  for (const [method, path] of [['GET', '/nothing'], ['GET', '/save'], ['DELETE', '/me'], ['GET', '/constructor'], ['POST', '/__proto__']]) expect((await p.ask(method, path)).status).toBe(404);
  const raw = await app(new Request(`${HOST}/api/in`, { method: 'POST', body: '{"name":' }));
  expect(raw.status).toBe(400);
  for (const body of [[], 7, null, {}, { name: {}, password: [] }]) expect((await browser().ask('POST', '/in', body)).status).toBe(400);
});

test('a database that can’t be reached gives a plain answer and no details', async () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => {});
  const broken = createApp({ query: async () => { throw new Error('connect to db.example failed'); }, secret: 'a secret' });
  const answer = await broken(new Request(`${HOST}/api/notice`));
  expect([answer.status, answer.headers.get('cache-control')]).toEqual([503, 'no-store']);
  expect(await answer.text()).not.toContain('db.example');
  expect(said).toHaveBeenCalledOnce();
  expect((await noAccounts()).status).toBe(501);
});

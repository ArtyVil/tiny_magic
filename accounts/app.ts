import { readCasts } from '../src/casting/rapid.js';
import { SPECIAL, readTuning } from '../src/game/specials.js';
import { RIGHT_IDS, type Right } from '../src/online/rights.js';
import type { Query, Row } from './db.js';
import { COST, checkPassword, hash, hashPassword, keyedHash, newCode, newToken, tidyCode } from './secrets.js';

const MINUTE = 60, HOUR = 3600, DAY = 86400;
const SESSION = 90 * DAY, RENEW = DAY, PASS = 2 * MINUTE, RESET = DAY;
const LONGEST_BODY = 10_000, LONGEST_NOTICE = 200, PAGE = 50, LOG_LINES = 100;
const NAME = /^[A-Za-z0-9_-]{3,14}$/, SHORTEST = 8, LONGEST = 200;
const RESERVED = /^(admin|administrator|moderator|mod|system|tiny-?_?magic)$/i;
const ADMINS_ONLY = 'Admins can’t change other admins.', NO_RIGHT = 'Your admin rights don’t include that.', WRONG = 'That name and password don’t belong together.', NOT_FOUND = 'There is nothing here.';

/** An answer other than yes. The text is shown to the player. */
class No extends Error { constructor(readonly status: number, text: string, readonly wait?: number) { super(text); } }

type Role = 'player' | 'admin' | 'super';
interface Me { id: string; name: string; role: Role; rights: Right[]; token: string; renewed: boolean }
interface Call { request: Request; url: URL; body: Row; me: Me; address: string; secure: boolean; headers: Headers }
type Route = [needs: 'nobody' | Role, run: (c: Call) => Promise<unknown>];

export interface Options {
  query: Query;
  /** Any secret of the server, to hash addresses with. */
  secret: string;
  /** How much work a password takes. Tests make it little. */
  cost?: typeof COST;
}

/** The accounts server: takes a request to /api/… and gives the answer. */
export function createApp({ query, secret, cost = COST }: Options): (request: Request) => Promise<Response> {
  const one = async (text: string, values?: unknown[]) => (await query(text, values))[0] as Row | undefined;

  // --- Reading what was sent ---

  const text = (v: unknown, what: string): string => { if (typeof v !== 'string') throw new No(400, `The ${what} is missing.`); return v; };
  const newName = (v: unknown) => {
    const name = text(v, 'name').trim();
    if (!NAME.test(name)) throw new No(400, 'A name has 3 to 14 letters, numbers, _ or -.');
    if (RESERVED.test(name)) throw new No(400, 'That name is reserved. Choose another.');
    return name;
  };
  const newPassword = (v: unknown, name: string) => {
    const password = text(v, 'password');
    if (password.length < SHORTEST) throw new No(400, `A password needs at least ${SHORTEST} characters.`);
    if (password.length > LONGEST) throw new No(400, `A password can have ${LONGEST} characters at most.`);
    if (password.toLowerCase().includes(name.toLowerCase()) || new Set(password.toLowerCase()).size < 4 || /^(password|12345678|qwerty|iloveyou|letmein)/i.test(password)) throw new No(400, 'That password is easy to guess. Choose another, without your name in it.');
    return password;
  };
  const id = (v: unknown) => { if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw new No(404, 'That player no longer exists.'); return v; };

  // --- Counting attempts ---

  /** Counts one more attempt, and refuses past the limit. */
  async function count(who: string, most: number, seconds: number) {
    const { count, left } = (await one(
      `insert into tries values ($1, 1, now() + make_interval(secs => $2))
       on conflict (who) do update set count = case when tries.until < now() then 1 else tries.count + 1 end, until = case when tries.until < now() then excluded.until else tries.until end
       returning count, ceil(extract(epoch from until - now()))::int as left`, [who, seconds]))!;
    if (count > most) throw new No(429, `Too many tries. Wait ${left > 90 ? `${Math.ceil(left / 60)} minutes` : 'a minute'} and try again.`, left);
  }
  /** Before anything that a password or a code could be guessed with. */
  async function countGuess(name: string, address: string) {
    const key = name.toLowerCase().slice(0, 40);
    await Promise.all([count(`in ${address}`, 40, 15 * MINUTE), count(`in ${key} ${address}`, 8, 15 * MINUTE), count(`in ${key}`, 100, HOUR)]);
  }
  const forgive = (name: string, address: string) => query('delete from tries where who = $1', [`in ${name.toLowerCase()} ${address}`]);

  // --- Sessions ---

  const cookieName = (secure: boolean) => (secure ? '__Host-tiny-magic' : 'tiny-magic');
  function setCookie(c: Pick<Call, 'secure' | 'headers'>, token: string, seconds: number) {
    c.headers.append('Set-Cookie', `${cookieName(c.secure)}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Strict${c.secure ? '; Secure' : ''}`);
  }
  async function begin(c: Call, account: string) {
    const token = newToken();
    await query('insert into sessions values ($1, $2, now() + make_interval(secs => $3))', [hash(token), account, SESSION]);
    await query(`with a as (delete from sessions where until < now()), b as (delete from passes where until < now()) delete from tries where until < now()`); // nothing else tidies up
    setCookie(c, token, SESSION);
  }
  async function whoIs(request: Request, secure: boolean): Promise<Me | null> {
    const cookies = (request.headers.get('cookie') ?? '').split(/;\s*/), start = `${cookieName(secure)}=`, token = cookies.find(k => k.startsWith(start))?.slice(start.length);
    if (!token) return null;
    const kept = hash(token), row = await one(
      `select a.id, a.name, a.role, a.rights, s.until < now() + make_interval(secs => $2) as old from sessions s join accounts a on a.id = s.account where s.token = $1 and s.until > now() and not a.blocked`, [kept, SESSION - RENEW]);
    if (!row) return null;
    if (row.old) await query(`with a as (update accounts set seen = now() where id = $3) update sessions set until = now() + make_interval(secs => $2) where token = $1`, [kept, SESSION, row.id]);
    return { id: row.id, name: row.name, role: row.role, rights: rightsOf(row as Me), token, renewed: row.old };
  }

  const rightsOf = ({ role, rights }: Pick<Me, 'role' | 'rights'>): Right[] => (role === 'super' ? RIGHT_IDS : role === 'admin' ? RIGHT_IDS.filter(r => rights.includes(r)) : []);
  const need = (c: Call, ...any: Right[]) => { if (!any.some(r => c.me.rights.includes(r))) throw new No(403, NO_RIGHT); };

  /** What a player gets to know about their own account. Nothing here says that there is more than one kind of admin. */
  async function about({ id, name, role, rights }: Pick<Me, 'id' | 'name' | 'role' | 'rights'>) {
    const [save, specials] = await Promise.all([
      one('select found, run, casts, build, settings from saves where account = $1', [id]),
      role === 'player' ? [] : query('select character, tuning from specials where account = $1', [id]),
    ]);
    return { id, name, admin: role !== 'player', can: [...rightsOf({ role, rights }), ...(role === 'super' ? ['admins', 'characters'] : [])], specials: specials.map(s => ({ character: s.character, tuning: readTuning(s.tuning) })), save: save ?? null };
  }

  // --- What admins do ---

  /** Who acts, and on whom they may. It is part of every statement below, so the rule and the change can't come apart. */
  const by = (right: Right) => `with me as (select id, name, role, rights from accounts where id = $2 and role <> 'player' and not blocked and (role = 'super' or '${right}' = any(rights)))`;
  const MAY = `a.id = $1 and a.id <> me.id and (a.role = 'player' or me.role = 'super')`;
  const ACTIONS: Record<string, { right: Right; sql: string; code?: boolean; hidden?: string }> = {
    block: { right: 'block', sql: `update accounts a set blocked = true from me where ${MAY} returning a.id, a.name, a.role` },
    unblock: { right: 'block', sql: `update accounts a set blocked = false from me where ${MAY} returning a.id, a.name, a.role` },
    'sign out': { right: 'block', sql: `update accounts a set seen = a.seen from me where ${MAY} returning a.id, a.name, a.role` },
    'reset code': { right: 'reset', sql: `update accounts a set reset = $4, reset_until = now() + make_interval(secs => ${RESET}) from me where ${MAY} returning a.id, a.name, a.role`, code: true },
    delete: { right: 'delete', sql: `delete from accounts a using me where ${MAY} returning a.id, a.name, a.role` },
    // Nobody can hand on more than they have, or an admin could get a right back through a second account.
    appoint: { right: 'appoint', sql: `update accounts a set role = 'admin', rights = case when me.role = 'super' then '{${RIGHT_IDS}}' else me.rights end from me where ${MAY} and a.role = 'player' and not a.blocked returning a.id, a.name, a.role`, hidden: 'false' },
    dismiss: { right: 'appoint', sql: `update accounts a set role = 'player' from me where ${MAY} and a.role = 'admin' and me.role = 'super' returning a.id, a.name, a.role`, hidden: 'true' },
  };
  async function change(me: Me, whom: string, what: string) {
    const action = Object.hasOwn(ACTIONS, what) ? ACTIONS[what] : null;
    if (!action) throw new No(400, 'Admins can’t do that.');
    if (whom === me.id) throw new No(403, 'This is your own account. Change it on your account page.');
    if (!me.rights.includes(action.right)) throw new No(403, NO_RIGHT);
    const code = action.code ? newCode() : null;
    const done = await one(
      `${by(action.right)}, done as (${action.sql}),
       gone as (delete from sessions where $3 in ('block', 'sign out') and account in (select id from done)),
       freed as (update specials set account = null where $3 = 'dismiss' and account in (select id from done)),
       noted as (insert into log (admin, what, whom, hidden) select me.name, $3, done.name, me.role = 'super' or ${action.hidden ?? `done.role <> 'player'`} from done, me)
       select name from done`, code ? [whom, me.id, what, hash(code)] : [whom, me.id, what]);
    if (done) return { name: done.name, code };
    const now = await one('select role, blocked from accounts where id = $1', [whom]);
    if (!now || now.role === 'super') throw new No(404, 'That player no longer exists.');
    if (now.role !== 'player' && me.role !== 'super') throw new No(403, ADMINS_ONLY);
    throw new No(409, now.blocked ? 'Unblock them first.' : 'That is how it is already.');
  }

  // --- Every address, and who may use it ---

  const routes: Record<string, Route> = {
    'GET /notice': ['nobody', async c => {
      c.headers.set('Cache-Control', 'public, max-age=60, s-maxage=60, stale-while-revalidate=600');
      return { text: (await one('select text from notice'))?.text ?? '' };
    }],
    'GET /me': ['nobody', async c => ({ account: c.me ? await about(c.me) : null })],

    'POST /join': ['nobody', async c => {
      const name = newName(c.body.name), password = newPassword(c.body.password, name), code = newCode();
      await count(`join ${c.address}`, 10, HOUR);
      const made = await one('insert into accounts (name, password, recovery) values ($1, $2, $3) on conflict do nothing returning id, name, role, rights', [name, await hashPassword(password, cost), hash(code)]);
      if (!made) throw new No(409, 'Someone already has that name. Choose another.');
      await begin(c, made.id);
      return { account: await about(made as Me), code };
    }],
    'POST /in': ['nobody', async c => {
      const name = text(c.body.name, 'name').trim(), password = text(c.body.password, 'password').slice(0, LONGEST);
      await countGuess(name, c.address);
      const found = await one('select id, name, role, rights, password, blocked from accounts where name_key = lower($1)', [name]);
      if (!await checkPassword(password, found?.password, cost)) throw new No(401, WRONG);
      if (found!.blocked) throw new No(403, 'An admin has blocked this account. You can still play without it.');
      await forgive(name, c.address);
      await query('update accounts set seen = now() where id = $1', [found!.id]);
      await begin(c, found!.id);
      return { account: await about(found as Me) };
    }],
    /** Sets a new password with the recovery code, or with one from an admin. Whoever was signed in no longer is. */
    'POST /recover': ['nobody', async c => {
      const name = text(c.body.name, 'name').trim(), given = hash(tidyCode(text(c.body.code, 'code').slice(0, 40))), password = newPassword(c.body.password, name || '\n'), code = newCode();
      await countGuess(name, c.address);
      const found = await one(
        `with done as (update accounts set password = $3, recovery = $4, reset = null, reset_until = null, seen = now()
           where name_key = lower($1) and not blocked and (recovery = $2 or (reset = $2 and reset_until > now())) returning id, name, role, rights),
         gone as (delete from sessions where account in (select id from done)) select * from done`, [name, given, await hashPassword(password, cost), hash(code)]);
      if (!found) throw new No(401, 'That name and code don’t belong together, or the code has been used.');
      await forgive(name, c.address);
      await begin(c, found.id);
      return { account: await about(found as Me), code };
    }],
    'POST /out': ['nobody', async c => {
      if (c.me) await query(c.body.everywhere === true ? 'delete from sessions where account = $1' : 'delete from sessions where token = $1', [c.body.everywhere === true ? c.me.id : hash(c.me.token)]);
      setCookie(c, '', 0);
      return {};
    }],

    'PUT /save': ['player', async c => {
      const { found, run, casts, build, settings } = c.body;
      if (!Array.isArray(found) || found.length > 100 || !found.every(f => typeof f === 'string' && /^[a-z-]{1,24}$/.test(f))) throw new No(400, 'That progress can’t be read.');
      const plain = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) && JSON.stringify(v).length < 2000 ? JSON.stringify(v) : null);
      return { save: await one(
        `insert into saves (account, found, run, build, settings, casts) values ($1, $2::text[], $3, $4::jsonb, $5::jsonb, $6::jsonb)
         on conflict (account) do update set found = array(select distinct unnest(saves.found || excluded.found) order by 1), run = least(saves.run, excluded.run),
           build = coalesce(excluded.build, saves.build), settings = coalesce(excluded.settings, saves.settings), saved = now(),
           casts = (select coalesce(jsonb_object_agg(k, greatest((saves.casts->>k)::int, (excluded.casts->>k)::int)), '{}') from jsonb_object_keys(saves.casts || excluded.casts) k)
         returning found, run, casts, build, settings`, [c.me.id, found, typeof run === 'number' && run > 0 && run < 600 ? run : null, plain(build), plain(settings), JSON.stringify(readCasts(casts))]) };
    }],
    'POST /password': ['player', async c => {
      const password = newPassword(c.body.password, c.me.name);
      await proveIt(c);
      await query('with a as (update accounts set password = $2 where id = $1) delete from sessions where account = $1 and token <> $3', [c.me.id, await hashPassword(password, cost), hash(c.me.token)]);
      return {};
    }],
    'POST /code': ['player', async c => {
      await proveIt(c);
      const code = newCode();
      await query('update accounts set recovery = $2 where id = $1', [c.me.id, hash(code)]);
      return { code };
    }],
    'POST /leave': ['player', async c => {
      if (c.me.role === 'super') throw new No(403, 'This account runs the game, so it can’t be deleted.');
      await proveIt(c);
      await query('delete from accounts where id = $1', [c.me.id]);
      setCookie(c, '', 0);
      return {};
    }],

    /** Lets a player show the match server that a special character is theirs. */
    'POST /pass': ['admin', async c => {
      const token = newToken(), character = text(c.body.character, 'character');
      const made = await one(`insert into passes select $1, account, character, now() + make_interval(secs => ${PASS}) from specials where character = $2 and account = $3 returning token`, [hash(token), character, c.me.id]);
      if (!made) throw new No(403, 'That character isn’t yours.');
      return { pass: token };
    }],
    /** For the match server. A pass works once. */
    'POST /pass/use': ['nobody', async c => {
      const used = await one(
        `with used as (delete from passes where token = $1 returning *) select s.character, s.tuning from used join specials s using (character, account) join accounts a on a.id = s.account
         where used.until > now() and a.role <> 'player' and not a.blocked`, [hash(text(c.body.pass, 'pass').slice(0, 100))]);
      if (!used) throw new No(404, 'That pass is no good.');
      return { character: used.character, tuning: readTuning(used.tuning) };
    }],

    'GET /admin/players': ['admin', async c => {
      const find = (c.url.searchParams.get('find') ?? '').toLowerCase().slice(0, 14).replace(/[\\%_]/g, '\\$&'), after = (c.url.searchParams.get('after') ?? '').toLowerCase().slice(0, 14);
      const name = c.url.searchParams.get('name')?.toLowerCase().slice(0, 14) ?? null, admins = c.url.searchParams.has('admins');
      // The super admin is in no list, except in their own terminal, which asks for everyone.
      const everyone = c.me.role === 'super' && c.url.searchParams.has('everyone');
      const rows = await query(`select id, name, role, rights, blocked, created, seen from accounts where name_key like $1 and name_key > $2 and ($3::text is null or name_key = $3) and (not $4 or role <> 'player') and ($5 or role <> 'super') order by name_key limit ${PAGE + 1}`, [`%${find}%`, after, name, admins, everyone]);
      return { players: rows.slice(0, PAGE).map(({ role, rights, ...p }) => ({ ...p, admin: role !== 'player', you: p.id === c.me.id, ...(c.me.role === 'super' && { rights: rightsOf({ role, rights }) }) })), more: rows.length > PAGE };
    }],
    'POST /admin/players': ['admin', async c => change(c.me, id(c.body.id), text(c.body.what, 'action'))],
    'PUT /admin/notice': ['admin', async c => {
      need(c, 'notice');
      const now = text(c.body.text, 'text').replace(/\s+/g, ' ').trim();
      if (now.length > LONGEST_NOTICE) throw new No(400, `A notice can have ${LONGEST_NOTICE} characters at most.`);
      await query(
        `with old as (delete from notice where $1 = ''), put as (insert into notice (text) select $1 where $1 <> '' on conflict (one) do update set text = excluded.text, changed = now())
         insert into log (admin, what, hidden) values ($2, $3, $4)`, [now, c.me.name, now ? 'post notice' : 'take down notice', c.me.role === 'super']);
      return { text: now };
    }],
    'GET /admin/about': ['admin', async c => {
      need(c, 'notice', 'log');
      const sees = c.me.rights.includes('log'), [totals, log, notice] = await Promise.all([
        sees && one(`select count(*)::int as players, count(*) filter (where seen > now() - interval '7 days')::int as week, count(*) filter (where created > now() - interval '7 days')::int as new, count(*) filter (where blocked)::int as blocked, count(*) filter (where role <> 'player')::int as admins from accounts where role <> 'super'`),
        sees && query(`select at, admin, what, whom from log where $1 or not hidden and not exists (select from accounts where role = 'super' and name_key in (lower(log.admin), lower(log.whom))) order by id desc limit ${LOG_LINES}`, [c.me.role === 'super']),
        one('select text from notice'),
      ]);
      return { ...(sees && { totals, log }), notice: notice?.text ?? '' };
    }],

    'PUT /admin/rights': ['super', async c => {
      const list = (v: unknown) => { if (!Array.isArray(v) || !v.every(r => RIGHT_IDS.includes(r))) throw new No(400, 'There is no such right.'); return RIGHT_IDS.filter(r => v.includes(r)); };
      const whom = id(c.body.id), allow = list(c.body.allow ?? []), deny = list(c.body.deny ?? []);
      if (whom === c.me.id) throw new No(403, 'You have every right already.');
      if (!allow.length && !deny.length) throw new No(400, 'Say which right.');
      const done = await one(
        `with me as (select name from accounts where id = $2 and role = 'super'),
         done as (update accounts a set rights = array(select r from unnest($3::text[]) r where (r = any(a.rights) or r = any($4::text[])) and r <> all($5::text[])) from me where a.id = $1 and a.role = 'admin' returning a.name, a.rights),
         noted as (insert into log (admin, what, whom, hidden) select me.name, $6, done.name, true from done, me)
         select name, rights from done`, [whom, c.me.id, RIGHT_IDS, allow, deny, [allow.length && `allow ${allow.join(', ')}`, deny.length && `deny ${deny.join(', ')}`].filter(Boolean).join('; ')]);
      if (!done) throw new No(409, 'Only admins have rights. Make them an admin first.');
      return done;
    }],
    'GET /admin/characters': ['super', async () => {
      const [kept, admins] = await Promise.all([query('select character, account, tuning from specials'), query(`select id, name from accounts where role <> 'player' order by name_key`)]);
      return { admins, characters: [...SPECIAL].map(character => { const row = kept.find(k => k.character === character); return { character, account: row?.account ?? null, tuning: readTuning(row?.tuning) }; }) };
    }],
    'PUT /admin/characters': ['super', async c => {
      const character = text(c.body.character, 'character'), account = c.body.account === null ? null : id(c.body.account), tuning = readTuning(c.body.tuning);
      if (!SPECIAL.has(character)) throw new No(404, 'There is no such character.');
      const put = await one(
        `with put as (insert into specials select $1, a.id, $3::jsonb from (select $2::uuid as id) w left join accounts a on a.id = w.id and a.role <> 'player' where w.id is null or a.id is not null
           on conflict (character) do update set account = excluded.account, tuning = excluded.tuning returning account),
         noted as (insert into log (admin, what, whom, hidden) select $4, 'character ' || $1, (select name from accounts where id = put.account), true from put) select * from put`, [character, account, JSON.stringify(tuning), c.me.name]);
      if (!put) throw new No(409, 'Only an admin can have a special character.');
      return { character, account, tuning };
    }],
  };

  /** Asks for the password again before something that can’t be undone. */
  async function proveIt(c: Call) {
    await countGuess(c.me.name, c.address);
    const kept = await one('select password from accounts where id = $1', [c.me.id]);
    if (!await checkPassword(text(c.body.now, 'password').slice(0, LONGEST), kept?.password, cost)) throw new No(403, 'That isn’t your password.');
    await forgive(c.me.name, c.address);
  }

  async function answer(request: Request, headers: Headers): Promise<unknown> {
    const url = new URL(request.url), { method } = request, path = url.pathname.replace(/^\/api(?=\/)/, '').replace(/\/$/, '');
    const key = `${method} ${path}`, route = Object.hasOwn(routes, key) ? routes[key] : null;
    if (!route) throw new No(404, NOT_FOUND);
    const secure = (request.headers.get('x-forwarded-proto') ?? url.protocol).startsWith('https');
    let body: Row = {};
    if (method !== 'GET') {
      // The cookie is never sent from another site, and this holds even in a browser that gets that wrong.
      const from = request.headers.get('origin'), host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host;
      if (from !== null && (!URL.canParse(from) || new URL(from).host !== host)) throw new No(403, 'This address is only for the game.');
      const sent = await request.text();
      if (sent.length > LONGEST_BODY) throw new No(413, 'That is too much at once.');
      try { body = JSON.parse(sent || '{}'); } catch { throw new No(400, 'That can’t be read.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new No(400, 'That can’t be read.');
    }
    const [needs, run] = route, me = path === '/notice' ? null : await whoIs(request, secure);
    if (needs !== 'nobody') {
      if (!me) throw new No(401, 'Sign in first.');
      if (needs === 'admin' && me.role === 'player') throw new No(403, 'Only admins can do that.');
      if (needs === 'super' && me.role !== 'super') throw new No(404, NOT_FOUND); // as if it weren't there
    }
    // Vercel writes this header itself. Of a long address, only the part that belongs to one connection counts.
    const ip = request.headers.get('x-real-ip') ?? '', address = keyedHash(ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip, secret);
    const call: Call = { request, url, body, me: me!, address, secure, headers };
    const result = await run(call);
    if (me?.renewed && !headers.has('Set-Cookie')) setCookie(call, me.token, SESSION);
    return result;
  }

  return async request => {
    const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    try {
      return Response.json(await answer(request, headers), { headers });
    } catch (e) {
      if (e instanceof No) {
        headers.set('Cache-Control', 'no-store');
        if (e.wait) headers.set('Retry-After', String(e.wait));
        return Response.json({ text: e.message }, { status: e.status, headers });
      }
      console.error('Accounts:', e instanceof Error ? `${e.name}: ${e.message}` : e);
      return Response.json({ text: 'Accounts can’t be reached right now. Try again in a moment.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
  };
}

/** Before a database has been set up. The game then leaves accounts out. */
export const noAccounts = async (): Promise<Response> => Response.json({ text: 'Accounts aren’t set up.' }, { status: 501, headers: { 'Cache-Control': 'no-store' } });

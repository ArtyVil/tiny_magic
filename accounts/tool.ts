// Sets up and runs accounts on this computer. See docs/accounts.md, and start it with `npm run accounts`.
import { createServer } from 'node:http';
import { Client } from '@neondatabase/serverless';
import { SPECIAL } from '../src/game/specials.js';
import { createApp } from './app.js';
import { connect, type Query } from './db.js';
import { makeSuper, migrate, type Setup } from './migrate.js';

const [what, name] = process.argv.slice(2), PORT = Number(process.env.ACCOUNTS_PORT ?? 8788);
const address = process.env.DATABASE_URL;
const WHERE = address ? `the database at ${URL.canParse(address) ? new URL(address).hostname : 'DATABASE_URL'}` : process.env.ACCOUNTS_FRESH ? 'memory' : 'the folder .accounts on this computer';

/** The database at DATABASE_URL, or else one of this computer’s own. */
async function open(): Promise<Setup & { close(): Promise<unknown> }> {
  if (address) {
    const client = new Client(address);
    await client.connect();
    return { run: text => client.query(text), ask: async (text, values) => (await client.query(text, values as any[])).rows, close: () => client.end() };
  }
  const { PGlite } = await import('@electric-sql/pglite'), db = await PGlite.create(process.env.ACCOUNTS_FRESH ? undefined : '.accounts');
  return { run: text => db.exec(text), ask: async (text, values) => (await db.query<any>(text, values)).rows, close: () => db.close() };
}

async function serve() {
  let query: Query;
  if (address) query = connect(address);
  else {
    const db = await open();
    await migrate(db);
    query = db.ask;
    // Tests treat one of the four characters as if it belonged to an admin, and need a super admin to begin with.
    if (process.env.ACCOUNTS_SPECIAL) SPECIAL.add(process.env.ACCOUNTS_SPECIAL);
    if (process.env.ACCOUNTS_FRESH) extra.set('/test/super', async who => { await db.ask(`update accounts set role = 'admin' where role = 'super'`); await makeSuper(db, who); });
  }
  const app = createApp({ query, secret: address ?? 'only on this computer' });
  createServer(async (q, a) => {
    const parts: Buffer[] = [];
    for await (const part of q) parts.push(part as Buffer);
    const url = new URL(q.url!, `http://${q.headers.host}`), special = extra.get(url.pathname);
    if (special) { await special(url.searchParams.get('name') ?? ''); a.end(); return; }
    const answer = await app(new Request(url, { method: q.method, headers: q.headers as Record<string, string>, body: parts.length ? Buffer.concat(parts) : undefined }));
    for (const [key, value] of answer.headers) if (key !== 'set-cookie') a.setHeader(key, value);
    a.setHeader('set-cookie', answer.headers.getSetCookie());
    a.writeHead(answer.status).end(await answer.text());
  }).listen(PORT, '127.0.0.1', () => console.log(`Accounts at http://127.0.0.1:${PORT}, in ${WHERE}.`));
}
const extra = new Map<string, (name: string) => Promise<void>>();

async function setUp() {
  const db = await open();
  try {
    if (what === 'migrate') { const ran = await migrate(db); console.log(ran.length ? `Done in ${WHERE}: ${ran.join(', ')}.` : `Up to date: ${WHERE}.`); }
    else if (what === 'super' && name) {
      const who = await makeSuper(db, name);
      console.log(who?.code ? `${who.name} is the super admin in ${WHERE} already. If you can’t sign in, choose “Forgot password” in the game and use this code, once, until this time tomorrow: ${who.code}` : who ? `${who.name} is now the super admin in ${WHERE}.` : `Nobody is called ${name} in ${WHERE}. Make the account in the game first.`);
      if (!who) process.exitCode = 1;
    } else { console.log('Use: npm run accounts, npm run accounts:migrate, or npm run accounts:super -- Name'); process.exitCode = 1; }
  } finally { await db.close(); }
}

try { await (what === 'serve' ? serve() : setUp()); }
catch (e) {
  // Only the message: the whole error can hold the address with its password.
  const why = String((e as { message?: string }).message || 'no connection');
  console.error(`That didn’t work in ${WHERE}: ${address ? why.replaceAll(address, '…') : why}`);
  if ((e as { code?: string }).code === '42P01') console.error('The tables aren’t there yet. Run npm run accounts:migrate first.');
  process.exit(1);
}

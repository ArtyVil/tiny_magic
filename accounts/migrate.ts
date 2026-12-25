import { readFileSync, readdirSync } from 'node:fs';
import type { Row } from './db.js';

/** A connection that can run several statements at once, for setting up. */
export interface Setup { run(text: string): Promise<unknown>; ask(text: string, values?: unknown[]): Promise<Row[]> }

const FOLDER = 'accounts/migrations';

/** Runs the migrations that this database hasn't had yet, each as a whole or not at all, and names them. */
export async function migrate(db: Setup): Promise<string[]> {
  await db.run('create table if not exists migrations (name text primary key, at timestamptz not null default now())');
  const had = new Set((await db.ask('select name from migrations')).map(r => r.name)), ran: string[] = [];
  for (const name of readdirSync(FOLDER).filter(f => f.endsWith('.sql')).sort()) {
    if (had.has(name)) continue;
    try {
      await db.run(`begin;\n${readFileSync(`${FOLDER}/${name}`, 'utf8')}\ninsert into migrations (name) values ('${name}');\ncommit;`);
    } catch (e) {
      await db.run('rollback');
      throw e;
    }
    ran.push(name);
  }
  return ran;
}

/** Makes this account the super admin, and whoever was it an ordinary admin. Gives the name back, or null if there is no such account. */
export async function makeSuper(db: Setup, name: string): Promise<string | null> {
  const [found] = await db.ask('select id, name from accounts where name_key = lower($1)', [name]);
  if (!found) return null;
  await db.run('begin');
  try {
    await db.ask(`update accounts set role = 'admin' where role = 'super' and id <> $1`, [found.id]);
    await db.ask(`update accounts set role = 'super', blocked = false where id = $1`, [found.id]);
    await db.run('commit');
  } catch (e) {
    await db.run('rollback');
    throw e;
  }
  return found.name;
}

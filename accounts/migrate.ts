import { readFileSync, readdirSync } from 'node:fs';
import type { Row } from './db.js';
import { hash, newCode } from './secrets.js';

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

/**
 * Makes this account the super admin, which can be done once: the role never goes to another account. For the super admin's own
 * account it makes a code instead, to get back in with when both the password and the recovery code are lost. Null if there is no such account.
 */
export async function makeSuper(db: Setup, name: string): Promise<{ name: string; code?: string } | null> {
  const [found] = await db.ask('select id, name, role from accounts where name_key = lower($1)', [name]);
  if (!found) return null;
  if (found.role === 'super') {
    const code = newCode();
    await db.ask(`update accounts set reset = $2, reset_until = now() + interval '1 day' where id = $1`, [found.id, hash(code)]);
    return { name: found.name, code };
  }
  const [made] = await db.ask(`update accounts set role = 'super', blocked = false where id = $1 and not exists (select from accounts where role = 'super') returning name`, [found.id]);
  if (!made) throw new Error('There is a super admin already, and nobody else can become one.');
  return { name: made.name };
}

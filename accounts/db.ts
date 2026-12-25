import { neon } from '@neondatabase/serverless';

export type Row = Record<string, any>;
/** Runs one statement. Values only ever travel apart from the text, as $1, $2 and so on. */
export type Query = (text: string, values?: unknown[]) => Promise<Row[]>;

/** The Neon database at this address. */
export function connect(address: string): Query {
  const sql = neon(address);
  return (text, values = []) => sql.query(text, values);
}

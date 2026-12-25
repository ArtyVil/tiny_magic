import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** What one hash takes: 32 MB, three times over. */
export const COST = { N: 2 ** 15, r: 8, p: 3 };
const LENGTH = 32;
const derive = (password: string, salt: Buffer, { N, r, p }: typeof COST) =>
  new Promise<Buffer>((done, fail) => scrypt(password.normalize('NFKC'), salt, LENGTH, { N, r, p, maxmem: 256 * N * r }, (e, key) => (e ? fail(e) : done(key))));

/** Hashes a password for keeping. The cost is written beside it, so it can be raised later. */
export async function hashPassword(password: string, cost = COST): Promise<string> {
  const salt = randomBytes(16);
  return ['scrypt', cost.N, cost.r, cost.p, salt.toString('base64'), (await derive(password, salt, cost)).toString('base64')].join('$');
}

/** Checked against when there is no such player, so that both answers take equally long. */
let nobody: Promise<string> | undefined;

export async function checkPassword(password: string, kept: string | undefined, cost = COST): Promise<boolean> {
  const [, N, r, p, salt, hash] = (kept ?? await (nobody ??= hashPassword(randomBytes(16).toString('hex'), cost))).split('$');
  const same = timingSafeEqual(await derive(password, Buffer.from(salt, 'base64'), { N: Number(N), r: Number(r), p: Number(p) }), Buffer.from(hash, 'base64'));
  return same && kept !== undefined;
}

export const newToken = () => randomBytes(32).toString('base64url');
/** For tokens and codes. They are long and random, so a quick hash is enough. */
export const hash = (secret: string) => createHash('sha256').update(secret).digest('base64url');
/** For addresses, which could be guessed one by one without the key. */
export const keyedHash = (text: string, key: string) => createHmac('sha256', key).update(text).digest('base64url');

/** No letters that look like others. There are 32, so every five bits are one. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** A code to write down: 80 random bits in four groups. */
export const newCode = () => [...randomBytes(16)].map((b, i) => (i && i % 4 === 0 ? '-' : '') + LETTERS[b & 31]).join('');
/** The code as it was made, however it was typed. */
export const tidyCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})(?=.)/g, '$1-');

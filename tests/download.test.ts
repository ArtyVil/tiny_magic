import { expect, test } from 'vitest';
import { DownloadError, downloadVoice, type VoiceManifest } from '../src/voice/download';

const MANIFEST: VoiceManifest = { version: 'v1', size: 10, parts: [{ file: 'a.bin', size: 6 }, { file: 'b.bin', size: 4 }] };
const BODIES: Record<string, string> = { 'a.bin': 'ABCDEF', 'b.bin': 'GHIJ' };

/** A server that sends each part in small pieces. `change` can replace any answer. */
function server(change: (file: string, init?: RequestInit) => Response | undefined = () => undefined) {
  const asked: string[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    const file = String(url).split('/').pop()!.split('?')[0];
    asked.push(file);
    const changed = change(file, init);
    if (changed) return changed;
    if (file === 'manifest.json') return Response.json(MANIFEST);
    const bytes = new TextEncoder().encode(BODIES[file]);
    return new Response(new ReadableStream({
      start(c) { for (let i = 0; i < bytes.length; i += 2) c.enqueue(bytes.slice(i, i + 2)); c.close(); },
    }));
  }) as typeof fetch;
  return { asked, fetchFn };
}
/** Stands in for the browser's Cache, keeping real responses in memory. */
function memoryCache(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  return {
    map,
    cache: {
      match: async (key: string) => (map.has(key) ? new Response(map.get(key)) : undefined),
      put: async (key: string, r: Response) => void map.set(key, await r.text()),
      delete: async (key: string) => map.delete(key),
      keys: async () => [...map.keys()].map(k => ({ url: k })),
    } as unknown as Cache,
  };
}
const get = (fetchFn: typeof fetch, cache: Cache | null = null, onProgress = (_a: number, _b: number) => {}, stallMs = 1000) =>
  downloadVoice({ base: 'http://host/voice/', fetchFn, cache, onProgress, stallMs });
const problem = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(DownloadError);
  return (e as DownloadError).problem;
};

const text = async (blobs: Blob[]) => (await Promise.all(blobs.map(b => b.text()))).join('|');

test('returns the parts in order and reports real progress', async () => {
  const seen: [number, number][] = [];
  const blobs = await get(server().fetchFn, null, (a, b) => seen.push([a, b]));
  expect(await text(blobs)).toBe('ABCDEF|GHIJ');
  expect(seen.at(-1)).toEqual([10, 10]);
  expect(seen.map(s => s[0])).toEqual(seen.map(s => s[0]).sort((a, b) => a - b));
  expect(seen.length).toBeGreaterThan(3);
});

test('a download that stops moving is ended and explained', async () => {
  let aborted = false;
  const { fetchFn } = server((file, init) => {
    if (file !== 'b.bin') return;
    init?.signal?.addEventListener('abort', () => { aborted = true; });
    return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(2)); } }));
  });
  expect(await problem(get(fetchFn, null, undefined, 60))).toBe('stalled');
  expect(aborted).toBe(true);
});

test('a server that never answers counts as stalled', async () => {
  const silent = (() => new Promise(() => {})) as unknown as typeof fetch;
  expect(await problem(get(silent, null, undefined, 60))).toBe('stalled');
});

test('a slow download that keeps moving is not stalled', async () => {
  const { fetchFn } = server(file => file !== 'a.bin' ? undefined : new Response(new ReadableStream({
    async start(c) { for (const ch of 'ABCDEF') { await new Promise(r => setTimeout(r, 40)); c.enqueue(new TextEncoder().encode(ch)); } c.close(); },
  })));
  expect(await text(await get(fetchFn, null, undefined, 150))).toBe('ABCDEF|GHIJ');
});

test('missing files, lost connections and web pages sent in their place all count as failed', async () => {
  expect(await problem(get(server(f => f === 'a.bin' ? new Response('', { status: 404 }) : undefined).fetchFn))).toBe('failed');
  expect(await problem(get(server(f => f === 'manifest.json' ? new Response('<html>') : undefined).fetchFn))).toBe('failed');
  expect(await problem(get((async () => { throw new TypeError('offline'); }) as unknown as typeof fetch))).toBe('failed');
});

test('a short part is reported as incomplete', async () => {
  expect(await problem(get(server(f => f === 'b.bin' ? new Response('GH') : undefined).fetchFn))).toBe('incomplete');
});

test('a second visit uses the kept files', async () => {
  const { cache } = memoryCache(), first = server(), second = server();
  await get(first.fetchFn, cache);
  expect(await text(await get(second.fetchFn, cache))).toBe('ABCDEF|GHIJ');
  expect(second.asked).toEqual(['manifest.json']);
});

test('finished parts are kept when a later part fails', async () => {
  const { cache } = memoryCache(), again = server();
  await problem(get(server(f => f === 'b.bin' ? new Response('', { status: 500 }) : undefined).fetchFn, cache));
  await get(again.fetchFn, cache);
  expect(again.asked).toEqual(['manifest.json', 'b.bin']);
});

test('a damaged kept file is fetched again, and old versions are removed', async () => {
  const { cache, map } = memoryCache({ 'http://host/voice/a.bin?v1': 'ABC', 'http://host/voice/a.bin?v0': 'OLD' });
  const s = server();
  expect(await text(await get(s.fetchFn, cache))).toBe('ABCDEF|GHIJ');
  expect(s.asked).toContain('a.bin');
  expect([...map.keys()].sort()).toEqual(['http://host/voice/a.bin?v1', 'http://host/voice/b.bin?v1']);
});

test('full or blocked storage does not stop the voice from loading', async () => {
  const broken = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('full'); }, delete: async () => false, keys: async () => [] };
  expect(await text(await get(server().fetchFn, broken as unknown as Cache))).toBe('ABCDEF|GHIJ');
});

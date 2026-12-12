export interface VoiceManifest { version: string; size: number; parts: { file: string; size: number }[] }
export type DownloadProblem = 'stalled' | 'failed' | 'incomplete';

export class DownloadError extends Error {
  constructor(readonly problem: DownloadProblem, detail: string) {
    super(detail);
    this.name = 'DownloadError';
  }
}

interface Options {
  /** Folder that holds manifest.json, ending in a slash. */
  base: string;
  onProgress(got: number, total: number): void;
  fetchFn?: typeof fetch;
  cache?: Cache | null;
  stallMs?: number;
}

/** Fetches the voice files, one blob per part, keeping finished parts so a retry or a later visit doesn't repeat them. */
export async function downloadVoice({ base, onProgress, fetchFn = fetch, cache = null, stallMs = 20_000 }: Options): Promise<Blob[]> {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stalled = (_: DownloadError) => {};
  const stall = new Promise<never>((_, reject) => { stalled = reject; });
  const moving = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled(new DownloadError('stalled', `No data arrived for ${Math.round(stallMs / 1000)} seconds.`));
      stop.abort();
    }, stallMs);
  };

  const ask = async (url: string) => {
    const answer = await fetchFn(url, { signal: stop.signal });
    if (!answer.ok) throw new DownloadError('failed', `The server answered with error ${answer.status}.`);
    moving();
    return answer;
  };

  const run = async () => {
    const manifest = await (await ask(`${base}manifest.json`)).json().catch(() => {
      throw new DownloadError('failed', 'The voice files are missing from this site.');
    }) as VoiceManifest;
    const blobs: Blob[] = [];
    let done = 0;
    onProgress(0, manifest.size);
    for (const part of manifest.parts) {
      const key = `${base}${part.file}?${manifest.version}`;
      let blob = await readKept(cache, key, part.size);
      if (!blob) {
        const reader = (await ask(key)).body!.getReader();
        const pieces: Uint8Array<ArrayBuffer>[] = [];
        let got = 0;
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          moving();
          pieces.push(value);
          got += value.length;
          onProgress(Math.min(done + got, manifest.size), manifest.size);
        }
        if (got !== part.size) throw new DownloadError('incomplete', `${part.file} arrived with ${got} of ${part.size} bytes.`);
        blob = new Blob(pieces);
        await cache?.put(key, new Response(blob)).catch(() => {}); // storage may be full or blocked
      }
      blobs.push(blob);
      done += part.size;
      moving();
      onProgress(done, manifest.size);
    }
    await removeOld(cache, manifest.version);
    return blobs;
  };

  moving();
  try {
    return await Promise.race([run(), stall]);
  } catch (e) { // fetch gives no useful reason when a connection drops
    if (e instanceof DownloadError) throw e;
    throw new DownloadError('failed', 'The connection was lost.');
  } finally {
    clearTimeout(timer);
  }
}

async function readKept(cache: Cache | null, key: string, size: number): Promise<Blob | null> {
  try {
    const blob = await (await cache?.match(key))?.blob();
    if (!blob) return null;
    if (blob.size === size) return blob;
    await cache!.delete(key);
  } catch { /* treat unreadable storage as empty */ }
  return null;
}

async function removeOld(cache: Cache | null, version: string) {
  try {
    for (const { url } of (await cache?.keys()) ?? []) if (!url.endsWith(`?${version}`)) await cache!.delete(url);
  } catch { /* leftovers only cost space */ }
}

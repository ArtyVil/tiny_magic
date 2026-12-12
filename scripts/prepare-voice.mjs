// Prepares the voice files: the speech engine, changed to keep nothing in browser storage, and the speech model, 
// repacked for vosk-browser and split into parts small enough for any host.
// Usage: node scripts/prepare-voice.mjs [path to an already downloaded zip]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const NAME = 'vosk-model-small-en-us-0.15';
const URL = `https://alphacephei.com/vosk/models/${NAME}.zip`;
const ZIP_SIZE = 41_205_931;
const PART = 20 * 1024 * 1024;
const OUT = 'public/voice';

/**
 * vosk-browser saves the unpacked model in IndexedDB under a name made from its address. The game loads the model from
 * memory, so that name changes on every visit and each visit would save another copy. This removes the saving.
 */
function engineWithoutStorage() {
  const file = readFileSync('node_modules/vosk-browser/dist/vosk.js', 'utf8');
  const packed = file.match(/createBase64WorkerFactory\('([A-Za-z0-9+/=]+)'/)[1];
  let worker = Buffer.from(packed, 'base64').toString('utf8');
  for (const [from, to] of [
    ['this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);', ''],
    ['this.Vosk.syncFilesystem(true)', 'Promise.resolve()'],
    ['this.Vosk.syncFilesystem(false)', 'Promise.resolve()'],
  ]) {
    if (worker.split(from).length !== 2) throw new Error(`vosk-browser has changed: "${from}" was not found once.`);
    worker = worker.replace(from, to);
  }
  const notice = '/* vosk-browser 0.0.8, Apache-2.0. Changed for Tiny Magic: the model is no longer saved in browser storage. */\n';
  return gzipSync(notice + file.replace(packed, () => Buffer.from(worker, 'utf8').toString('base64')), { level: 9 });
}

const work = mkdtempSync(join(tmpdir(), 'tiny-magic-voice-'));
try {
  let zip;
  if (process.argv[2]) zip = readFileSync(process.argv[2]);
  else {
    console.log(`Downloading ${URL}`);
    const answer = await fetch(URL);
    if (!answer.ok) throw new Error(`The download failed with status ${answer.status}.`);
    zip = Buffer.from(await answer.arrayBuffer());
  }
  if (zip.length !== ZIP_SIZE) throw new Error(`Expected ${ZIP_SIZE} bytes but got ${zip.length}.`);
  writeFileSync(join(work, 'model.zip'), zip);

  // Windows and macOS `tar` can read zip files; elsewhere `unzip` can.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  if (process.platform === 'linux') execFileSync('unzip', ['-q', 'model.zip'], { cwd: work });
  else execFileSync(tar, ['-xf', 'model.zip'], { cwd: work });
  renameSync(join(work, NAME), join(work, 'model'));
  execFileSync(tar, ['--format=ustar', '-cf', 'model.tar', 'model'], { cwd: work });
  const packed = gzipSync(readFileSync(join(work, 'model.tar')), { level: 9 });

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const parts = [];
  const add = (file, bytes) => {
    writeFileSync(join(OUT, file), bytes);
    parts.push({ file, size: bytes.length });
  };
  const engine = engineWithoutStorage();
  add('engine.bin', engine); // the game expects the engine first, then the model
  for (let at = 0; at < packed.length; at += PART) add(`model-${parts.length}.bin`, packed.subarray(at, at + PART));
  const size = parts.reduce((sum, p) => sum + p.size, 0);
  const version = createHash('sha256').update(engine).update(packed).digest('hex').slice(0, 12);
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ version, size, parts }, null, 2));
  console.log(`Wrote ${parts.length} parts, ${(size / 1e6).toFixed(1)} MB in total.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

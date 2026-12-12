// Downloads the speech model, repacks it for vosk-browser and splits it into parts small enough for any host.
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
  for (let at = 0; at < packed.length; at += PART) {
    const piece = packed.subarray(at, at + PART), file = `voice-${parts.length + 1}.bin`;
    writeFileSync(join(OUT, file), piece);
    parts.push({ file, size: piece.length });
  }
  const version = createHash('sha256').update(packed).digest('hex').slice(0, 12);
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ version, size: packed.length, parts }, null, 2));
  console.log(`Wrote ${parts.length} parts, ${(packed.length / 1e6).toFixed(1)} MB in total.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

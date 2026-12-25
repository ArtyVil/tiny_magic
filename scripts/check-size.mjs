// Checks a finished build: nothing too big for free hosts, a small first load, and no test hooks left in.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const MB = 1024 * 1024, OUT = 'dist';
const files = readdirSync(OUT, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
  .map(f => { const path = join(f.parentPath, f.name); return { name: relative(OUT, path).replaceAll('\\', '/'), path, size: statSync(path).size }; });
const problems = [];
const first = files.filter(f => !f.name.startsWith('voice/')).reduce((sum, f) => sum + f.size, 0);
if (first > 8 * MB) problems.push(`The first load is ${(first / MB).toFixed(1)} MB. The limit is 8 MB.`);
for (const f of files) if (f.size > 25 * MB) problems.push(`${f.name} is ${(f.size / MB).toFixed(1)} MB. The limit is 25 MB.`);
for (const f of files) if (f.name.endsWith('.js') && readFileSync(f.path, 'utf8').includes('__tiny')) problems.push(`${f.name} contains test hooks.`);
for (const f of files) if (/\.(js|html|css|json)$/.test(f.name) && /postgres(ql)?:\/\/|DATABASE_URL|scrypt/.test(readFileSync(f.path, 'utf8'))) problems.push(`${f.name} contains something of the accounts server.`);
if (!files.some(f => f.name === 'voice/manifest.json')) problems.push('The voice files are missing. Run: npm run voice');
for (const needed of ['index.html', 'credits.txt']) if (!files.some(f => f.name === needed)) problems.push(`${needed} is missing.`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`First load ${(first / MB).toFixed(2)} MB. Largest file ${(Math.max(...files.map(f => f.size)) / MB).toFixed(1)} MB. Everything ${(files.reduce((s, f) => s + f.size, 0) / MB).toFixed(1)} MB.`);

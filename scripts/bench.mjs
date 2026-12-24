// Measures how long the game's own thinking takes for a cast, without drawing, sound or the network: npm run bench
import { execFileSync } from 'node:child_process';
import { bundle } from './bundle.mjs';

const TARGET = 3;
const run = await bundle('scripts/bench/run.ts', 'bench');
const rows = JSON.parse(execFileSync(process.execPath, [run, process.argv[2] ?? '1'], { encoding: 'utf8', maxBuffer: 1e8 }));
const ms = v => v.toFixed(3).padStart(8);
console.log(`Milliseconds, in Node ${process.version}. The target is ${TARGET} to 4.\n`);
console.log(''.padEnd(68), ' average  middle     95%     99% slowest');
for (const r of rows) console.log(r.name.padEnd(68), ms(r.each), ms(r.middle), ms(r.p95), ms(r.p99), ms(r.most));

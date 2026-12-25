// Runs accounts/tool.ts: serve, migrate or super. The address of the live database comes from .env.local, which git ignores.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { bundle } from './bundle.mjs';

// Not to serve, so that trying things out on this computer never touches the players.
if (process.argv[2] !== 'serve' && existsSync('.env.local')) process.loadEnvFile('.env.local');
const run = await bundle('accounts/tool.ts', process.env.ACCOUNTS_FRESH ? 'accounts-test' : 'accounts');
const child = spawn(process.execPath, [run, ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 1));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));

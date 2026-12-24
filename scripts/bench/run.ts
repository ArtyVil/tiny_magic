import { bench } from './cases';

console.log(JSON.stringify(bench(Number(process.argv[2] ?? 1))));

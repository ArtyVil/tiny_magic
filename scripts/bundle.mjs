import { build } from 'vite';

/** Turns a TypeScript tool into something Node can run, and gives its path. */
export async function bundle(entry, name) {
  const dir = `node_modules/.cache/${name}`;
  await build({ configFile: false, logLevel: 'error', build: { ssr: entry, outDir: dir, emptyOutDir: true, copyPublicDir: false, minify: false, rollupOptions: { output: { entryFileNames: 'run.js' } } } });
  return `${dir}/run.js`;
}

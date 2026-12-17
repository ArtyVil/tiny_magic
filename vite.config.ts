import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: 'es2022', outDir: mode === 'test' ? 'dist-test' : 'dist', chunkSizeWarningLimit: 7000 },
  test: { include: ['tests/*.test.ts'] },
}));

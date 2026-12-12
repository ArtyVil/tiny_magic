import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'es2022', outDir: mode === 'test' ? 'dist-test' : 'dist', chunkSizeWarningLimit: 7000 },
  test: { include: ['tests/*.test.ts'] },
}));

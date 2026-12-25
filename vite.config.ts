import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // The accounts server on this computer: npm run accounts. The tests start one of their own. On Vercel it is part of the site.
  // It has to see the address the page came from, because it answers no other.
  const proxy = { '/api': { target: `http://127.0.0.1:${mode === 'test' ? 8789 : 8788}`, changeOrigin: false } };
  return {
    base: './', server: { proxy }, preview: { proxy },
    build: { target: 'es2022', outDir: mode === 'test' ? 'dist-test' : 'dist', chunkSizeWarningLimit: 7000 },
    test: { include: ['tests/*.test.ts'] },
  };
});

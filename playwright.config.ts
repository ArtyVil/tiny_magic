import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  reporter: 'line',
  use: { channel: 'chrome', viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5199' },
  projects: [
    // The voice tests run without clicks or key presses, so sound must be allowed to start by itself.
    { name: 'voice', testMatch: 'voice.spec.ts', use: { launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
    // Takes screenshots for a person to look at: npx playwright test --project=look
    { name: 'look', testMatch: 'look/*.ts' },
    { name: 'game', testMatch: ['play.spec.ts', 'interface.spec.ts', 'spells.spec.ts'] },
  ],
  webServer: { command: 'npx vite --port 5199 --strictPort --mode test', url: 'http://localhost:5199', reuseExistingServer: true },
});

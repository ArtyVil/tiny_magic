import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  workers: 1,
  reporter: 'line',
  use: { viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5199' },
  projects: [
    // The voice tests run without clicks or key presses, so sound must be allowed to start by itself.
    { name: 'voice', testMatch: ['voice.spec.ts', 'voice-characters.spec.ts'], use: { channel: 'chrome', launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } } },
    // Takes screenshots for a person to look at: npx playwright test --project=look
    { name: 'look', testMatch: 'look/{accounts,arena,casting,menus,speed,staff,team}.ts', use: { channel: 'chrome' } },
    { name: 'mouse', testMatch: 'look/mouse.ts' },
    { name: 'game', testMatch: ['play.spec.ts', 'interface.spec.ts', 'spells.spec.ts', 'team.spec.ts', 'bosses.spec.ts', 'characters.spec.ts', 'characters-team.spec.ts', 'weapons.spec.ts', 'duel.spec.ts', 'pvp.spec.ts', 'rapid.spec.ts', 'places.spec.ts', 'music.spec.ts', 'accounts.spec.ts', 'full-screen.spec.ts'], use: { channel: 'chrome' } },
    { name: 'release', testMatch: 'release.spec.ts', use: { channel: 'chrome' } },
    { name: 'edge', testMatch: 'smoke.spec.ts', use: { channel: 'msedge' } },
    // Firefox needs a test copy first: npx playwright install firefox
    { name: 'firefox', testMatch: 'smoke.spec.ts', use: { browserName: 'firefox', launchOptions: { firefoxUserPrefs: { 'media.autoplay.default': 0 } } } },
  ],
  webServer: [
    { command: 'npm run server', url: 'http://127.0.0.1:8787', reuseExistingServer: true, timeout: 60_000 },
    // Accounts in memory, empty at every start, where Wick stands in for a character that belongs to an admin.
    { command: 'node scripts/accounts.mjs serve', url: 'http://127.0.0.1:8789/api/notice', env: { ACCOUNTS_FRESH: '1', ACCOUNTS_PORT: '8789', ACCOUNTS_SPECIAL: 'wick' }, reuseExistingServer: true, timeout: 60_000 },
    { command: 'npx vite --port 5199 --strictPort --mode test', url: 'http://localhost:5199', reuseExistingServer: true },
    { command: 'npx vite build --mode test && npx vite preview --port 5198 --strictPort --outDir dist-test --mode test', url: 'http://localhost:5198', timeout: 120_000 },
  ],
});

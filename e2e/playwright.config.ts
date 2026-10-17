import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run a real browser against the real API and web app. global-setup.ts starts
 * an in-memory MongoDB replica set, fills it with four months of demo trading, and starts the API
 * and the Vite dev server on ports of their own, so a running development copy is not touched.
 */
export const WEB_URL = 'http://localhost:5199';

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // The tests share one shop, and some change its stock, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Use an already installed Chromium when told to (e.g. PW_CHROMIUM_PATH=/opt/pw-browsers/chromium).
    launchOptions: process.env.PW_CHROMIUM_PATH
      ? { executablePath: process.env.PW_CHROMIUM_PATH }
      : {},
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
  ],
});

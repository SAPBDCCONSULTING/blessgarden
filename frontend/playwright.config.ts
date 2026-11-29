import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright end-to-end tests (BRD section 19.2). By default they run against
 * the full Docker stack (docker compose up --build → http://localhost:8080).
 * PLAYWRIGHT_BASE_URL can point them at any running instance.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:8080',
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: process.env.PLAYWRIGHT_SKIP_SERVER
    ? undefined
    : {
        command: 'docker compose up --build -d',
        url: 'http://localhost:8080',
        reuseExistingServer: true,
        timeout: 600_000,
      },
});

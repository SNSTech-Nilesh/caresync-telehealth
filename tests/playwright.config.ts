import { defineConfig } from '@playwright/test';
import { BASE } from './setup/env.mjs';

export default defineConfig({
  testDir: '.',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 3 : 5,
  // A test that only passes on a second try is reported as a failure to look into, not hidden.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE,
    channel: 'chrome',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-IN',
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    actionTimeout: 10_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'api', testMatch: 'api/**/*.spec.ts' },
    { name: 'screens', testMatch: 'screens/**/*.spec.ts' },
    // These switch things that every other test relies on, so they run alone at the end.
    { name: 'clinic-wide', testMatch: 'clinic-wide/**/*.spec.ts', dependencies: ['api', 'screens'], workers: 1 },
  ],
  webServer: {
    command: 'node setup/stack.mjs',
    url: `${BASE}/api/doctor/profile`,
    timeout: 90_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
  },
});

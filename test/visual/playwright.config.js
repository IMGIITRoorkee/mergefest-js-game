import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  outputDir: 'results',
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  workers: 1,
  retries: 0,
  use: {
    colorScheme: 'dark',
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: {
          args: ['--disable-gpu', '--font-render-hinting=none', '--disable-lcd-text'],
        },
      },
    },
    {
      name: 'firefox',
      testIgnore: 'scenes.spec.js',
      use: {
        browserName: 'firefox',
      },
    },
    {
      name: 'webkit',
      testIgnore: 'scenes.spec.js',
      use: {
        browserName: 'webkit',
      },
    },
  ],
  expect: { toHaveScreenshot: { threshold: 0, maxDiffPixels: 0 } },
});

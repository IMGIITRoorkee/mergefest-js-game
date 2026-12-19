import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  outputDir: 'results',
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  workers: 1,
  retries: 0,
  use: {
    browserName: 'chromium',
    colorScheme: 'dark',
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    launchOptions: {
      args: ['--disable-gpu', '--font-render-hinting=none', '--disable-lcd-text'],
    },
  },
  expect: { toHaveScreenshot: { threshold: 0, maxDiffPixels: 0 } },
});

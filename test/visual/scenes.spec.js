import { expect, test } from '@playwright/test';
import { KINDS } from '../../src/game/kinds.js';
import { BHAWANS } from '../../src/data/bhawans.js';
import { routeFor } from '../../src/data/route.js';
import { startFixtureServer } from './serve.js';

const desktop = { width: 720, height: 432 };
const scenes = [
  { name: 'rajendra-hydrology', seed: 16, day: 1, row: 7, ticks: 12, landmarks: ['hydrology'] },
  { name: 'kasturba-sac', seed: 12, day: 1, row: 15, ticks: 12, landmarks: ['sac'] },
  { name: 'govind-tennis', seed: 2, day: 1, row: 15, ticks: 12, landmarks: ['tennis'] },
  { name: 'jawahar-earth', seed: 5, day: 1, row: 11, ticks: 12, landmarks: ['earth'] },
  { name: 'cricket-ball', seed: 4, day: 1, row: 13, ticks: 360, moment: 'cricket', kinds: ['ball'] },
  { name: 'cricket-warning', seed: 4, day: 1, row: 13, ticks: 270, moment: 'cricket', reduced: true, size: { width: 390, height: 680 } },
  { name: 'lecture-hall-blocks', seed: 3, day: 4, row: 24, ticks: 12, landmarks: ['apj', 'gargi', 'mgcl'] },
  { name: 'main-building', seed: 14, day: 2, row: 16, ticks: 6, landmarks: ['thomason'], kinds: ['jogger', 'cycle', 'dog', 'scooter'] },
  { name: 'field-and-footpath', seed: 3, day: 4, row: 10, ticks: 11, kinds: ['dog', 'studyGroup', 'cycle', 'jogger'] },
  { name: 'thomso-crowd', seed: 6, day: 3, row: 13, ticks: 15, kinds: ['crowd'] },
  { name: 'fog-night', seed: 35982, day: 6, row: 20, ticks: 15, kinds: ['rickshaw', 'delivery'], night: 'fog' },
  { name: 'calendar-diwali', seed: 42, date: '2026-11-08', day: 1, row: 3, ticks: 15, night: 'diwali' },
  { name: 'calendar-endsem', seed: 42, date: '2026-11-13', day: 1, row: 21, ticks: 15, night: 'endsem', kinds: ['crowd'] },
  { name: 'calendar-winter', seed: 42, date: '2026-12-05', day: 1, row: 12, ticks: 15, night: 'winter' },
  { name: 'storm-dark', seed: 12, day: 4, row: 20, ticks: 30, kinds: ['scooter'], night: 'storm' },
  { name: 'storm-flash', seed: 12, day: 4, row: 20, ticks: 66, kinds: ['scooter'], night: 'storm' },
  { name: 'rain-puddles', seed: 4, day: 2, row: 20, ticks: 15, night: 'rain', puddles: true },
  { name: 'power-cut', seed: 3, day: 2, row: 20, ticks: 15, night: 'powercut', lamps: true },
  { name: 'mixed-rickshaw-lane', seed: 6, day: 1, row: 18, ticks: 16, kinds: ['rickshaw', 'buggy'], bothDirections: true },
  { name: 'delivery-rider', seed: 1, day: 3, row: 15, ticks: 12, kinds: ['delivery'] },
  { name: 'monkey-lane', seed: 1, day: 1, row: 7, ticks: 14, kinds: ['monkey'] },
  { name: 'stolen-id-card', seed: 1, day: 1, row: 22, col: 8, ticks: 30, moment: 'card', card: true, knocked: true, size: { width: 390, height: 680 } },
  { name: 'mess-open', seed: 3, day: 4, row: 1, ticks: 14, kinds: ['dog'], closed: false },
  { name: 'mess-closed', seed: 3, day: 4, row: 1, ticks: 10, moment: 'closed', closed: true },
  { name: 'mess-dinner', seed: 3, day: 4, row: 1, ticks: 50, moment: 'dinner', meal: 'mess' },
  { name: 'knock-down', seed: 40, day: 1, ticks: 7, moment: 'knock-down', knocked: true },
  { name: 'morning-lecture-halls', seed: 3, day: 3, row: 24, ticks: 12, morning: true, landmarks: ['apj', 'gargi'], kinds: ['cycle', 'rickshaw'] },
  { name: 'morning-field', seed: 4, day: 3, row: 11, ticks: 15, morning: true, kinds: ['jogger'] },
  { name: 'morning-breakfast', seed: 1, day: 3, row: 1, ticks: 50, morning: true, moment: 'dinner', meal: 'mess' },
  { name: 'phone-board', seed: 99, day: 4, row: 24, col: 13, ticks: 14, moment: 'phone', size: { width: 390, height: 680 } },
];

let server;
test.beforeAll(async () => { server = await startFixtureServer(); });
test.afterAll(async () => { await server?.close(); });

test('scene catalog covers every kind and landmark on the route', () => {
  expect(new Set(scenes.flatMap((scene) => scene.kinds ?? []))).toEqual(new Set(Object.keys(KINDS)));
  expect(new Set(scenes.flatMap((scene) => scene.landmarks ?? []))).toEqual(new Set(BHAWANS.flatMap(routeFor).flatMap((entry) => entry.landmarks ?? [])));
});

for (const scene of scenes) {
  test(scene.name, async ({ page }) => {
    const size = scene.size ?? desktop;
    await page.setViewportSize(size);
    if (scene.reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(server.origin);
    const coverage = await page.evaluate((options) => window.drawScene(options), { ...scene, ...size });
    for (const landmark of scene.landmarks ?? []) expect(coverage.landmarks).toContain(landmark);
    for (const kind of scene.kinds ?? []) expect(coverage.kinds).toContain(kind);
    if (scene.bothDirections) expect(new Set(coverage.directions)).toEqual(new Set([-1, 1]));
    for (const property of ['closed', 'meal', 'knocked', 'night', 'morning', 'card']) {
      if (property in scene) expect(coverage[property]).toBe(scene[property]);
    }
    // The thing a night scene is named after has to be in view, not just the night.
    for (const thing of ['puddles', 'lamps']) if (scene[thing]) expect(coverage[thing], thing).toBeGreaterThan(0);
    if (scene.moment === 'phone') expect(coverage.columns).toBeLessThan(coverage.totalColumns);
    await expect(page.locator('canvas')).toHaveScreenshot(`${scene.name}.png`);
  });
}

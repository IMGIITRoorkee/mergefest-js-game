import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
let server;

test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function load(page) {
  await page.goto(server.origin);
  await page.evaluate(() => {
    document.body.innerHTML = '<cross-to-the-mess seed="3522" lang="en"></cross-to-the-mess>';
  });
  await page.addScriptTag({ url: `${server.origin}/dist/cross-to-the-mess.js` });
  return page.locator('cross-to-the-mess');
}

test('the packaged race starts two runners, moves them together, pauses both, and returns to solo', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  const board = await load(page);
  await expect(board.locator('canvas')).toHaveCount(1);
  await board.getByRole('button', { name: 'Two-player race' }).click();
  await expect(board.locator('.second')).toBeVisible();
  expect(errors).toEqual([]);
  await expect(board.locator('[data-el=count]')).toHaveText('3');
  await page.clock.runFor(3200);

  const scores = board.locator('.race-hud .chip');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('KeyW');
  await page.clock.runFor(160);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('KeyW');
  await expect(scores.nth(0)).toHaveText(/P1.*10 pts/);
  await expect(scores.nth(1)).toHaveText(/P2.*10 pts/);

  await page.keyboard.press('KeyP');
  await expect(board.getByRole('button', { name: 'Resume' })).toBeVisible();
  const time = await board.locator('[data-el=clock]').textContent();
  await page.clock.runFor(1500);
  await expect(board.locator('[data-el=clock]')).toHaveText(time);
  await page.keyboard.press('Escape');
  await expect(board.locator('[data-el=count]')).toHaveText('3');
  await page.clock.runFor(3200);

  const back = board.getByRole('button', { name: 'Back to solo' });
  for (let i = 0; i < 250 && await back.isHidden(); i++) {
    const key = i % 12 < 8 ? 'ArrowUp' : (Math.floor(i / 24) % 2 ? 'ArrowLeft' : 'ArrowRight');
    await page.keyboard.press(key);
    await page.clock.runFor(224);
  }
  await expect(board.locator('[data-el=overlay-title]')).toHaveText(/Player [12] wins!|Race drawn\./);
  await expect(board.getByRole('button', { name: 'Rematch' })).toBeVisible();
  await back.click();
  await expect(board.locator('canvas')).toHaveCount(1);
  await expect(board.getByRole('button', { name: 'Two-player race' })).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('on a touch-only device', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });

  test('the built game keeps the solo board and tap controls', async ({ page }) => {
    const board = await load(page);
    await expect(board.getByRole('button', { name: 'Two-player race' })).toHaveCount(0);
    const canvas = board.locator('canvas');
    await expect(canvas).toHaveCount(1);
    await canvas.tap({ position: { x: 160, y: 45 } });
    await expect(board.getByRole('button', { name: 'Pause' })).toBeEnabled();
  });
});

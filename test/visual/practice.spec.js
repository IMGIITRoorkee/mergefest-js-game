import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';
import { BEST_KEY } from '../../src/best.js';

let server;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: fileURLToPath(new URL('../../', import.meta.url)) });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function open(page) {
  await page.goto(server.origin);
  await page.evaluate(key => {
    localStorage.setItem(key, '1');
    document.body.innerHTML = '<cross-to-the-mess seed="42"></cross-to-the-mess><button>Next</button>';
  }, BEST_KEY);
  await page.addScriptTag({ url: server.origin + '/dist/cross-to-the-mess.js' });
}

test('practice loads once and stays separate from the normal game', async ({ page }) => {
  let downloads = 0;
  page.on('request', request => {
    if (request.url().endsWith('/practice.js')) downloads++;
  });
  await open(page);
  const button = page.getByRole('button', { name: 'Practice with a screen reader' });
  const walk = page.getByRole('application');
  const live = page.getByRole('status');
  const press = key => page.keyboard.press(key);
  const play = async keys => {
    for (const k of keys) await press({ L: 'ArrowLeft', U: 'ArrowUp', W: 'Space' }[k]);
  };
  await press('Tab');
  await expect(button).toBeFocused();
  expect(downloads).toBe(0);
  await press('Enter');
  await expect(walk).toBeVisible();
  await expect(walk).toBeFocused();
  await expect(live).toContainText('Gargi block blocked');
  await play('LU');
  await press('Shift+ArrowUp');
  await expect(live).toContainText('rickshaw from the right hits this turn');
  await press('p');
  await press('Escape');
  await page.evaluate(() => {
    document.body.style.paddingTop = '200vh';
    window.scrollTo(0, 0);
  });
  await press('i');
  await expect(live).toContainText('Column 7. Dinner 23 rows north');
  const status = await live.textContent();
  await press('h');
  await expect(live).toContainText('Shift plus arrow');
  await press('i');
  await expect(live).toHaveText(status);
  await press('r');
  await expect(live).toHaveText(status);
  await page.evaluate(() => { document.body.style.paddingTop = ''; });
  await play('WWW');
  await expect(live).toContainText('30 turns away');
  await play('UUUWUUUWUUWWWWUUUUUUUUUULUUUUU');
  await expect(live).toContainText('Mess reached');
  await press('q');
  await expect(button).toBeFocused();
  await press('Enter');
  await expect(walk).toBeFocused();
  await play('LUU');
  await expect(live).toContainText('Hit by e-rickshaw. LHC. Column 8');
  await expect(live).toContainText('Lives left, 2');
  await expect(live).toContainText('Protected turns remaining, 6');
  await press('Tab');
  await expect(walk).not.toBeFocused();
  await press('Shift+Tab');
  await expect(walk).toBeFocused();
  // Lose the remaining lives by waiting in the first road. A normal
  // game would now have beaten the saved score of one.
  await play('LUU' + 'W'.repeat(29) + 'LUU' + 'W'.repeat(20));
  await expect(live).toContainText('Out of lives');
  await press('q');
  await expect(button).toBeFocused();
  expect(await page.evaluate(key => localStorage.getItem(key), BEST_KEY)).toBe('1');
  expect(downloads).toBe(1);
  const board = page.locator('cross-to-the-mess');
  expect(await board.evaluate(el => el.game.state.mode)).toBe('ready');
  await press('Tab');
  await press('ArrowLeft');
  await expect.poll(() => board.evaluate(el => el.game.state.mode)).toBe('play');
  await press('p');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

test('practice can start on a later day, and keeps it when the language changes', async ({ page }) => {
  await open(page);
  const live = page.getByRole('status');
  const board = page.locator('cross-to-the-mess');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(live).toContainText('Day 1.');
  await page.keyboard.press('5');
  await expect(live).toContainText('Day 5.');
  await expect(live).toContainText('shuts in 10 seconds');
  await page.locator('[data-el=lang]').click();
  await expect(live).toContainText('दिन 5।');
  expect(await board.evaluate(el => [el.game.state.day, el.game.state.mode])).toEqual([1, 'ready']);
  expect(await page.evaluate(key => localStorage.getItem(key), BEST_KEY)).toBe('1');
});

test('switching languages keeps the practice position and focus', async ({ page }) => {
  await open(page);
  const walk = page.getByRole('application');
  const live = page.getByRole('status');
  const language = page.locator('[data-el=lang]');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(walk).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await language.click();
  await expect(walk).toHaveAccessibleName('स्क्रीन रीडर के साथ अभ्यास');
  await expect(walk).toBeFocused();
  await expect(live).toContainText('कॉलम 7');
  await language.click();
  await expect(live).toContainText('Column 7');
});

test('a missing practice file leaves the normal game playable', async ({ page }) => {
  await page.route('**/practice.js', route => route.abort());
  await open(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText('Could not load practice');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-el=pause]')).toBeEnabled();
});

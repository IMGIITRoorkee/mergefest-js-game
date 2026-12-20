import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';
import { BEST_KEY } from '../../src/best.js';

let server;
test.beforeAll(async () => { server = await startFixtureServer(); });
test.afterAll(async () => { await server?.close(); });

test('practice stays separate from the normal game', async ({ page }) => {
  await page.goto(server.origin);
  await page.evaluate(async key => {
    localStorage.setItem(key, '1');
    await import('/src/index.js');
    document.body.innerHTML = '<cross-to-the-mess seed="42"></cross-to-the-mess><button>Next</button>';
  }, BEST_KEY);
  const button = page.getByRole('button', { name: 'Practice with a screen reader' });
  const walk = page.getByRole('application');
  const live = page.getByRole('status');
  const press = key => page.keyboard.press(key);
  const play = async keys => {
    for (const k of keys) await press({ L: 'ArrowLeft', U: 'ArrowUp', W: 'Space' }[k]);
  };
  await press('Tab');
  await expect(button).toBeFocused();
  await press('Enter');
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
  const board = page.locator('cross-to-the-mess');
  expect(await board.evaluate(el => el.game.state.mode)).toBe('ready');
  await press('Tab');
  await press('ArrowLeft');
  await expect.poll(() => board.evaluate(el => el.game.state.mode)).toBe('play');
  await press('p');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

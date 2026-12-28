import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { startFixtureServer } from './serve.js';

let server;
test.beforeAll(async () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: fileURLToPath(new URL('../../', import.meta.url)) });
  server = await startFixtureServer();
});
test.afterAll(async () => { await server?.close(); });

async function open(page, attrs = 'seed="1"') {
  await page.goto(server.origin);
  await page.evaluate(attrs => {
    document.body.innerHTML = `<cross-to-the-mess ${attrs}></cross-to-the-mess><button>Next</button>`;
  }, attrs);
  await page.addScriptTag({ url: server.origin + '/dist/cross-to-the-mess.js' });
}

const prompt = page => page.locator('[data-el=toast]');
const pause = page => page.locator('[data-el=pause]');

test('the walk finishes once and leaves the player ready at the start', async ({ page }) => {
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await expect(pause(page)).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1500);
  await expect(prompt(page)).not.toContainText('Demo');
  await expect(pause(page)).toBeDisabled();
  await expect(page.locator('[data-el=score]')).toHaveText('0');
  await page.locator('canvas').press('ArrowUp');
  await expect(page.locator('[data-el=score]')).toHaveText('10');
});

test('a missing demo leaves the board playable', async ({ page }) => {
  await page.route('**/demo.js', route => route.abort());
  const failed = page.waitForEvent('requestfailed', req => req.url().endsWith('/demo.js'));
  await open(page);
  await failed;
  await expect(prompt(page)).not.toContainText('Demo');
  await page.locator('canvas').press('ArrowUp');
  await expect(pause(page)).toBeEnabled();
});

test('only a focused board takes arrows, and the demo stays out of the live region', async ({ page }) => {
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await expect(pause(page)).toBeHidden();
  await expect(page.getByRole('status')).toHaveText('Click the board, or Tab to it and press an arrow key, to start running');
  await page.getByText('Next').focus();
  await page.keyboard.press('ArrowUp');
  await expect(prompt(page)).toContainText('Demo');
  await page.locator('canvas').focus();
  await page.keyboard.press('ArrowDown'); // The bottom edge blocks this step.
  await expect(pause(page)).toBeHidden();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('[data-el=score]')).toHaveText('10');
  await expect(pause(page)).toBeEnabled();
  await page.locator('cross-to-the-mess').evaluate(el => el.game.restart());
  await page.waitForTimeout(1500);
  await expect(prompt(page)).toHaveText('Press an arrow key to start running');
});

test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('scrolling over the visible board keeps the demo running until a tap', async ({ page, browserName }) => {
    test.skip(
      browserName !== 'chromium',
      'Uses Chrome DevTools Protocol (newCDPSession) to dispatch a native browser touch scroll gesture',
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.evaluate(() => { document.body.style.paddingBottom = '200vh'; });
    await expect(prompt(page)).toHaveText('Demo · Tap or swipe sideways');

    // Send a real touch drag so Chrome can take over the gesture and scroll.
    const client = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x: 195, y: 360 }]);
    await touch('touchMove', [{ x: 195, y: 280 }]);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await touch('touchCancel', []);
    await expect(page.locator('canvas')).toBeInViewport({ ratio: 0.5 });
    await expect(prompt(page)).toContainText('Demo');
    await expect(pause(page)).toBeHidden();
    await expect(page.locator('[data-el=score]')).toHaveText('0');

    await page.locator('canvas').tap();
    await expect(page.locator('[data-el=score]')).toHaveText('10');
    await expect(pause(page)).toBeEnabled();
  });

  test('a blocked first tap stops the demo without starting a run', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, 'seed="42"');
    await expect(prompt(page)).toContainText('Demo');
    await expect(pause(page)).toBeHidden();
    await page.locator('canvas').tap();
    await expect(prompt(page)).toContainText('Gargi');
    await expect(pause(page)).toBeVisible();
    await expect(pause(page)).toBeDisabled();
    await expect(page.locator('[data-el=score]')).toHaveText('0');
  });

  test('a tap during the demo takes the first real step', async ({ page }) => {
    await open(page);
    await expect(prompt(page)).toContainText('Demo');
    await page.locator('canvas').tap();
    await expect(page.locator('[data-el=score]')).toHaveText('10');
    await expect(pause(page)).toBeVisible();
  });
});

test('holding the board takes over even if the download is still pending', async ({ page }) => {
  const { promise, resolve } = Promise.withResolvers();
  await page.route('**/demo.js', route => resolve(route));
  await open(page);
  const route = await promise;
  await page.locator('canvas').hover();
  await page.mouse.down();
  await expect(pause(page)).toBeEnabled();
  await page.mouse.up();
  await route.continue();
  await page.waitForLoadState('networkidle');
  await expect(pause(page)).toBeVisible();
  await expect(prompt(page)).not.toContainText('Demo');
});

test('hiding the tab cancels the walk', async ({ page }) => {
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(pause(page)).toBeVisible();
  await expect(prompt(page)).not.toContainText('Demo');
});

test('demo="off" and reduced motion skip the download', async ({ page }) => {
  const requests = [];
  page.on('request', req => {
    if (req.url().endsWith('/demo.js')) requests.push(req.url());
  });
  await open(page, 'seed="1" demo="off"');
  await page.waitForTimeout(1500);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await page.waitForTimeout(1500);
  expect(requests).toEqual([]);
});

test('the label changes language and switching to reduced motion ends the walk', async ({ page }) => {
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await page.locator('[data-el=lang]').click();
  await expect(prompt(page)).toContainText('डेमो');
  await page.locator('[data-el=lang]').click();
  await expect(prompt(page)).toHaveText('Demo · Click the board, or Tab to it and press an arrow key, to start running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(pause(page)).toBeVisible();
  await expect(prompt(page)).not.toContainText('Demo');
});

test('leaving the screen ends the demo and practice can take over', async ({ page }) => {
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await page.evaluate(() => { document.body.style.paddingTop = '200vh'; });
  await expect(pause(page)).toBeVisible();
  await page.evaluate(() => { document.body.style.paddingTop = '0'; });
  await page.waitForTimeout(1500);
  await expect(prompt(page)).not.toContainText('Demo');
  await open(page);
  await expect(prompt(page)).toContainText('Demo');
  await page.locator('[data-el=practice]').press('Enter');
  await expect(page.getByRole('application')).toBeFocused();
  await page.keyboard.press('q');
  await expect(prompt(page)).not.toContainText('Demo');
});

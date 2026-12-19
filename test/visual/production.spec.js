import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const bundle = fileURLToPath(new URL('../../dist/cross-to-the-mess.js', import.meta.url));

test('the production bundle plays, pauses and runs seeded traffic', async ({ page }) => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<cross-to-the-mess seed="74"></cross-to-the-mess>');
  await page.addScriptTag({ path: bundle });
  const canvas = page.locator('cross-to-the-mess canvas');
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  await expect(canvas).toBeVisible();
  await expect(pause).toBeDisabled();
  // The intersection observer connects input when the board comes into view.
  // Wait for traffic to move before sending the first keyboard input.
  const vehicleX = () => page.evaluate(() => {
    const { state } = document.querySelector('cross-to-the-mess').game;
    return state.level.lanes.find((lane) => lane.type === 'road').ents[0].x;
  });
  const initialX = await vehicleX();
  await expect.poll(vehicleX).not.toBe(initialX);
  await canvas.focus();
  await page.keyboard.press('ArrowUp');
  await expect(pause).toBeEnabled();
  await pause.click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(() => page.evaluate(() => document.querySelector('cross-to-the-mess').game.state.countdown), { timeout: 6000 }).toBe(0);
  await expect(pause).toBeEnabled();

  const result = await page.evaluate(() => {
    const game = document.querySelector('cross-to-the-mess').game;
    const { state } = game;
    // Reach the mess repeatedly to exercise the real day transition code.
    for (let day = state.day; day < 4; day++) {
      Object.assign(state.player, { col: 7, row: 1, fromCol: 7, fromRow: 1, hop: 1 });
      game.move(0, -1);
      for (let tick = 0; tick < 220; tick++) game.step(1 / 60);
      if (state.day !== day + 1) throw new Error('Day did not advance');
    }
    let cues = 0;
    for (let tick = 0; tick < 900; tick++) {
      game.step(1 / 60);
      for (const lane of state.level.lanes) {
        for (const entity of lane.ents ?? []) {
          if (entity.cue) cues++;
          if (!Number.isFinite(entity.x)) throw new Error('Invalid entity position');
        }
      }
    }
    return { day: state.day, cues };
  });
  expect(result.day).toBe(4);
  expect(result.cues).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

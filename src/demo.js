import { createGhost } from './game/ghost.js';
import { ring } from './sprites/shapes.js';

export function startDemo(state, view, prompt, stop) {
  const ghost = createGhost(state.level.lanes);
  let fade = 1;
  ghost.player.demo = ctx => {
    ctx.globalAlpha = fade;
    ring(ctx, 0, 0, 0.45, '#102238', 0.12);
    ring(ctx, 0, 0, 0.45, '#80ffde', 0.07);
    ctx.globalAlpha *= 0.65;
  };
  view.pauseButton.hidden = true;
  view.prompt([{ id: 'start.demo' }, ...prompt]);
  return {
    state: { ...state, player: ghost.player },
    step(dt) {
      const result = ghost.step(dt);
      if (result === 'arrived') fade = Math.max(0, fade - dt);
      if (result && (result !== 'arrived' || !fade)) stop();
    },
    stop() {
      view.pauseButton.hidden = false;
      view.prompt(prompt);
    },
  };
}

import { circle, box, line } from './shapes.js';
export function drawBall(ctx) {
  circle(ctx, 0, 0, 0.19, '#fff');
}

// Canvas-only fielder in whites. The renderer mirrors the right-hand player.
export function drawFielder(ctx) {
  line(ctx, [[-0.12, 0.3], [0, 0], [0.12, 0.3]], '#f5efdc', 0.08);
  box(ctx, -0.14, -0.3, 0.28, 0.33, 0.04, '#fff');
  line(ctx, [[0.13, -0.22], [0.26, -0.35]], '#b77a51', 0.05);
  circle(ctx, 0, -0.4, 0.1, '#b77a51');
  box(ctx, -0.12, -0.52, 0.24, 0.08, 0.03, '#174d45');
}

import { circle, box, line, wheel } from './shapes.js';

const SHIRTS = ['#5aa9e6', '#f2b134', '#e86a92', '#9bd27a'];

// The cycle alone, side view, facing right.
export function drawBike(ctx) {
  wheel(ctx, -0.28, 0.22, 0.16);
  wheel(ctx, 0.28, 0.22, 0.16);
  line(ctx, [[-0.28, 0.22], [-0.06, -0.02], [0.2, -0.04], [0.28, 0.22]], '#e0533f', 0.05);
  line(ctx, [[-0.06, -0.02], [0.0, 0.2], [-0.28, 0.22]], '#e0533f', 0.05);
}

// The stand on the grass: a rail with a cycle to borrow.
export function drawStand(ctx) {
  for (const x of [-0.42, 0.42]) line(ctx, [[x, 0.1], [x, 0.42]], '#aeb8c2', 0.06);
  line(ctx, [[-0.42, 0.1], [0.42, 0.1]], '#aeb8c2', 0.06);
  drawBike(ctx);
}

// A student on a cycle, side view, facing right, centred on (0, 0).
export function drawCycle(ctx, e) {
  const shirt = SHIRTS[e.look % SHIRTS.length];
  const pedal = e.phase * 12;
  drawBike(ctx);
  line(ctx, [[-0.08, -0.08], [Math.cos(pedal) * 0.08, 0.2 + Math.sin(pedal) * 0.08]], '#2d3a4a', 0.06);
  box(ctx, -0.16, -0.4, 0.18, 0.34, 0.07, shirt);
  line(ctx, [[-0.04, -0.3], [0.2, -0.06]], shirt, 0.06);
  circle(ctx, -0.02, -0.48, 0.1, '#2a1d17');
  circle(ctx, 0.01, -0.45, 0.08, '#c68a5e');
}

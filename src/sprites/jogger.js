import { circle, box, line } from './shapes.js';

const KITS = [
  ['#db2828', '#1b1c1d'],
  ['#2185d0', '#e0e1e2'],
  ['#f2711c', '#1b1c1d'],
  ['#e03997', '#2a2f33'],
  ['#fff', '#fff'],
];

// An evening jogger on the LBS ground track, side view, facing right,
// centred on (0, 0).
export function drawJogger(ctx, e) {
  const [shirt, shorts] = KITS[e.look % KITS.length];
  const s = Math.sin(e.phase * 11);
  line(ctx, [[-0.02, 0.02], [-0.12 - s * 0.1, 0.16], [-0.16 - s * 0.12, 0.3]], '#c68a5e', 0.06);
  line(ctx, [[0.02, 0.02], [0.1 + s * 0.1, 0.16], [0.08 + s * 0.14, 0.3]], '#a8724c', 0.06);
  box(ctx, -0.09, -0.04, 0.18, 0.1, 0.03, shorts);
  box(ctx, -0.1, -0.3, 0.2, 0.3, 0.07, shirt);
  line(ctx, [[0.0, -0.24], [-0.14 + s * 0.08, -0.1]], '#c68a5e', 0.05);
  line(ctx, [[0.04, -0.24], e.look === 4 ? [0.3, -0.35] : [0.16 - s * 0.08, -0.12]], '#c68a5e', 0.05);
  circle(ctx, 0.03, -0.38, 0.09, '#2a1d17');
  circle(ctx, 0.05, -0.36, 0.075, '#c68a5e');
  line(ctx, [[-0.05, -0.42], [0.12, -0.42]], '#fbbd08', 0.03);
}

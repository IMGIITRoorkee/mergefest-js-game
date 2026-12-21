import { circle, box, line, wheel } from './shapes.js';

// Body and canopy colours of the campus e-rickshaws.
const PAINT = [
  ['#2fa36b', '#1f5f3f'],
  ['#2f7fd1', '#1d3f6e'],
  ['#e2b33a', '#3a3a3a'],
  ['#2fa36b', '#2a2a2a'],
];

// Someone on a seat, from the waist up. `r` is the size of their head.
export function rider(ctx, x, shirt, hair, r = 0.075) {
  box(ctx, x - 0.08, -0.2, 0.16, 0.2, 0.05, shirt);
  circle(ctx, x, -0.28, r, hair);
  circle(ctx, x + 0.02, -0.26, r - 0.015, '#c68a5e');
}

// An e-rickshaw, side view, facing right, centred on (0, 0): open sides, a
// canopy on thin poles, the driver up front on a single front wheel, and a
// back seat where someone always sits facing the wrong way.
export function drawRickshaw(ctx, e) {
  const [body, canopy] = PAINT[e.look % PAINT.length];

  box(ctx, -0.72, -0.5, 1.24, 0.09, 0.04, canopy);
  line(ctx, [[-0.66, -0.42], [-0.66, 0.04]], '#2a2f33', 0.03);
  line(ctx, [[-0.08, -0.42], [-0.08, 0.04]], '#2a2f33', 0.03);
  line(ctx, [[0.44, -0.42], [0.44, -0.14]], '#2a2f33', 0.03);
  box(ctx, 0.45, -0.42, 0.05, 0.24, 0.02, '#9fc7d8');

  rider(ctx, -0.34, e.look % 2 ? '#e86a92' : '#9bd27a', '#2a1d17');
  if (e.look > 1) rider(ctx, -0.16, '#f2b134', '#4a3426');
  rider(ctx, 0.24, '#6d7480', '#1c1410');
  line(ctx, [[-0.62, 0.06], [-0.74, 0.2]], '#2d3a4a', 0.05);
  line(ctx, [[0.34, -0.16], [0.44, -0.12]], '#2a2f33', 0.03);

  box(ctx, -0.7, 0.0, 1.12, 0.2, 0.07, body);
  box(ctx, -0.7, -0.08, 0.12, 0.16, 0.04, body);
  box(ctx, 0.38, -0.16, 0.24, 0.38, 0.1, body);
  line(ctx, [[0.52, 0.18], [0.5, 0.27]], '#2a2f33', 0.04);
  wheel(ctx, -0.44, 0.27, 0.11);
  wheel(ctx, 0.5, 0.28, 0.1);
  circle(ctx, 0.6, -0.06, 0.04, '#fff3c4');
}

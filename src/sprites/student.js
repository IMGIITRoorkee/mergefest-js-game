import { circle, ellipse, box } from './shapes.js';

// The player: a student seen from above, centred on (0, 0). `face` is
// 0 up, 1 right, 2 down, 3 left; `lift` raises them mid-hop.
export function drawStudent(ctx, face, lift, demo) {
  if (demo) demo(ctx);
  else ellipse(ctx, 0, 0.24, 0.24 - lift * 0.3, 0.09, 'rgba(0,0,0,0.4)');
  ctx.save();
  ctx.translate(0, -lift);
  ctx.rotate((face * Math.PI) / 2);
  circle(ctx, -0.25, 0, 0.08, '#2f9c90');
  circle(ctx, 0.25, 0, 0.08, '#2f9c90');
  ellipse(ctx, 0, 0.02, 0.26, 0.2, '#3fb6a8');
  box(ctx, -0.15, 0.06, 0.3, 0.2, 0.06, '#f2b134');
  box(ctx, -0.15, 0.06, 0.3, 0.05, 0.03, '#c98a17');
  circle(ctx, 0, -0.06, 0.14, '#2a1d17');
  ellipse(ctx, 0, -0.18, 0.07, 0.04, '#c68a5e');
  ctx.restore();
}

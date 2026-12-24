import { circle, ellipse, box } from './shapes.js';
import { GUARD } from '../game/config.js';

// The player: a student seen from above, centred on (0, 0). `face` is
// 0 up, 1 right, 2 down, 3 left; `lift` raises them mid-hop.
export function drawStudent(ctx, face, lift, color = '#3fb6a8') {
  ellipse(ctx, 0, 0.24, 0.24 - lift * 0.3, 0.09, 'rgba(0,0,0,0.4)');
  ctx.save();
  ctx.translate(0, -lift);
  ctx.rotate((face * Math.PI) / 2);
  circle(ctx, -0.25, 0, 0.08, '#2f9c90');
  circle(ctx, 0.25, 0, 0.08, '#2f9c90');
  ellipse(ctx, 0, 0.02, 0.26, 0.2, color);
  box(ctx, -0.15, 0.06, 0.3, 0.2, 0.06, '#f2b134');
  box(ctx, -0.15, 0.06, 0.3, 0.05, 0.03, '#c98a17');
  circle(ctx, 0, -0.06, 0.14, '#2a1d17');
  ellipse(ctx, 0, -0.18, 0.07, 0.04, '#c68a5e');
  ctx.restore();
}

// The lawn guard: the same drawing in khaki, facing the way he walks, behind
// the light of his torch. It ends where the tiles it covers do, and at a tree.
export function drawGuard(ctx, { x, from, to, dir }) {
  const reach = Math.min(GUARD.cone + 0.5, (dir > 0 ? to - x : x - from) + 0.5) * dir;
  const light = ctx.createLinearGradient(0, 0, (GUARD.cone + 0.5) * dir, 0);
  light.addColorStop(0, 'rgba(255,235,145,0.6)');
  light.addColorStop(1, 'rgba(255,235,145,0.2)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(0, -0.1);
  ctx.lineTo(reach, -0.45);
  ctx.lineTo(reach, 0.45);
  ctx.lineTo(0, 0.1);
  ctx.fill();
  drawStudent(ctx, dir > 0 ? 1 : 3, 0, '#b08d57');
}

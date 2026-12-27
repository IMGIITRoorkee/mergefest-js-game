import { circle, ellipse, line } from './shapes.js';

// Coat and shade for the four kinds of campus dog.
const COATS = [
  ['#c8a27a', '#a9845d'],
  ['#3a312b', '#57493f'],
  ['#e9e1d3', '#cbbfac'],
  ['#a0673f', '#7f4f2f'],
];

// A campus dog, side view, facing right, centred on (0, 0). Dogs nap in the
// middle of the lane, then sprint off together.
export function drawDog(ctx, e, lane) {
  const [coat, shade] = COATS[e.look % COATS.length];

  if (lane.nap && lane.nap.sleeping) {
  ellipse(ctx, 0, 0.14, 0.36, 0.15, coat);
  ellipse(ctx, 0.27, 0.16, 0.13, 0.1, coat);
  ellipse(ctx, 0.24, 0.08, 0.06, 0.04, shade);
  line(ctx, [[0.3, 0.14], [0.35, 0.14]], '#1a1210', 0.02);
  line(ctx, [[-0.34, 0.12], [-0.3, 0.26], [0.0, 0.28]], coat, 0.06);
  line(ctx, [[0.14, 0.02], [0.14, 0.24]], '#d94b3d', 0.04);

  // Only the first dog in each pack shows Zzz.
  if (e.packIndex === 0) {
    const t = lane.nap.timer;
    const cycle = 1 - ((t * 1.4) % 1);
    const rise = cycle * 0.22;
    const opacity = 1 - cycle;

    ctx.save();

    // Keep the text upright and position it above the head.
    if (lane.dir < 0) {
      ctx.scale(-1, 1);
    }

    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 0.34px sans-serif';

    const zX = lane.dir < 0 ? -0.15 : 0.15;
    ctx.fillText('Z z z', zX, -0.30 - rise);

    ctx.restore();
  }

  // Raise the ear during the final half-second.
  if (lane.nap.timer <= 0.5) {
    const earColor =
      e.look % COATS.length === 1 ? '#e2c9a5' : shade;

    line(
      ctx,
      [[0.24, 0.08], [0.29, -0.04], [0.34, -0.07]],
      earColor,
      0.06
    );
  }

  return;
}

  const stride = Math.sin(e.phase * 18) * 0.08;
  line(ctx, [[-0.2, 0.06], [-0.24 - stride, 0.3]], shade, 0.06);
  line(ctx, [[-0.12, 0.06], [-0.1 + stride, 0.3]], shade, 0.06);
  line(ctx, [[0.14, 0.06], [0.1 - stride, 0.3]], shade, 0.06);
  line(ctx, [[0.22, 0.06], [0.26 + stride, 0.3]], shade, 0.06);
  line(ctx, [[-0.3, -0.02], [-0.44, -0.18 + stride * 0.5]], coat, 0.06);
  ellipse(ctx, -0.02, 0.02, 0.32, 0.13, coat);
  ellipse(ctx, 0.32, -0.1, 0.13, 0.11, coat);
  ellipse(ctx, 0.43, -0.07, 0.07, 0.05, shade);
  circle(ctx, 0.5, -0.08, 0.025, '#1a1210');
  circle(ctx, 0.34, -0.13, 0.018, '#1a1210');
  ellipse(ctx, 0.25, -0.17, 0.04, 0.07, shade);
  line(ctx, [[0.21, -0.07], [0.21, 0.05]], '#d94b3d', 0.045);
}

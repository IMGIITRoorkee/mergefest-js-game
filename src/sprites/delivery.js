import { circle, box, line, wheel } from './shapes.js';

// A fast delivery motorbike with a large insulated rear box.
// Side view, facing right, centred on (0, 0).
export function drawDelivery(ctx) {
  ctx.translate(0, 0.1); // sit low enough to stay inside its own lane

  // Rear delivery box
  box(ctx, -0.72, -0.48, 0.55, 0.4, 0.06, '#e85d35');
  box(ctx, -0.67, -0.43, 0.45, 0.3, 0.035, '#f4f0e8');
  box(ctx, -0.67, -0.43, 0.45, 0.07, 0.02, '#e85d35');

  // Box straps and delivery marking
  line(ctx, [[-0.42, -0.45], [-0.42, -0.13]], '#b9b5ad', 0.025);

  // Motorcycle frame and body
  line(ctx, [
    [-0.48, 0.12],
    [-0.12, -0.12],
    [0.35, 0.12],
    [0.52, -0.12],
  ], '#343b45', 0.055);

  box(ctx, -0.22, -0.16, 0.42, 0.13, 0.05, '#e85d35');
  box(ctx, -0.05, -0.29, 0.25, 0.12, 0.04, '#292e36');

  // Rider's legs and body
  line(ctx, [[-0.08, -0.22], [0.12, -0.04], [0.28, 0.08]], '#273746', 0.075);
  box(ctx, -0.08, -0.36, 0.2, 0.22, 0.07, '#3567c4');
  line(ctx, [[0.02, -0.25], [0.25, -0.12], [0.42, -0.12]], '#3567c4', 0.07);

  // Helmet and face
  circle(ctx, 0.02, -0.44, 0.13, '#242b35');
  circle(ctx, 0.07, -0.42, 0.09, '#f0c49b');
  box(ctx, 0.04, -0.55, 0.17, 0.055, 0.025, '#242b35');

  // Handlebar
  line(ctx, [[0.39, -0.13], [0.47, -0.28], [0.58, -0.28]], '#343b45', 0.035);

  // Wheels
  wheel(ctx, -0.48, 0.20, 0.13);
  wheel(ctx, 0.48, 0.20, 0.13);

  // Headlight
  circle(ctx, 0.58, -0.12, 0.045, '#fff3c4');
}

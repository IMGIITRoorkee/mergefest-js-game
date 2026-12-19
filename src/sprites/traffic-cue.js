import { box, circle, line } from './shapes.js';

// Steady lights, drawn after the vehicle image so caching the art does not
// cache a transient warning. The departure lamp is amber and above the red.
export function drawTrafficCue(ctx, cue) {
  if (cue === 'lean') {
    const points = [[-0.22, -0.4], [0.02, -0.4], [0.16, -0.29], [0.02, -0.18]];
    line(ctx, points, '#171525', 0.13);
    line(ctx, points, '#fff5c4', 0.065);
    return;
  }
  const amber = cue === 'depart';
  const y = amber ? -0.22 : -0.03;
  box(ctx, -0.15, y - 0.13, 0.3, 0.26, 0.08, '#171525');
  circle(ctx, 0, y, 0.105, amber ? '#ffce46' : '#ff414f');
  circle(ctx, 0, y, 0.045, '#fff3c4');
}

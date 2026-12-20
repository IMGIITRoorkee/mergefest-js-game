export const BALL_WARNING = 1.5;

// The fixed-step loop gives each delivery a fixed schedule. No frame-time random draws, and no
// wrapped balls: every new shot must have its own warning first.
export function advanceMatch(lane, dt, onBall) {
  const m = lane.match;
  const t = (m.time += dt) % 8;
  m.offset = Math.min(t, 1, 8 - t);
  if (!m.warning && t >= 4 && t < 5.5) onBall();
  m.warning = t >= 4 && t < 5.5;
  const distance = (t - 5.5) * 12;
  const left = 1.5 + m.offset;
  const right = 13.5 - m.offset;
  lane.ents = distance >= 0 && distance <= right - left
    ? [{ x: (m.time % 16 < 8 ? left + distance : right - distance) - 0.2, len: 0.4 }]
    : [];
}

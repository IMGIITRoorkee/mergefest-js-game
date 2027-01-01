import { calendarNight } from './data/calendar.js';
import { COLS } from './game/config.js';
import { ellipse, rect } from './sprites/shapes.js';
export { calendarWords } from './i18n/en.js';

// Loaded for date-specific nights.
export function calendarEvent(date) {
  const id = calendarNight(date);
  if (!id) return null;
  return {
    id,
    // The renderer paints the decorations separately, behind moving hazards.
    adjust(lanes, rng, diff, placeCrowd) {
      if (id === 'diwali') for (const lane of lanes) if (lane.nap) lane.speed *= 1.2;
      if (id === 'endsem') {
        // Prefer MGCL, otherwise take the first footpath from LHC.
        const lane = lanes.find((l) => l.type === 'path' && l.area === 'mgcl')
          ?? lanes.findLast((l) => l.type === 'path');
        placeCrowd(rng, lanes, diff, lane);
        lane.hitId = 'endsem';
      }
      if (id === 'winter') for (const lane of lanes) {
        if (lane.kind === 'jogger') lane.ents = lane.ents.filter((_, i) => i % 2 === 0);
      }
    },
    paint(ctx, T, level, rows) {
      if (level.night !== id) return; // a breakfast run is always clear
      for (const r of rows) {
        const lane = level.lanes[r];
        if (id === 'winter' && lane.type === 'grass') rect(ctx, 0, r * T, COLS * T, T, 'rgba(160,190,205,0.12)');
        if (id === 'diwali' && lane.type === 'mess') for (let x = T * 0.25; x < COLS * T; x += T * 0.5) {
          ellipse(ctx, x, T * 0.90, T * 0.13, T * 0.045, '#b76432');
          ellipse(ctx, x, T * 0.82, T * 0.035, T * 0.075, '#ffe38b');
        }
        for (const b of lane.blocks || []) {
          if (id !== 'diwali' && !(id === 'endsem' && b.id === 'mgcl')) continue;
          for (let x = b.col + 0.25; x < b.col + b.w; x += 0.5) {
            rect(ctx, x * T, (r + 0.12) * T, T * 0.12, T * 0.06, '#ffe18a');
          }
        }
      }
    },
  };
}

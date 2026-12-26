import { mixSeed } from './level.js';

// Asia/Kolkata is UTC+05:30 year-round. Take the ISO date after shifting
// the timestamp so the player's local time zone never enters the date.
export function istDate(timestamp) {
  return new Date(timestamp + 330 * 60000).toISOString().slice(0, 10);
}

export function dailySeed(date) {
  return mixSeed(Number(date.replace(/-/g, '')));
}

// An explicitly seeded campus keeps its old behavior unless a date is pinned.
// The same IST date drives both calendar nights and daily sharing.
export function runOptions(seed, daily, timestamp, pinned) {
  const parsed = Date.parse(pinned);
  const valid = parsed && istDate(parsed) === pinned;
  if (Number.isFinite(seed) && seed > 0) return valid ? { seed, date: pinned } : { seed };
  const date = valid ? pinned : istDate(timestamp);
  return daily ? { date, seed: dailySeed(date), daily: true } : { date };
}

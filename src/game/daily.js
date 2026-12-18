import { mixSeed } from './level.js';
import { timeText } from './game.js';

// Asia/Kolkata is UTC+05:30 year-round. Take the ISO date after shifting
// the timestamp so the player's local time zone never enters the date.
export function istDate(timestamp) {
  return new Date(timestamp + 330 * 60000).toISOString().slice(0, 10);
}

export function dailySeed(date) {
  return mixSeed(Number(date.replace(/-/g, '')));
}

export function runOptions(seed, daily, timestamp) {
  if (Number.isFinite(seed) && seed > 0) return { seed };
  if (!daily) return {};
  const date = istDate(timestamp);
  return { date, seed: dailySeed(date) };
}

export function resultText(date, { day, score }, crossings) {
  const meals = crossings.map(({ place, time }) =>
    `${place === 'mess' ? '🍛 Mess' : '🍜 Canteen'} ${timeText(time)}`);
  return `Cross to the Mess · ${date}\nDay ${day} · ${score.toLocaleString('en-US')} pts\n` +
    (meals.join('\n') || 'No completed crossings.');
}

import { mixSeed } from './level.js';
import { timeText } from './game.js';

// Asia/Kolkata is UTC+05:30 year-round. Read UTC fields after shifting
// the timestamp so the player's local time zone never enters the date.
export function istDate(timestamp) {
  const d = new Date(timestamp + 330 * 60000);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

export function dailySeed(date) {
  return mixSeed(date);
}

export function runOptions(seed, daily, timestamp) {
  if (Number.isFinite(seed) && seed > 0) return { seed };
  if (!daily) return {};
  const date = istDate(timestamp);
  return { date, seed: dailySeed(date) };
}

export function resultText(date, { day, score }, crossings) {
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[Math.floor(date / 100) % 100 - 1];
  const title = `Cross to the Mess · ${date % 100} ${month} ${Math.floor(date / 10000)}`;
  const summary = `${title}\nDay ${day} · ${score.toLocaleString('en-US')} pts\n`;
  if (!crossings.length) return summary + 'No completed crossings.';
  const meals = crossings.map(({ place }) => place === 'mess' ? '🍛' : '🍜');
  const names = crossings.map(({ place }) => place === 'mess' ? 'Mess' : 'Canteen');
  return summary + `${meals.join('')} (${names.join(', ')})\n⏱ ${crossings.map(c => timeText(c.time)).join(' ')}`;
}

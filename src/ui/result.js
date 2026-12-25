import { timeText } from '../game/game.js';
import { t } from '../i18n/t.js';

export function resultText(date, { day, score }, crossings) {
  const meals = crossings.map(({ place, time }) => t({ id: 'meal.' + place }) + ' ' + timeText(time));
  return t({
    id: 'dailyResult', date, day, score: score.toLocaleString('en-US'),
    meals: meals.join('\n') || t({ id: 'noCrossings' }),
  });
}

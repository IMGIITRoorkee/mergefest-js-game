// Night events. Now and then a day, never day 1, comes with one of these.
// Its words are in src/i18n/, as 'night.' and its id: they're added to the day
// banner, and shown as a toast.
//   odds: how often it's picked, next to the others
//   from: the first day it can happen
//   later: added after the first three. It takes over some of their nights with
//          a roll of its own, so adding it changes no other night
export const NIGHTS = [
  { id: 'rain', odds: 1 },
  { id: 'powercut', odds: 1 },
  { id: 'thomso', odds: 1, from: 3 },
  { id: 'fog', odds: 1, later: true },
  { id: 'storm', odds: 1, from: 4, later: true },
];

export const EVENT_CHANCE = 0.3; // share of days, from day 2, that get an event

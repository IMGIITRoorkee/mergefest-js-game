// Night events. Now and then a day, never day 1, comes with one of these.
//   says: added to the day banner, and shown as a toast
//   jokes: one of these follows it in the toast
//   odds: how often it's picked, next to the others
//   from: the first day it can happen
//   later: added after the first three. It takes over some of their nights with
//          a roll of its own, so adding it changes no other night
export const NIGHTS = [
  { id: 'rain', says: "It's raining.", odds: 1 },
  { id: 'powercut', says: 'The power has gone.', odds: 1 },
  { id: 'thomso', says: "It's Thomso night.", odds: 1, from: 3 },
  { id: 'fog', says: 'Fog has rolled in.', odds: 1, later: true },
  {
    id: 'storm',
    says: "There's a thunderstorm.",
    odds: 1,
    from: 4,
    later: true,
    jokes: [
      'Your laundry is still on the roof.',
      'The umbrella is safe and dry in your room.',
      'The Wi-Fi went before the first drop.',
    ],
  },
];

export const EVENT_CHANCE = 0.3; // share of days, from day 2, that get an event

export function nightSays(id) {
  const night = NIGHTS.find((n) => n.id === id);
  return night ? night.says : '';
}

// The walk from the lecture halls to the bhawan mess, from the top of the map
// (the mess) down to the bottom (where you start). Each entry is one lane.
//
//   type:      mess, grass, road, track (dirt, dogs), lawn (dogs), path
//              (footpath, monkeys), ground (LBS running track, joggers),
//              field (LBS cricket field), start
//   area:      the part of campus the lane belongs to, read out as you walk into
//              it; its name is in src/i18n/, as 'place.' and this
//   landmarks: buildings standing on a grass lane (see src/data/places.js)
//
// The order follows the real campus: the APJ and Gargi blocks of the lecture
// hall complex sit beside MGCL, and MGCL faces the Main Building across the
// main road. If something is in the wrong place, fix it here.
export const ROUTE = [
  { type: 'mess', area: 'mess' },
  { type: 'grass', area: 'gate' },
  { type: 'road', area: 'gate' },
  { type: 'road', area: 'gate' },
  { type: 'grass', area: 'gate' },
  { type: 'track', area: 'gate' },
  { type: 'grass', area: 'gate' },
  { type: 'path', area: 'gate' },
  { type: 'road', area: 'gate' },
  { type: 'grass', area: 'lbs' },
  { type: 'ground', area: 'lbs' },
  { type: 'field', area: 'lbs' },
  { type: 'ground', area: 'lbs' },
  { type: 'grass', area: 'lbs' },
  { type: 'road', area: 'thomason' },
  { type: 'grass', area: 'thomason', landmarks: ['thomason'] },
  { type: 'lawn', area: 'thomason' },
  { type: 'grass', area: 'thomason' },
  { type: 'road', area: 'road' },
  { type: 'road', area: 'road' },
  { type: 'grass', area: 'mgcl', landmarks: ['mgcl'] },
  { type: 'path', area: 'mgcl' },
  { type: 'road', area: 'lhc' },
  { type: 'grass', area: 'lhc', landmarks: ['apj', 'gargi'] },
  { type: 'start', area: 'lhc' },
];

// Every route enters its halfway area on safe grass here, including the
// original walk's southern edge of LBS. A puddle cannot skip a grass row.
export const CHECKPOINT = 13;

// The approaches read from the mess down, like ROUTE. Distances are
// compressed to keep the same board, camera and starting tile for every walk.
const stretch = (area, ...types) => types.map((type) => ({ type, area }));
const landmark = (area) => ({ type: 'grass', area, landmarks: [area] });
const walk = (...middle) => [...ROUTE.slice(0, 7), ...middle, ...ROUTE.slice(22)];

// Build only the chosen middle. Bundles that just read ROWS can omit these walks.
const routes = {
  Rajendra: () => walk(
    landmark('hydrology'), ...stretch('hydrology', 'road'),
    ...ROUTE.slice(9, 14), // west edge of LBS
    ...stretch('road', 'road', 'grass', 'track', 'grass', 'road', 'road'),
    ...stretch('lhc', 'grass', 'path'),
  ),
  Kasturba: () => walk(
    ...stretch('quake', 'path', 'road', 'grass', 'track'),
    ...stretch('sac', 'grass', 'road', 'grass', 'path'), landmark('sac'),
    ...stretch('sac', 'lawn', 'grass'),
    ...ROUTE.slice(18, 22), // main road and MGCL
  ),
  Govind: () => walk(
    ...stretch('gate', 'road', 'grass', 'path'),
    ...stretch('tennis', 'grass', 'track', 'road', 'grass', 'path'), landmark('tennis'),
    ...stretch('tennis', 'lawn'),
    ...stretch('lhc', 'grass', 'road', 'grass', 'road', 'grass'),
  ),
  Jawahar: () => walk(
    ...stretch('gate', 'path', 'road'),
    ...stretch('earth', 'grass', 'lawn'), landmark('earth'),
    ...stretch('earth', 'road', 'grass', 'track', 'grass'),
    ...stretch('electrical', 'road', 'road', 'grass', 'path', 'grass', 'path'),
  ),
};

export function routeFor(bhawan) {
  return routes[bhawan]?.() ?? ROUTE;
}

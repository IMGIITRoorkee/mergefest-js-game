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

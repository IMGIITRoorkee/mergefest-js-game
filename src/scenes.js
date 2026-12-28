// Drawings that only some runs need, loaded by loadScenes in render.js: the
// table and plate at dinner, and the looks of special nights. Everything a
// player has to see to play, such as puddles and the Thomso crowd, stays in the
// main file.
export { drawDinner } from './sprites/meal.js';
export { drawRain, drawNotes, createDark, createFog, litSpots, stormLight } from './sprites/nights.js';

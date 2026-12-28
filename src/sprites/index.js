import { drawBall } from './cricket.js';
import { drawCycle } from './cycle.js';
import { drawRickshaw } from './rickshaw.js';
import { drawScooter } from './scooter.js';
import { drawDog } from './dog.js';
import { drawMonkey } from './monkey.js';
import { drawJogger } from './jogger.js';
import { drawBuggy } from './buggy.js';
import { drawDelivery } from './delivery.js';
import { drawCrowd } from './nights.js';
import { drawStudyGroup } from './studyGroup.js';

// One drawing function per kind in src/game/kinds.js.
export const SPRITES = {
  ball: drawBall,
  cycle: drawCycle,
  rickshaw: drawRickshaw,
  scooter: drawScooter,
  dog: drawDog,
  monkey: drawMonkey,
  jogger: drawJogger,
  buggy: drawBuggy,
  delivery: drawDelivery,
  crowd: drawCrowd,
  studyGroup: drawStudyGroup,
};

export { drawBike, drawStand } from './cycle.js';
export { drawStudent } from './student.js';
export { drawGround, drawTree, drawLamp } from './scenery.js';
export { glow, inTiles, rect } from './shapes.js';
export { drawLandmark } from './places.js';

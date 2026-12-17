import { drawCycle } from './cycle.js';
import { drawRickshaw } from './rickshaw.js';
import { drawScooter } from './scooter.js';
import { drawDog } from './dog.js';
import { drawMonkey } from './monkey.js';
import { drawJogger } from './jogger.js';
import { drawBuggy } from './buggy.js';
<<<<<<< HEAD
import { drawDelivery } from './delivery.js';
import { drawCrowd } from './nights.js';
=======
import { drawStudyGroup } from './studyGroup.js';
>>>>>>> 7607d9e (Add walking study group entities on path lanes)

// One drawing function per kind in src/game/kinds.js.
export const SPRITES = {
  cycle: drawCycle,
  rickshaw: drawRickshaw,
  scooter: drawScooter,
  dog: drawDog,
  monkey: drawMonkey,
  jogger: drawJogger,
  buggy: drawBuggy,
<<<<<<< HEAD
  delivery: drawDelivery,
  crowd: drawCrowd,
=======
  studyGroup: drawStudyGroup,
>>>>>>> 7607d9e (Add walking study group entities on path lanes)
};

export { drawStudent } from './student.js';
export { drawGround, drawTree, drawLamp } from './scenery.js';
export { glow, inTiles } from './shapes.js';
export { drawLandmark } from './places.js';

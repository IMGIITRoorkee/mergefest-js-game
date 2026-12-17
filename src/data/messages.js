// What the game says when something goes wrong. One is picked at random.
export const HIT = {
  cycle: [
    'A cycle got you. Nobody rang the bell.',
    'A cycle at full speed, rider on a call.',
    'Hit by a cycle with no brakes and no light. Classic.',
    'A senior late for a lab test came through on a cycle.',
  ],
  rickshaw: [
    'Flattened by an e-rickshaw.',
    'The e-rickshaw was full anyway.',
    'An e-rickshaw to the station. You were not on the way.',
    'Run over by an e-rickshaw with seven people on a four-seater.',
    'The e-rickshaw uncle honked once. That was your warning.',
  ],
  buggy: [
    'The campus e-buggy. Long, slow, and you still walked into it.',
    'Run over by the e-buggy. It was full of visitors.',
    'The e-buggy on a campus tour. You are now part of the tour.',
  ],
  scooter: [
    'A prof on a scooter. He did not stop.',
    'A prof on a scooter. Attendance marked, you are not.',
    'A prof on a scooter, already late for a viva.',
  ],
  delivery: [
    'A delivery rider in a hurry. Someone else is getting dinner.',
    'Flattened by a food delivery. The order was not yours.',
    'The delivery bhaiya had ten minutes. You had none.',
  ],
  dog: [
    'The dogs were chasing a cycle. You were in the way.',
    'A dog pack on patrol. You lost.',
    'The dogs decided this road is theirs after 9 pm.',
  ],
  dogAsleep: [
    'You stepped on a sleeping dog. Bad idea.',
    'Never wake a sleeping dog.',
    'That dog was asleep. Now the whole pack is awake.',
  ],
  jogger: [
    'An evening jogger at LBS. They did not break stride.',
    'You walked into the 9 pm walking group at LBS.',
    'Knocked over by someone training for the inter-bhawan run.',
  ],
  monkey: [
    'A monkey ran off with your ID card.',
    'A monkey took your chips and your dignity.',
    'A monkey grabbed your phone. It is on the MGCL roof now.',
  ],
<<<<<<< HEAD
  crowd: [
    'Swept away by the Thomso crowd.',
    'You walked into a group dancing to the soundcheck.',
    'The Thomso crowd was going the other way. So are you now.',
=======
  studyGroup: [
    'A study group took the whole footpath. You bumped though you were not invited.',
    'Walked into a study group. Now they think you have the notes.',
    'A study group mid-gossip. Zero studying, zero spatial awareness.',
    'Three people debating formulas on the path — nobody saw you coming.',
>>>>>>> 7607d9e (Add walking study group entities on path lanes)
  ],
};

// What shows up when the student walks into a landmark (keyed by its id in
// src/data/places.js) or a tree. The code picks one line at random.
export const BUMP = {
  tree: [
    'A tree. It was here before you and it is not moving.',
    'You walked into a tree. The tree was fine.',
    'Trees do not give way. Try the other side.',
    'Campus trees have been here since before your Wi-Fi.',
  ],
  apj: [
    'That is the APJ block. Lectures are inside, not through.',
    'The APJ block has a door. You found the wall.',
  ],
  gargi: [
    'That is the Gargi block. Walk round, not through.',
    'The Gargi block has been standing a while. It will win.',
  ],
  mgcl: [
    "That's MGCL. The library doesn't have a back door.",
    'MGCL is silent. So is that wall.',
  ],
  thomason: [
    'The Main Building has stood here for ages. It is not moving for you.',
    'That is the Main Building. Go round, the clock is ticking.',
  ],
};

// Said the moment the mess shuts. The run goes on: the canteen is open.
export const CLOSED = [
  'The mess just shut. The canteen is still open. Keep going.',
  'Mess doors closed. Canteen Maggi it is, if you get there.',
  'Too late for the mess. The canteen next door is still frying.',
];

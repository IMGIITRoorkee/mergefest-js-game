// Everything the game says in English, by message name. src/i18n/t.js puts a
// message together. Other languages fall back on this one, so every name the
// game uses must be here.
//
//   {blank}  filled in with the value sent under that name. If there is a
//            message called 'blank.value', its words go in instead: {place}
//            with 'lhc' becomes the text of 'place.lhc'
//   [...]    one line is picked at random
//   {when}   'am' in a breakfast run and 'pm' at dinner, for what hit the student
//   {dish}   'Breakfast' or 'Dinner'. Like {when}, it's English already: other
//            languages add 'dish.' and 'when.' messages

export const runWords = {
  topRuns: 'Top 5 runs',
  runEntry: '{score} pts · Day {day} · {date}',
};

export const practiceWords = {
  direction: '{side}',
  late: 'Mess closed. Head to the canteen.',
  intro: 'Day 1. Start at LHC. Arrows move, Space waits, I for status, H for help, Q to exit.',
  help: 'Arrows move, Space waits. Shift plus arrow checks a step. I for status, R repeats, Q exits. Tab leaves the board.',
  location: '{place}. Column {col}, row {row}.',
  position: '{place}. Column {col}. Dinner {row} rows north.',
  remaining: 'Lives left, {lives}. {seconds} seconds to closing.',
  protection: 'Protected turns remaining, {turns}.',
  crash: 'Hit by {kind}.',
  finish: 'Practice over. Q to exit.',
  'place.tree': 'Tree',
  'place.edge': 'Edge',
  obstruction: '{place} blocked.',
  'side.0': 'North.',
  'side.1': 'East.',
  'side.2': 'West.',
  'side.3': 'South.',
  'side.4': 'Here.',
  'kind.rickshaw': 'e-rickshaw',
  'kind.buggy': 'e-buggy',
  'kind.jogger': 'jogger',
  'kind.cycle': 'cycle',
  'kind.monkey': 'monkey',
  'kind.dog': 'dog',
  'kind.crowd': 'group of students',
  'dir.1': 'left',
  'dir.-1': 'right',
  incoming: '{kind} from the {dir}, {turns} turns away.',
  danger: '{kind} from the {dir} hits this turn.',
  clear: 'Clear.',
  road: 'Road.',
  safeStep: 'Safe this turn.',
};

// Loaded with the calendar night module.
export const replayWords = {
  replay: 'Replay',
  share: 'Share',
  replayBad: 'Invalid replay.',
  replayOld: 'Replay too old.',
  play: 'Play',
};

export const calendarWords = {
  'night.diwali': 'Diwali! Watch for faster dogs.',
  'night.endsem': 'Endsems! Students crowd the footpath.',
  'night.winter': 'Winter break. Fewer joggers, more fog.',
  'hit.endsem': 'You walked into a study group.',
};

export default {
  practice: 'Practice with a screen reader',
  retryPractice: 'Could not load practice.',
  calendarLoading: 'Loading the campus calendar…',
  calendarFailed: 'Could not load special nights.',
  // What the game says when something goes wrong, by what hit the student (see
  // src/game/kinds.js).
  'hit.cycle': [
    'A cycle got you. Nobody rang the bell.',
    'A cycle at full speed, rider on a call.',
    'Hit by a cycle with no brakes and no light. Classic.',
    'A senior late for a lab test came through on a cycle.',
  ],
  'hit.rickshaw': [
    'Flattened by an e-rickshaw.',
    'The e-rickshaw was full anyway.',
    'An e-rickshaw to the station. You were not on the way.',
    'Run over by an e-rickshaw with seven people on a four-seater.',
    'The e-rickshaw uncle honked once. That was your warning.',
  ],
  'hit.buggy': [
    'The campus e-buggy. Long, slow, and you still walked into it.',
    'Run over by the e-buggy. It was full of visitors.',
    'The e-buggy on a campus tour. You are now part of the tour.',
  ],
  'hit.scooter': [
    'A prof on a scooter. He did not stop.',
    'A prof on a scooter. Attendance marked, you are not.',
    'A prof on a scooter, already late for a viva.',
  ],
  'hit.delivery': [
    'A delivery rider in a hurry. Someone else is getting dinner.',
    'Flattened by a food delivery. The order was not yours.',
    'The delivery bhaiya had ten minutes. You had none.',
  ],
  'hit.dog': [
    'The dogs were chasing a cycle. You were in the way.',
    'A dog pack on patrol. You lost.',
    'The dogs decided this road is theirs after 9 {when}.',
  ],
  'hit.dogAsleep': [
    'You stepped on a sleeping dog. Bad idea.',
    'Never wake a sleeping dog.',
    'That dog was asleep. Now the whole pack is awake.',
  ],
  'hit.jogger': [
    'A jogger at LBS. They did not break stride.',
    'You walked into the 9 {when} walking group at LBS.',
    'Knocked over by someone training for the inter-bhawan run.',
  ],
  'hit.monkey': [
    'A monkey took your chips and your dignity.',
    'A monkey grabbed your phone. It is on the MGCL roof now.',
  ],
  'hit.monkeyCard': 'A monkey took your ID.',
  'hit.crowd': [
    'Swept away by the Thomso crowd.',
    'You walked into a group dancing to the soundcheck.',
    'The Thomso crowd was going the other way. So are you now.',
  ],
  'hit.ball': [
    'An LBS cover drive hit you.',
    'The LBS ball beat you to the mess.',
    'An LBS throw got you.',
  ],
  'hit.studyGroup': [
    'Swept into a late-night study group.',
    'A study group blocked your shortcut.',
    'Caught in a study group debate.',
  ],
  back: 'Back to {place}.',

  // What shows up when the student walks into a landmark (by its id in
  // src/data/places.js) or a tree.
  'bump.fielder': [
    'The LBS fielder has this tile.',
    'A fielder awaits the next throw.',
    'That fielding spot is occupied.',
  ],
  'bump.tree': [
    'A tree. It was here before you and it is not moving.',
    'You walked into a tree. The tree was fine.',
    'Trees do not give way. Try the other side.',
    'Campus trees have been here since before your Wi-Fi.',
  ],
  'bump.apj': [
    'That is the APJ block. Lectures are inside, not through.',
    'The APJ block has a door. You found the wall.',
  ],
  'bump.gargi': [
    'That is the Gargi block. Walk round, not through.',
    'The Gargi block has been standing a while. It will win.',
  ],
  'bump.hydrology': 'Go around Hydrology.',
  'bump.sac': 'The SAC entrance is closed.',
  'bump.tennis': 'The court fence stops you.',
  'bump.earth': 'Go around Earth Sciences.',
  'bump.mgcl': [
    "That's MGCL. The library doesn't have a back door.",
    'MGCL is silent. So is that wall.',
  ],
  'bump.thomason': [
    'The Main Building has stood here for ages. It is not moving for you.',
    'That is the Main Building. Go round, the clock is ticking.',
  ],

  // Said the moment the mess shuts. The run goes on: the canteen is open.
  closed: [
    'The mess just shut. The canteen is still open. Keep going.',
    'Mess doors closed. Canteen Maggi it is, if you get there.',
    'Too late for the mess. The canteen next door is still frying.',
  ],
  // Follows it. True whenever it's read out, even if a hit is read out first.
  canteenCloses: 'The canteen shuts {seconds} seconds after the mess.',
  // The canteen shut as well. Opens the news of the next run, or ends the run.
  hungry: 'The canteen shut. You went to bed hungry.',
  hungryMorning: 'The canteen shut. No breakfast today.',

  // The end of a run.
  outOfLives: 'Out of lives',
  reached: 'You reached day {day} with {score} points.',
  cgpa: 'CGPA: {cgpa}.',
  best: 'Best: {best}.',
  newBest: 'New best!',
  campus: 'Campus #{seed}.',
  campusDate: 'Date: {date}.',
  again: 'Run again',
  stopped: 'Paused',
  stoppedText: 'The mess clock is paused too.',
  resume: 'Resume',

  // The day banner, and the news of a new day.
  banner: 'Day {day}: {bhawan} mess',
  bannerNight: 'Day {day}: {bhawan} mess. {night}',
  sooner: 'From today the mess shuts after {seconds} seconds.',
  'night.rain': "It's raining.",
  'night.powercut': 'The power has gone.',
  'night.thomso': "It's Thomso night.",
  'night.fog': 'Fog has rolled in.',
  'night.storm': "There's a thunderstorm.",
  'night.morning': 'Breakfast run!',
  'joke.morning': [
    'Class is over. Now run.',
    'The prof finished early. Classic.',
    'You slept in class. Now eat.',
  ],
  'joke.storm': [
    'Your laundry is still on the roof.',
    'The umbrella is safe and dry in your room.',
    'The Wi-Fi went before the first drop.',
  ],

  // Words that float up from the student.
  rush: 'Rush x{mult}!',
  rushMax: 'x{mult} max',
  points: '+{points}',
  samosa: 'Samosa! +{points}',
  chai: 'Chai! More time',
  coffee: 'Cold coffee! Rush protected',
  chaiLate: 'Chai!',
  life: '+1 life',
  cardFound: 'ID!',
  cycleReturned: 'Cycle returned.',
  checkpoint: 'Checkpoint!',
  noId: 'No ID, no entry.',

  // Daily challenge results and clipboard feedback.
  dailyResult: 'Cross to the Mess · {date}\nDay {day} · {score} pts\n{meals}',
  'meal.mess': '🍛 Mess',
  'meal.canteen': '🍜 Canteen',
  'meal.hungry': '🌙 Hungry',
  noCrossings: 'No completed crossings.',
  copy: 'Copy result',
  copied: 'Copied',
  copyFailed: 'Copy failed. Copy manually.',

  // Shown until the first move of a run. The board has the keys after a restart.
  'start.click': 'Click the board, or Tab to it and press an arrow key, to start running',
  'start.keys': 'Press an arrow key to start running',
  'start.touch': 'Tap or swipe sideways',
  'start.demo': 'Demo ·',

  // Parts of campus, for screen readers, and landmarks, as on their signs.
  'place.mess': 'Mess',
  'place.lhc': 'LHC',
  'place.apj': 'APJ block',
  'place.gargi': 'Gargi block',
  'place.hydrology': 'Hydrology',
  'place.quake': 'Earthquake Engineering',
  'place.sac': 'SAC',
  'place.tennis': 'Tennis courts',
  'place.earth': 'Earth Sciences',
  'place.electrical': 'Electrical Engineering',
  'place.mgcl': 'MGCL',
  'place.thomason': 'Main Building',
  'place.road': 'Main road',
  'place.lbs': 'LBS ground',
  'place.gate': 'Bhawan gate',

  // The signs on the mess and its canteen, drawn in capitals.
  'sign.mess': '{bhawan} mess',
  'sign.closed': 'Closed',
  'sign.canteen': 'Canteen',

  // The chip that counts down to closing time.
  closes: 'Mess closes in {left}s',
  shut: 'Canteen closes in {left}s',

  // Said over dinner. Dishes go by the names in src/data/menus.js, which are
  // English already; other languages add 'menu.' and the name.
  'eat.mess': '{menu}!',
  'eat.canteen': '{menu} it is.',
  yum: 'yum!',

  // What the parts of the board are called, for screen readers.
  'label.board':
    'Night campus. Cross from the bottom to the mess at the top. Dodge traffic, joggers, dogs and monkeys. Go around buildings.',
  'label.time': 'Time',
  'label.pause': 'Pause',
  'label.mute': 'Mute sound',
  'label.unmute': 'Unmute sound',
  'label.score': 'Score',
  'label.lives': '{lives} lives left',

  // For screen readers only. Short, with the word that matters first.
  'say.countdown': 'Carrying on in {seconds} seconds.',
  'say.resume': 'Go! The game has carried on.',
  'say.ball': 'Ball!',
  'say.soon': '{seconds} seconds left.',
  'say.samosa': 'Samosa.',
  'say.chai': 'Chai.',
  'say.coffee': 'Cold coffee protects your rush.',
  'say.life': 'Extra life.',
  'say.points': '{points} points.',
  'say.seconds': '{seconds} more seconds.',
  'say.lives': '{lives} lives.',
  'say.mess': 'Mess reached. {dish}: {menu}.',
  'say.canteen': 'Canteen reached. {dish}: {menu}. Bill: {bill} points.',
  'say.cardLost': 'ID {dir}.',
  id: 'ID {mark}',
  'dir.up': '{n} up',
  'dir.left': '{n} left',
  'dir.right': '{n} right',
  'say.day': 'Day {day}. {bhawan} mess.',
  'say.closes': '{closesAt} seconds.',
  'say.closesSooner': 'Now only {closesAt} seconds.',
};

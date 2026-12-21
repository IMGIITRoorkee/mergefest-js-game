import { COUNTDOWN } from './config.js';
import { createGame, dinnerBonus } from './game.js';

// Player numbers match the labels on the two controls. Moves are collected
// until the next simulation tick; the order of the key events is irrelevant.
export function createRace(options) {
  return createGame(options, raceRules);
}

export function raceRules({
  state, students, start, restart, move, hold, emit, stopHold, stepStudent, eatSnack,
}) {
  const inputs = [null, null];
  const snacks = [];
  const finishers = [];
  let snackPriority = 0;
  state.students = students;
  state.result = null;

  function startRace() {
    if (state.mode !== 'ready') return;
    state.countdown = COUNTDOWN;
    start();
    emit('countdown', COUNTDOWN);
  }

  function clearInputs() {
    inputs.fill(null);
  }

  function rematch() {
    clearInputs();
    snackPriority = 0;
    state.result = null;
    restart(state.level.seed);
    startRace();
  }

  function queueMove(player, dc, dr) {
    const student = students[player - 1];
    if (!student || state.mode !== 'play' || state.paused || state.countdown > 0 || student.hurt > 0) {
      return 'rejected';
    }
    inputs[player - 1] = [dc, dr];
    return 'queued';
  }

  function holdDirection(player, dc, dr) {
    const student = students[player - 1];
    if (student) hold(student, dc, dr);
  }

  // A knockdown is resolved before landing. Only students who actually land
  // can claim the snack or finish this tick.
  function land(student, lane, { col, row }) {
    if (row === 0) {
      finishers.push(student);
      return true;
    }
    if (lane.snacks?.some((snack) => snack.col === col)) snacks.push({ student, lane, col, row });
    return false;
  }

  function awardSnacks() {
    const [first, second] = snacks;
    if (second && first.row === second.row && first.col === second.col) {
      const { student, lane, col, row } = snacks[snackPriority];
      eatSnack(student, lane, col, row);
      snackPriority = 1 - snackPriority;
      return;
    }
    for (const { student, lane, col, row } of snacks) eatSnack(student, lane, col, row);
  }

  function finishRace() {
    const finished = finishers.length > 0;
    if (!finished && students.every(({ lives }) => lives > 0)) return;

    const finalists = finished ? finishers : students.filter(({ lives }) => lives > 0);
    const result = {
      winner: finalists.length === 1 ? students.indexOf(finalists[0]) + 1 : null,
      reason: finished ? 'finish' : 'elimination',
      place: finished ? (state.level.closed ? 'canteen' : 'mess') : null,
      time: state.clock,
      scores: students.map(({ score }) => score),
    };
    state.mode = 'over';
    state.result = result;
    for (const student of students) {
      student.queued = null;
      stopHold(student);
    }
    emit('raceOver', result);
  }

  function step(dt) {
    if (state.mode !== 'play') return;
    snacks.length = 0;
    finishers.length = 0;
    for (const [index, input] of inputs.entries()) {
      if (input) move(students[index], ...input);
    }
    clearInputs();

    for (const student of students) stepStudent(student, dt);
    awardSnacks();
    for (const student of finishers) student.score += dinnerBonus(state);
    finishRace();
  }

  return { start: startRace, restart: rematch, move: queueMove, hold: holdDirection, clearInputs, land, step };
}

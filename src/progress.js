// This module is responsible for four operations.
    // isValidRun()	Validate checkpoint information
    // saveRun()	Save progress to browser storage
    // loadRun()	Retrieve previously saved progress
    // clearRun()	Delete saved progress

import { LIVES, ROWS } from './game/config.js';

export const RUN_KEY = 'cross-to-the-mess:run';
const RUN_VERSION = 1;
const MAX_AGE = 24 * 60 * 60 * 1000;



export function isValidRun(run) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) return false;

  if (run.version !== RUN_VERSION) return false;

  if (!Number.isSafeInteger(run.seed) || run.seed < 0 || run.seed > 0xffffffff)
    return false;

  if (!Number.isSafeInteger(run.day) || run.day < 1) return false;

  if (!Number.isSafeInteger(run.score) || run.score < 0) return false;

  if (!Number.isInteger(run.lives) || run.lives < 1 || run.lives > LIVES)
    return false;

  if (!Array.isArray(run.usedLifeRows)) return false;

  if (run.usedLifeRows.length > ROWS - 2) return false;

  for (const row of run.usedLifeRows) {
    if (!Number.isInteger(row) || row <= 0 || row >= ROWS - 1)
      return false;
  }

  if (new Set(run.usedLifeRows).size !== run.usedLifeRows.length)
    return false;

  if (typeof run.runId !== 'string' || !run.runId.trim()) return false;

  if (!Number.isSafeInteger(run.savedAt)) return false;

  const age = Date.now() - run.savedAt;

  if (age < 0 || age > MAX_AGE) return false;

  return true;
}

export function loadRun(seed = null) {
  try {
    const raw = localStorage.getItem(RUN_KEY);

    if (!raw) return null;

    const run = JSON.parse(raw);

    if (!isValidRun(run)) return null;

    if (seed !== null && run.seed !== seed) return null;

    return run;
  } catch {
    return null;
  }
}
export function saveRun(run, replace = false) {
  try {
    if (!replace) {
      const current = loadRun();

      if (!current || current.runId !== run.runId)
        return false;
    }

    const checkpoint = {
      ...run,
      version: RUN_VERSION,
      savedAt: Date.now()
    };

    if (!isValidRun(checkpoint)) return false;

    localStorage.setItem(RUN_KEY, JSON.stringify(checkpoint));

    return true;
  } catch {
    return false;
  }
}
export function clearRun(runId) {
  try {
    const current = loadRun();

    if (!current || current.runId !== runId)
      return false;

    localStorage.removeItem(RUN_KEY);

    return true;
  } catch {
    return false;
  }
}

/**
 * Check whether `runId` still owns the stored checkpoint.
 * Returns 'owned', 'lost', or 'unavailable'.
 */
export function checkRunOwnership(runId, seed = null) {
  let raw;
  try {
    raw = localStorage.getItem(RUN_KEY);
  } catch {
    return 'unavailable';
  }

  if (!raw) return 'lost';

  try {
    const run = JSON.parse(raw);
    if (!isValidRun(run)) return 'lost';
    if (seed !== null && run.seed !== seed) return 'lost';
    return run.runId === runId ? 'owned' : 'lost';
  } catch {
    return 'lost';
  }
}
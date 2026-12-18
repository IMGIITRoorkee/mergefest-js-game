// The best score, kept in localStorage so it lasts between visits.
// Every tab shares the same stored score, so a tab must not trust the copy it
// read when it loaded: another tab may have saved a higher one since.

export const BEST_KEY = 'cross-to-the-mess:best';

// `getStorage` returns localStorage. It is a function because in private mode,
// or with cookies off, even reading `localStorage` can throw.
export function loadBest(getStorage, fallback = 0) {
  try {
    const best = Math.floor(getStorage().getItem(BEST_KEY));
    return best > 0 && Number.isSafeInteger(best) ? best : 0;
  } catch {
    return fallback;
  }
}

// Called on a potential record and at game over, with the values worked out
// from what this tab knew. Reads the stored score again, keeps the higher of
// the two, and only writes when that beats what is stored, so a lower score
// never replaces a higher one, whichever tab finishes last.
export function settleBest(getStorage, best, newBest) {
  // A failed read gives us no safe lower bound for a write. In the final
  // comparisons null counts as zero, so a local record still counts this visit.
  const stored = loadBest(getStorage, null);
  // Only a successful write lets this run claim a tie at game over.
  let saved;
  if (stored !== null && best > stored) {
    try {
      getStorage().setItem(BEST_KEY, best);
      saved = best;
    } catch {
      // Private mode or storage turned off: the best score lasts this visit only.
    }
  }
  return { saved, best: Math.max(best, stored), newBest: newBest && best > stored };
}

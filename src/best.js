// The best score, kept in localStorage so it lasts between visits.
// Every tab shares the same stored score, so a tab must not trust the copy it
// read when it loaded: another tab may have saved a higher one since.

export const BEST_KEY = 'cross-to-the-mess:best';

// `getStorage` returns localStorage. It is a function because in private mode,
// or with cookies off, even reading `localStorage` can throw.
export function loadBest(getStorage) {
  try {
    const best = Math.floor(Number(getStorage().getItem(BEST_KEY)));
    return best > 0 ? best : 0;
  } catch {
    return 0;
  }
}

// Called when a run ends, with the `best` and `newBest` the game worked out
// from what this tab knew. Reads the stored score again, keeps the higher of
// the two, and only writes when that beats what is stored, so a lower score
// never replaces a higher one, whichever tab finishes last.
export function settleBest(getStorage, best, newBest) {
  const stored = loadBest(getStorage);
  if (best > stored) {
    try {
      getStorage().setItem(BEST_KEY, String(best));
    } catch {
      // Private mode or storage turned off: the best score lasts this visit only.
    }
  }
  return { best: Math.max(best, stored), newBest: newBest && best > stored };
}

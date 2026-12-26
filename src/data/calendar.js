// Inclusive IST date ranges, from IITR's holiday list and non-MBA academic
// calendars (see README). Keep the table current as new calendars are published.
// Put single-day festivals first in case they overlap an academic period.
const DATES = [
  ['diwali', '2026-11-08', '2026-11-08'],
  ['endsem', '2026-05-02', '2026-05-11'],
  ['endsem', '2026-11-13', '2026-11-24'],
  ['winter', '2026-12-05', '2027-01-06'],
  ['endsem', '2027-05-03', '2027-05-12'],
];

export function calendarNight(date) {
  return DATES.find(([, from, to]) => date >= from && date <= to)?.[0] ?? null;
}

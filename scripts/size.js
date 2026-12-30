// Fails the build if the game grows past its budget. A 404 page has to load fast.
// Each language is a file of its own, loaded only by those who play in it.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 35;
const LANG_BUDGET_KB = 6;
const SCENES_BUDGET_KB = 8;
const kb = (n) => (n / 1024).toFixed(1);

function check(file, budget) {
  const raw = readFileSync(file);
  const gzipped = gzipSync(raw, { level: 9 }).length;
  console.log(`${file}: ${kb(raw.length)} KB, ${kb(gzipped)} KB gzipped (budget ${budget} KB gzipped)`);
  if (gzipped <= budget * 1024) return;
  console.error('Over the size budget. Make it smaller before merging.');
  process.exitCode = 1;
}

check('dist/cross-to-the-mess.js', BUDGET_KB);
check('dist/demo.js', BUDGET_KB);
check('dist/scenes.js', SCENES_BUDGET_KB); // loaded once someone plays
check('dist/calendar.js', LANG_BUDGET_KB); // loaded only for special nights and the daily challenge
for (const file of readdirSync('dist/lang')) check(`dist/lang/${file}`, LANG_BUDGET_KB);

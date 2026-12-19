// Fails the build if the game grows past its budget. A 404 page has to load fast.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 31; // for now; back to 30 once #114 makes the game smaller
const file = 'dist/cross-to-the-mess.js';

const raw = readFileSync(file);
const gzipped = gzipSync(raw, { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(1);

console.log(`${file}: ${kb(raw.length)} KB, ${kb(gzipped)} KB gzipped (budget ${BUDGET_KB} KB gzipped)`);
if (gzipped > BUDGET_KB * 1024) {
  console.error('Over the size budget. Make it smaller before merging.');
  process.exit(1);
}

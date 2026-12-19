import { build } from 'esbuild';
import { minify } from 'terser';
import { mkdir, writeFile } from 'node:fs/promises';

// Only shorten internal fields accessed by name inside the bundle. Keep the
// game state, custom element, browser APIs and dynamic lookup keys intact.
const internalProperties = [
  // View, renderer, input and sound interfaces.
  'overlayButton', 'pauseButton', 'muteButton', 'keepOutRects', 'setKeepOut',
  'hideOverlay', 'showOverlay', 'hideToast', 'setMuted', 'isMuted', 'setPaused',
  'onMove', 'onHold', 'onPause', 'onEvent', 'teardown', 'seatY', 'tableY', 'dpr',
  'surface', 'holding', 'swiping', 'unlock', 'silence', 'hud', 'announce',
  'destroy', 'muted', 'handle', 'prompt', 'toast', 'count', 'resize',
  // Internal configuration and transient event results.
  'safeColumns', 'followDelay', 'accelerate', 'recover', 'brake', 'depart',
  'headway', 'odds', 'joins', 'pack', 'naps', 'most', 'later', 'range', 'food',
  'hands', 'landmarks', 'says', 'gap', 'interval', 'extra', 'earlyDays',
  'perSecond', 'closesIn', 'distance', 'index', 'vehicle', 'pass', 'newBest',
  'on', 'steps', 'sooner', 'early', 'title', 'left',
];

const bundle = await build({
  entryPoints: ['src/index.js'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  mangleProps: new RegExp(`^(?:${internalProperties.join('|')})$`),
  write: false,
});

// A second compression pass keeps the single-file game inside its gzip budget.
const result = await minify(bundle.outputFiles[0].text, {
  ecma: 2020,
  compress: { passes: 3, sequences: false },
  mangle: true,
});
await mkdir('dist', { recursive: true });
await writeFile('dist/cross-to-the-mess.js', result.code);

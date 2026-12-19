import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { minify } from 'terser';

const bundle = await build({
  entryPoints: ['src/index.js'],
  bundle: true,
  format: 'iife',
  target: 'es2020',
  write: false,
});

// Compress the production bundle to stay within the embedded game's size budget.
const { code } = await minify(bundle.outputFiles[0].text, {
  ecma: 2020,
  compress: { passes: 2 },
  format: { ascii_only: true },
});

await mkdir('dist', { recursive: true });
await writeFile('dist/cross-to-the-mess.js', code);

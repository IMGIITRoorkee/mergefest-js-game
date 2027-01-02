// After npm run build, run node test/csp/server.js and open both URLs.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const scripts = new Map([
  ['/check.js', readFileSync(new URL('./check.js', import.meta.url))],
  ['/cross-to-the-mess.js', readFileSync(new URL('../../dist/cross-to-the-mess.js', import.meta.url))],
  ['/runs.js', readFileSync(new URL('../../dist/runs.js', import.meta.url))],
  ['/practice.js', readFileSync(new URL('../../dist/practice.js', import.meta.url))],
  ['/demo.js', readFileSync(new URL('../../dist/demo.js', import.meta.url))],
  ['/replay.js', readFileSync(new URL('../../dist/replay.js', import.meta.url))],
  ['/scenes.js', readFileSync(new URL('../../dist/scenes.js', import.meta.url))],
  ['/lang/hi.js', readFileSync(new URL('../../dist/lang/hi.js', import.meta.url))],
]);

createServer((req, res) => {
  if (scripts.has(req.url)) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(scripts.get(req.url));
  }
  if (req.url !== '/strict' && req.url !== '/control') {
    res.writeHead(req.url === '/favicon.ico' ? 204 : 404);
    return res.end();
  }
  if (req.url === '/strict') res.setHeader('Content-Security-Policy', "default-src 'self'");
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Game style check</title>
<output>Checking…</output>
<script src="/check.js"></script>
<cross-to-the-mess seed="42" theme="blue"></cross-to-the-mess>
<cross-to-the-mess seed="42" theme="red" lang="hi"></cross-to-the-mess>
<script src="/cross-to-the-mess.js"></script>`);
}).listen(8048, '127.0.0.1', () => {
  console.log('Open http://127.0.0.1:8048/strict and http://127.0.0.1:8048/control');
});

/**
 * Self-test: proves the browser launches, renders, and can be driven, then
 * reports what the environment's network policy actually allows.
 *
 *   node browser/check.mjs
 */
import { createServer } from 'node:http';
import { findChromium, withBrowser } from './lib/browser.mjs';

const PROBES = ['https://registry.npmjs.org/playwright-core', 'https://example.com'];

const exe = findChromium();
console.log(`chromium:  ${exe ?? '(resolved by playwright)'}`);

// A real page served over HTTP — the same path a local dev server takes.
const server = createServer((_req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(`<!doctype html><title>check</title>
    <h1 id="out">idle</h1>
    <button onclick="out.textContent = 'clicked'">go</button>`);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const local = `http://127.0.0.1:${server.address().port}/`;

let failures = 0;
try {
  await withBrowser(async (page) => {
    await page.goto(local);
    await page.click('button');
    const text = await page.textContent('#out');
    const ok = text === 'clicked';
    if (!ok) failures++;
    console.log(`local:     ${ok ? 'ok' : `FAILED (got "${text}")`} — launch, render, click, read DOM`);

    console.log('network:');
    for (const url of PROBES) {
      const host = new URL(url).host;
      try {
        const res = await page.goto(url, { timeout: 20_000 });
        const status = res.status();
        console.log(`  ${status < 400 ? 'ok     ' : 'blocked'} ${host} (HTTP ${status})`);
      } catch (err) {
        const m = err.message;
        const why = m.includes('ERR_TUNNEL_CONNECTION_FAILED')
          ? 'denied by network policy'
          : m.includes('ERR_CERT_AUTHORITY_INVALID')
            ? 'proxy CA not trusted — run browser/setup.sh'
            : m.split('\n')[0];
        console.log(`  blocked ${host} (${why})`);
      }
    }
  });
} finally {
  server.close();
}

if (failures) process.exit(1);
console.log('\nBrowser control is working.');

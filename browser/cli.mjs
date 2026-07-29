#!/usr/bin/env node
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { withBrowser } from './lib/browser.mjs';

const USAGE = `browser — drive Chromium from the command line

  node browser/cli.mjs shot <url> [-o out/page.png] [--full]
  node browser/cli.mjs dump <url>              print the rendered text
  node browser/cli.mjs html <url>              print the rendered DOM
  node browser/cli.mjs pdf  <url> [-o out/page.pdf]
  node browser/cli.mjs eval <url> "<js>"       run JS in the page, print the result

Options:
  -o <path>      output file (default: browser/out/<host>.<ext>)
  --full         full-page screenshot
  --wait <sel>   wait for a selector before acting
  HEADED=1       run with a visible window (needs a display)
`;

const args = process.argv.slice(2);
const cmd = args.shift();
if (!cmd || cmd === '--help' || cmd === '-h') {
  console.log(USAGE);
  process.exit(cmd ? 0 : 1);
}

const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  return args.splice(i, 2)[1];
};
const bool = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return false;
  args.splice(i, 1);
  return true;
};

const out = flag('-o');
const waitFor = flag('--wait');
const fullPage = bool('--full');
const [url, script] = args;

if (!url) {
  console.error(USAGE);
  process.exit(1);
}

const defaultOut = (ext) => {
  let host = 'page';
  try {
    host = new URL(url).hostname.replace(/[^\w.-]/g, '_') || 'page';
  } catch {}
  return resolve('browser/out', `${host}.${ext}`);
};

const write = (path) => {
  mkdirSync(dirname(path), { recursive: true });
  return path;
};

try {
  await withBrowser(async (page) => {
    await page.goto(url, { waitUntil: 'load' });
    if (waitFor) await page.waitForSelector(waitFor);

    switch (cmd) {
      case 'shot': {
        const path = write(out ? resolve(out) : defaultOut('png'));
        await page.screenshot({ path, fullPage });
        console.error(`wrote ${path}`);
        break;
      }
      case 'pdf': {
        const path = write(out ? resolve(out) : defaultOut('pdf'));
        await page.pdf({ path, format: 'A4' });
        console.error(`wrote ${path}`);
        break;
      }
      case 'dump':
        console.log(await page.evaluate(() => document.body.innerText));
        break;
      case 'html':
        console.log(await page.content());
        break;
      case 'eval': {
        if (!script) throw new Error('eval needs a JS expression');
        const result = await page.evaluate(script);
        console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
        break;
      }
      default:
        throw new Error(`unknown command: ${cmd}`);
    }
  });
} catch (err) {
  const msg = err.message || String(err);
  console.error(msg.split('\n')[0]);
  if (msg.includes('ERR_TUNNEL_CONNECTION_FAILED')) {
    console.error(
      '\nThe egress proxy refused to tunnel to this host — it is not on this ' +
        "environment's network allowlist. This is a policy denial, not a bug; " +
        'widen the environment network policy to reach it.'
    );
  }
  if (msg.includes('ERR_CERT_AUTHORITY_INVALID')) {
    console.error('\nChromium does not trust the proxy CA yet. Run: browser/setup.sh');
  }
  process.exit(1);
}

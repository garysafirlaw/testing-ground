import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

/**
 * Locate the Chromium that ships with this environment.
 *
 * Claude Code remote containers pre-install browsers under
 * PLAYWRIGHT_BROWSERS_PATH (default /opt/pw-browsers) as revision-stamped
 * directories like `chromium-1194/chrome-linux/chrome`. The revision changes
 * between images, so resolve it at runtime rather than pinning it.
 */
export function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;

  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(root)) return undefined; // let playwright resolve it itself

  const candidates = readdirSync(root)
    .filter((d) => d.startsWith('chromium'))
    // prefer the full browser over headless_shell, then newest revision
    .sort((a, b) => {
      const shell = (n) => (n.includes('headless_shell') ? 1 : 0);
      return shell(a) - shell(b) || b.localeCompare(a, undefined, { numeric: true });
    })
    .map((d) => join(root, d, 'chrome-linux', 'chrome'))
    .filter(existsSync);

  return candidates[0];
}

/**
 * Launch a browser, hand it to `fn`, and always clean up afterwards.
 *
 *   await withBrowser(async (page) => {
 *     await page.goto('http://localhost:3000');
 *     return page.title();
 *   });
 *
 * Set HEADED=1 to watch it run (needs a display; useful on a local machine,
 * not in a remote container).
 */
export async function withBrowser(fn, { contextOptions = {}, launchOptions = {} } = {}) {
  const browser = await chromium.launch({
    executablePath: findChromium(),
    headless: process.env.HEADED !== '1',
    ...launchOptions,
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ...contextOptions,
  });
  context.setDefaultTimeout(Number(process.env.BROWSER_TIMEOUT_MS || 30_000));

  const page = await context.newPage();

  // Surface page-side errors instead of swallowing them — a task that fails
  // because the app threw is much easier to debug than a blank screenshot.
  page.on('pageerror', (err) => console.error('[page error]', err.message));
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() !== 'error') return;
    if (msg.location()?.url?.endsWith('/favicon.ico')) return; // not worth reporting
    console.error('[console]', text);
  });

  try {
    return await fn(page, { browser, context });
  } finally {
    await browser.close();
  }
}

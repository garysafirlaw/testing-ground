/**
 * Template for a browser task. Copy this file, edit the body, run it:
 *
 *   node browser/tasks/example.mjs
 *
 * `page` is a normal Playwright Page — the full API is available:
 * https://playwright.dev/docs/api/class-page
 */
import { withBrowser } from '../lib/browser.mjs';

await withBrowser(async (page) => {
  await page.goto('https://example.com');

  // Interact
  // await page.fill('#search', 'query');
  // await page.click('button[type=submit]');
  // await page.waitForSelector('.results');

  // Extract
  const heading = await page.textContent('h1');
  console.log('heading:', heading);

  // Capture
  await page.screenshot({ path: 'browser/out/example.png', fullPage: true });
});

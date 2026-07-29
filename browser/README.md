# Browser control

Drive the container's pre-installed Chromium from scripts, from the command
line, or from Claude Code directly via MCP.

## Quick start

```bash
browser/setup.sh          # installs deps + trusts the proxy CA, then self-tests
```

Expected output ends with `Browser control is working.`

## Command line

```bash
node browser/cli.mjs shot http://localhost:3000 --full     # screenshot
node browser/cli.mjs dump http://localhost:3000            # rendered text
node browser/cli.mjs html http://localhost:3000            # rendered DOM
node browser/cli.mjs pdf  http://localhost:3000            # print to PDF
node browser/cli.mjs eval http://localhost:3000 "document.title"
```

Flags: `-o <path>` output file, `--full` full-page shot, `--wait <selector>`
wait for an element first. Output defaults to `browser/out/`.

## Scripts

Copy `tasks/example.mjs` and edit it. `page` is an ordinary
[Playwright Page](https://playwright.dev/docs/api/class-page), so the whole
API is available — clicking, typing, file uploads, network interception,
`waitForResponse`, video capture, device emulation.

```js
import { withBrowser } from '../lib/browser.mjs';

await withBrowser(async (page) => {
  await page.goto('http://localhost:3000/login');
  await page.fill('#email', 'me@example.com');
  await page.click('button[type=submit]');
  await page.waitForURL('**/dashboard');
  await page.screenshot({ path: 'browser/out/dashboard.png' });
});
```

`withBrowser` always closes the browser, forwards page errors and console
errors to stderr, and resolves the Chromium binary for you.

Environment knobs: `HEADED=1` (visible window, needs a display),
`BROWSER_TIMEOUT_MS`, `CHROMIUM_PATH`.

## MCP: giving Claude Code native browser tools

`.mcp.json` in the repo root registers the
[Playwright MCP server](https://github.com/microsoft/playwright-mcp) via
`browser/mcp-playwright.sh`. Once approved, Claude Code gets 24 first-class
tools — `browser_navigate`, `browser_click`, `browser_snapshot`,
`browser_fill_form`, `browser_evaluate`, and so on — instead of writing a
script for every interaction.

Project-scoped MCP servers need approval: start a session in this repo and
accept the prompt, or run `claude mcp list` to check status. Verified working
here against a local page.

Use the MCP tools for exploratory, step-by-step work ("log in and tell me what
the dashboard shows"). Use the scripts for anything repeatable.

## Two things that bite in this environment

**Chromium has its own trust store.** Outbound HTTPS is re-terminated by the
session's egress proxy, so its CA has to be trusted. Chromium on Linux reads
`~/.pki/nssdb` and ignores `/etc/ssl/certs`, so the system trust store that
`curl`, `git`, and `npm` use is not enough — without the NSS import in
`setup.sh` every navigation fails with `ERR_CERT_AUTHORITY_INVALID`.

**The network policy is an allowlist.** As of this writing, package registries
(npm, PyPI) resolve, but general web hosts do not:
`example.com` and friends come back as `ERR_TUNNEL_CONNECTION_FAILED`, and
`github.com` returns HTTP 403 from the gateway. That is an organization egress
policy, not something the harness can route around — widen the environment's
network policy if you need public sites. `localhost` bypasses the proxy
entirely, so local dev servers always work.

Run `node browser/check.mjs` to see the current picture.

## Version pinning

`playwright-core` is pinned to `1.56.0` because that release targets Chromium
revision `1194`, which is what this image ships in `/opt/pw-browsers`. If the
image's browser revision changes, find the matching release and re-pin:

```bash
npm pack playwright-core@<version> && tar -xzOf playwright-core-*.tgz package/browsers.json | grep -A2 '"chromium"'
```

Nothing downloads a browser at install time — `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`
is set in the image, and both the harness and the MCP launcher point at the
pre-installed binary.

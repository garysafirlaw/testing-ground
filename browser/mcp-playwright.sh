#!/usr/bin/env bash
# Launcher for the Playwright MCP server, used by .mcp.json.
#
# Resolves the container's pre-installed Chromium at runtime (the revision
# directory changes between images) and hands it to @playwright/mcp so the
# server never tries to download a browser of its own.
set -euo pipefail

exe="${CHROMIUM_PATH:-}"
if [ -z "$exe" ]; then
  root="${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}"
  for d in "$root"/chromium-*; do
    if [ -x "$d/chrome-linux/chrome" ]; then exe="$d/chrome-linux/chrome"; break; fi
  done
fi

args=(--browser chromium --isolated --output-dir "${TMPDIR:-/tmp}/playwright-mcp")
[ -n "$exe" ] && args+=(--executable-path "$exe")
[ "${HEADED:-0}" = "1" ] || args+=(--headless)

exec npx -y @playwright/mcp@latest "${args[@]}" "$@"

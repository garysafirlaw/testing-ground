#!/usr/bin/env bash
# Prepare this container to drive a browser. Safe to re-run.
#
#   1. install playwright-core (the browser binary is already in the image)
#   2. teach Chromium to trust the egress proxy's CA
#   3. prove it works
set -euo pipefail

cd "$(dirname "$0")"

echo "==> installing node dependencies"
npm install --no-audit --no-fund

# ---------------------------------------------------------------------------
# Chromium trust store
#
# Outbound HTTPS is re-terminated by the session's egress proxy, so Chromium
# must trust that proxy's CA. Chromium on Linux reads its own NSS database at
# ~/.pki/nssdb and ignores /etc/ssl/certs, so the system trust store the rest
# of the toolchain uses is not enough — without this step every navigation
# fails with ERR_CERT_AUTHORITY_INVALID.
# ---------------------------------------------------------------------------
CA_DIRS=(/root/.ccr /usr/local/share/ca-certificates)
have_cas=false
for d in "${CA_DIRS[@]}"; do
  [ -d "$d" ] && compgen -G "$d/*.crt" >/dev/null && have_cas=true
done

if [ "$have_cas" = false ]; then
  echo "==> no proxy CAs found; skipping trust setup (direct network assumed)"
else
  if ! command -v certutil >/dev/null 2>&1; then
    echo "==> installing certutil (libnss3-tools)"
    if ! (apt-get update -qq && apt-get install -y -qq libnss3-tools) >/dev/null 2>&1; then
      echo "!! could not install libnss3-tools; HTTPS in the browser may fail" >&2
    fi
  fi

  if command -v certutil >/dev/null 2>&1; then
    DB="sql:${HOME}/.pki/nssdb"
    mkdir -p "${HOME}/.pki/nssdb"
    [ -f "${HOME}/.pki/nssdb/cert9.db" ] || certutil -N -d "$DB" --empty-password

    echo "==> trusting proxy CAs"
    for d in "${CA_DIRS[@]}"; do
      [ -d "$d" ] || continue
      for f in "$d"/*.crt; do
        [ -e "$f" ] || continue
        # ca-bundle.crt is the concatenated system bundle; the individual
        # proxy/gateway certs alongside it are what we actually need.
        [ "$(basename "$f")" = "ca-bundle.crt" ] && continue
        name="ccr-$(basename "$f" .crt)"
        certutil -D -d "$DB" -n "$name" >/dev/null 2>&1 || true
        certutil -A -d "$DB" -n "$name" -t "C,," -i "$f" && echo "    + $name"
      done
    done
  fi
fi

echo "==> verifying"
node check.mjs

#!/usr/bin/env bash
# Pre-push secret scan: tracked files + full git history. Values are read from the environment and never printed.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
fail=0
check() { # $1 label, $2 literal
  [ -z "${2:-}" ] && return
  if git grep -qF -- "$2" $(git rev-list --all) -- 2>/dev/null || git grep -qF -- "$2" 2>/dev/null || git diff --cached | grep -qF -- "$2"; then
    echo "SECRET FOUND: $1"; fail=1
  fi
}
check COINGECKO_API_KEY "${COINGECKO_API_KEY:-}"
check HELIUS_API_KEY "${HELIUS_API_KEY:-}"
check GR_INGEST_SECRET "${GR_INGEST_SECRET:-}"
check POD_INGEST_SECRET "${POD_INGEST_SECRET:-}"
# 64-number JSON arrays (solana keypairs) and PEM private keys
if git grep -qE '\[\s*([0-9]{1,3}\s*,\s*){63}[0-9]{1,3}\s*\]' $(git rev-list --all) -- 2>/dev/null || git grep -qE '\[\s*([0-9]{1,3}\s*,\s*){63}[0-9]{1,3}\s*\]' 2>/dev/null; then echo "KEYPAIR ARRAY FOUND"; fail=1; fi
if git grep -q "BEGIN PRIV""ATE" $(git rev-list --all) -- ':!scripts/secret-scan.sh' 2>/dev/null || git grep -q "BEGIN PRIV""ATE" -- ':!scripts/secret-scan.sh' 2>/dev/null; then echo "PRIVATE KEY FOUND"; fail=1; fi
[ $fail = 0 ] && echo "secret scan: clean"
exit $fail

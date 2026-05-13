#!/usr/bin/env bash
# Validates that all *required* env vars (those with empty values in .env.example)
# are set in the package's .env file.
# Usage: bash scripts/check-env.sh   OR   pnpm check-env
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FAILED=0

check_package() {
  local pkg="$1"
  local dir="$ROOT/packages/$pkg"
  local example="$dir/.env.example"
  local env="$dir/.env"

  # Skip packages with no .env.example
  [ -f "$example" ] || return 0

  # Missing .env entirely
  if [ ! -f "$env" ]; then
    echo "⚠️  $pkg: .env missing — copy from .env.example:"
    echo "   cp packages/$pkg/.env.example packages/$pkg/.env"
    FAILED=1
    return
  fi

  local pkg_ok=1
  while IFS= read -r line; do
    # Skip comments and blank lines
    [[ "$line" =~ ^[[:space:]]*# ]] && continue
    [[ -z "${line// /}" ]] && continue

    key="${line%%=*}"
    value="${line#*=}"

    # Only check vars with no default (empty value in .env.example)
    [ -z "$key" ] && continue
    [ -n "$value" ] && continue  # has a default — skip

    # Check if key is present and non-empty in .env
    if ! grep -qE "^${key}=.+" "$env" 2>/dev/null; then
      echo "⚠️  $pkg: $key is required but missing or empty in packages/$pkg/.env"
      pkg_ok=0
      FAILED=1
    fi
  done < "$example"

  [ "$pkg_ok" -eq 1 ] && echo "✅ $pkg: .env OK"
}

echo "=== Checking .env files ==="
check_package "contracts"
check_package "backend"
check_package "indexer"

if [ "$FAILED" -ne 0 ]; then
  echo ""
  echo "❌ Required env vars are missing. See above."
  echo "   Run 'pnpm deploy:local' to set TOKEN_ADDRESS automatically."
  exit 1
else
  echo ""
  echo "✅ All required env vars are set."
fi

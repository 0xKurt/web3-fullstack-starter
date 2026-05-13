#!/usr/bin/env bash
# One-shot local dev startup:
#   1. Kill stale dev processes from a previous run
#   2. Start Anvil (background, idempotent)
#   3. Deploy MockToken → writes TOKEN_ADDRESS to .env files
#   4. Sync ABIs + rebuild shared
#   5. Run envio codegen (prevents hash-mismatch SIGTERM on indexer start)
#   6. Start backend → wait → frontend → indexer (parallel)
#
# Requires: anvil, forge, node, pnpm, docker (optional — for indexer)
# Usage: pnpm dev:local
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RPC_URL="${RPC_URL:-http://127.0.0.1:8545}"
PRIVATE_KEY="${PRIVATE_KEY:-0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80}"

echo "=== Web3 MVP — local dev ==="

# ── 0a. Install Foundry deps if needed ─────────────────────────────────────────
if [ ! -d "$ROOT/packages/contracts/lib/openzeppelin-contracts" ]; then
  echo "▶  OpenZeppelin not found — running forge install..."
  cd "$ROOT/packages/contracts"
  git init -q 2>/dev/null || true
  forge install OpenZeppelin/openzeppelin-contracts
  cd "$ROOT"
fi

# ── 0b. Bootstrap .env files from examples if missing ─────────────────────────
for pkg in contracts backend indexer; do
  envfile="$ROOT/packages/$pkg/.env"
  example="$ROOT/packages/$pkg/.env.example"
  if [ -f "$example" ] && [ ! -f "$envfile" ]; then
    cp "$example" "$envfile"
    echo "📋 Created packages/$pkg/.env from .env.example"
  fi
done

# ── 1. Kill stale dev processes from a previous run ───────────────────────────
# Only kills this project's dev processes — does not touch Anvil or Docker.
echo "▶  Stopping any stale dev processes..."
pkill -9 -f "tsx watch" 2>/dev/null || true
pkill -9 -f "vite"      2>/dev/null || true
pkill -9 -f "envio dev" 2>/dev/null || true
for port in 3001 5173 8080; do
  pids=$(lsof -ti ":$port" 2>/dev/null || true)
  [ -n "$pids" ] && echo "$pids" | xargs kill -9 2>/dev/null || true
done
sleep 0.5

# ── 2. Start Anvil ─────────────────────────────────────────────────────────────
if curl -sf --max-time 3 -X POST "$RPC_URL" -H "Content-Type: application/json" \
    -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' > /dev/null 2>&1; then
  echo "✅ Anvil already running at $RPC_URL"
else
  echo "▶  Starting Anvil..."
  anvil --chain-id 31337 --block-time 2 > /tmp/anvil.log 2>&1 &
  ANVIL_PID=$!
  echo "   PID $ANVIL_PID — logs: /tmp/anvil.log"

  for i in $(seq 1 20); do
    sleep 0.5
    if curl -sf --max-time 3 -X POST "$RPC_URL" -H "Content-Type: application/json" \
        -d '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' > /dev/null 2>&1; then
      echo "✅ Anvil ready"
      break
    fi
    if [ "$i" -eq 20 ]; then
      echo "❌ Anvil did not start in time"; exit 1
    fi
  done
fi

# ── 3. Deploy contracts ────────────────────────────────────────────────────────
echo "▶  Deploying contracts..."
bash "$ROOT/scripts/deploy-local.sh"

# ── 4. Validate env after deploy ──────────────────────────────────────────────
bash "$ROOT/scripts/check-env.sh"

# ── 5. Run envio codegen ──────────────────────────────────────────────────────
# deploy-local.sh writes new addresses into indexer/.env and config.yaml, changing
# their hash. If envio detects a hash mismatch at startup it SIGTERMs itself to
# force a restart — running codegen here syncs persisted_state so envio starts clean.
if [ -f "$ROOT/packages/indexer/package.json" ]; then
  echo "▶  Syncing indexer codegen..."
  pnpm --filter indexer codegen
fi

# envio's Rust binary hardcodes localhost:8080 for its liveness check — never set
# HASURA_EXTERNAL_PORT to anything other than 8080 or envio waits forever.
export HASURA_EXTERNAL_PORT="${HASURA_EXTERNAL_PORT:-8080}"
mkdir -p "$ROOT/packages/indexer/generated"
cat > "$ROOT/packages/indexer/generated/.env" <<EOF
HASURA_EXTERNAL_PORT=${HASURA_EXTERNAL_PORT}
HASURA_GRAPHQL_ADMIN_SECRET=${HASURA_GRAPHQL_ADMIN_SECRET:-testing}
EOF

# ── 6. Start services ─────────────────────────────────────────────────────────
echo ""
echo "▶  Starting backend (3001), frontend (5173), indexer (Envio / Hasura 8080)..."
echo ""

pnpm --filter backend dev &

echo "   Waiting for backend..."
for i in $(seq 1 30); do
  sleep 0.5
  if curl -sf --max-time 3 http://localhost:3001/health > /dev/null 2>&1; then
    echo "✅ Backend ready"
    break
  fi
  if [ "$i" -eq 30 ]; then
    echo "⚠️  Backend slow to start — launching frontend and indexer anyway"
  fi
done

pnpm --filter frontend dev &

if docker info >/dev/null 2>&1; then
  pnpm --filter indexer dev &
else
  echo "⚠️  Docker not running — indexer skipped (start Docker then: pnpm --filter indexer dev)"
fi

# Trap INT and TERM (not EXIT — set -e would trigger cleanup on any failed
# subcommand exit, killing the group unexpectedly).
cleanup() {
  echo ""
  echo "▶  Stopping all services..."
  kill -- -$$ 2>/dev/null || true
}
trap cleanup INT TERM

echo "✅ Press Ctrl+C to stop all services."
set +e
wait
set -e

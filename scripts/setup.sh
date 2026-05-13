#!/usr/bin/env bash
set -euo pipefail
echo "=== Web3 MVP Setup ==="

command -v node  >/dev/null || { echo "❌ Node.js >=20 required"; exit 1; }
command -v pnpm  >/dev/null || { echo "❌ pnpm required: npm i -g pnpm"; exit 1; }
command -v forge >/dev/null || { echo "❌ Foundry required: curl -L https://foundry.paradigm.xyz | bash && foundryup"; exit 1; }
command -v docker >/dev/null || echo "⚠️  Docker not found — ENVIO indexer won't start"

echo "✅ Prerequisites OK"
pnpm install
pnpm --filter contracts build
pnpm --filter contracts test
pnpm --filter contracts sync-abis
pnpm --filter '@web3-fullstack-starter/shared' build
pnpm --filter backend build
pnpm --filter frontend build

for pkg in contracts frontend backend indexer; do
  [ -f "packages/$pkg/.env.example" ] && [ ! -f "packages/$pkg/.env" ] && \
    cp "packages/$pkg/.env.example" "packages/$pkg/.env" && \
    echo "📄 Created packages/$pkg/.env"
done

echo ""
echo "✅ Setup complete!"
echo "  1. pnpm chain           — start Anvil"
echo "  2. pnpm deploy:local    — deploy MockToken"
echo "  3. pnpm --filter backend dev"
echo "  4. pnpm --filter frontend dev"
echo "  5. pnpm --filter indexer dev  (requires Docker)"

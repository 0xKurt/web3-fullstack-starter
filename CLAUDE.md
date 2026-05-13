# CLAUDE.md — Web3 MVP Monorepo

This file is automatically loaded by Claude Code. Read it fully before doing anything.

## What this repo is

A full-stack Web3 MVP monorepo. Every package is wired together and shares types/ABIs through `packages/shared`. The demo contract (`MockToken.sol`) is a standard ERC20 built with OpenZeppelin — it proves the full stack works end-to-end.

## Package map

```
web3-fullstack-starter/
├── packages/
│   ├── contracts/     Foundry — all Solidity, tests, deploy scripts
│   ├── frontend/      React 18 + Vite + RainbowKit + Wagmi v2
│   ├── backend/       Express + TypeScript + viem (Node.js)
│   ├── indexer/       ENVIO HyperIndex — event indexer
│   └── shared/        ABIs (auto-synced) + addresses + chain config
├── docs/
│   └── skills/        Per-technology SKILL.md files ← READ THESE
├── scripts/           dev.sh, setup.sh, deploy-local.sh, check-env.sh
├── CLAUDE.md          ← you are here
├── turbo.json
└── pnpm-workspace.yaml
```

## Skills — read before touching a technology

Each technology has a `SKILL.md` with patterns, gotchas, and doc links.
**If you are about to write code for a technology, read its SKILL.md first.**

| Technology | Skill file |
|---|---|
| This monorepo | `docs/skills/web3-monorepo/SKILL.md` |
| Foundry / Solidity | `docs/skills/foundry/SKILL.md` |
| viem (frontend + backend) | `docs/skills/viem/SKILL.md` |
| RainbowKit + Wagmi v2 | `docs/skills/rainbowkit/SKILL.md` |
| ENVIO HyperIndex | `docs/skills/envio/SKILL.md` |
| Turborepo + pnpm | `docs/skills/turborepo/SKILL.md` |

## Non-negotiable rules

1. **Never edit `packages/shared/src/abis/*.json` by hand.** They are generated.
   Correct flow: edit Solidity → `forge build` → `pnpm sync-abis` → rebuild shared.

2. **Always use viem** — not ethers.js, not web3.js. Frontend and backend both use viem.
   The only exception is Foundry scripts (which are Solidity).

3. **Never hardcode contract addresses.** Use `getAddress()` from `@web3-fullstack-starter/shared`.

4. **TypeScript `strict: true` is enforced.** All code must compile with zero errors.
   Warnings are acceptable; errors block CI and must be fixed before marking a task done.

5. **After changing any `.sol` file, always run in this order:**
   ```bash
   forge build            # in packages/contracts
   forge test -vvv        # must pass
   pnpm sync-abis         # in packages/contracts
   pnpm --filter '@web3-fullstack-starter/shared' build
   ```

6. **After re-deploying to Anvil**, `packages/shared/src/addresses.ts` changes.
   The deploy script (`scripts/deploy-local.sh`) handles this automatically.
   If you deploy manually, update addresses.ts and rebuild shared.

7. **Environment variables live in `packages/<name>/.env`.**
   Templates are `.env.example`. Never commit `.env`.

## Chain IDs

| Network | Chain ID | Default RPC |
|---|---|---|
| Anvil local | 31337 | `http://127.0.0.1:8545` |
| Sepolia | 11155111 | set in `.env` |
| Mainnet | 1 | set in `.env` |

## When you don't know something

1. Read the relevant `SKILL.md` in `docs/skills/`.
2. Check the official docs link at the top of that SKILL.md.
3. Use web search with the exact version from `package.json` (e.g. "viem 2.x readContract").
4. Do not guess at API shapes — viem and Wagmi v2 have significant breaking changes from v1.

## Local dev stack startup order

```bash
# One shot (Anvil + deploy + backend + frontend):
pnpm dev:local

# Or manually:
# 1. Anvil
anvil --chain-id 31337 --block-time 2

# 2. Deploy MockToken (seeds accounts 0 & 1 with 10k MOCK)
pnpm deploy:local

# 3. Backend (new terminal)
pnpm --filter backend dev

# 4. Frontend (new terminal)
pnpm --filter frontend dev

# 5. Indexer — requires Docker (new terminal)
pnpm --filter indexer dev
```

## Common failure modes

| Symptom | Cause | Fix |
|---|---|---|
| Frontend shows stale ABI | Forgot sync-abis after contract change | `pnpm sync-abis && pnpm --filter shared build` |
| Backend 500 on faucet | `PRIVATE_KEY` not set | Add to `packages/backend/.env` (use user-signed faucet from frontend instead) |
| viem `ContractFunctionRevertedError` | Transaction reverted | Read `error.data` — it contains the custom error selector |
| ENVIO not indexing | Docker not running | Start Docker Desktop |
| `Module not found: @web3-fullstack-starter/shared` | Shared not built | `pnpm --filter '@web3-fullstack-starter/shared' build` |
| Wagmi hooks return `undefined` | Wrong chain connected in wallet | Switch MetaMask to chain 31337 |
| `forge test` fails | Missing lib deps | `cd packages/contracts && forge install` |
| Faucet reverts with `FaucetCooldown` | Called within 1h cooldown window | Wait 1 hour or test on a fresh address |

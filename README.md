# Web3 Full-Stack Starter

A production-quality monorepo for building Web3 full-stack MVPs. Ships with a working end-to-end ERC20 demo (`MockToken`) wired through every layer of the stack.

## Stack

| Package | Technology |
|---|---|
| `packages/contracts` | Foundry — Solidity + OpenZeppelin ERC20 |
| `packages/frontend` | React 18 + Vite + RainbowKit + Wagmi v2 + viem |
| `packages/backend` | Express + TypeScript + viem |
| `packages/indexer` | ENVIO HyperIndex |
| `packages/shared` | TypeScript — ABIs, addresses, chain config, shared types |

**Blockchain library:** viem everywhere. No ethers.js.

**Architecture:** Frontend → Backend → Indexer + Chain

---

## Prerequisites

| Tool | Install |
|---|---|
| Node ≥ 20 | https://nodejs.org |
| pnpm ≥ 9 | `npm i -g pnpm` |
| Foundry (forge, anvil, cast) | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` |
| Docker Desktop (indexer only) | https://www.docker.com/products/docker-desktop |

---

## Quick start — one command

```bash
pnpm install
pnpm dev:local
```

This starts Anvil, deploys MockToken (seeds 10 000 MOCK to Anvil accounts 0 & 1), then starts the backend and frontend.

Frontend: http://localhost:5173
Backend API: http://localhost:3001

**To also start the indexer** (requires Docker):
```bash
pnpm --filter indexer dev
```

---

## Manual startup (step by step)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Copy environment templates

```bash
cp packages/contracts/.env.example packages/contracts/.env
cp packages/backend/.env.example packages/backend/.env
cp packages/indexer/.env.example packages/indexer/.env
```

### 3. Start Anvil

```bash
anvil --chain-id 31337 --block-time 2
```

### 4. Deploy MockToken

```bash
pnpm deploy:local
```

This:
- Deploys `MockToken.sol` to Anvil
- Mints 10 000 MOCK to Anvil accounts 0 and 1
- Updates `packages/shared/src/addresses.ts`
- Rebuilds the shared package
- Updates `packages/backend/.env` and `packages/indexer/.env` with `TOKEN_ADDRESS`

### 5. Start backend

```bash
pnpm --filter backend dev
```

API at `http://localhost:3001`

### 6. Start frontend

```bash
pnpm --filter frontend dev
```

UI at `http://localhost:5173`. Connect MetaMask to chain ID 31337 (`http://127.0.0.1:8545`).

### 7. Start indexer (optional — requires Docker)

```bash
# First time only — generates TypeScript types from schema + builds ReScript
pnpm --filter indexer codegen

# Start the indexer (Docker must be running)
pnpm --filter indexer dev
```

GraphQL playground at `http://localhost:8080`

---

## Wallet setup

MetaMask test accounts for chain 31337:

| Account | Address | Private key |
|---|---|---|
| 0 | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80` |
| 1 | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` |

Both accounts are pre-seeded with 10 000 MOCK and 10 000 ETH by Anvil + deploy script.

---

## Backend API

Base URL: `http://localhost:3001`

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Chain + contract info |
| `GET` | `/api/token` | Token metadata (name, symbol, decimals, totalSupply) |
| `GET` | `/api/token/balance/:address` | Balance of an address |
| `POST` | `/api/token/faucet` | Server-side faucet (requires `PRIVATE_KEY` in backend .env) |
| `GET` | `/api/token/transfers` | Transfer event history (from indexer) |

---

## Running tests

### Contract tests (Foundry)

```bash
cd packages/contracts
forge test -vvv
```

17 tests for `MockToken.sol` — unit + fuzz.

### Backend unit tests (Vitest)

```bash
pnpm --filter backend test
```

### Full build check

```bash
pnpm --filter '@web3-fullstack-starter/shared' build
pnpm --filter backend build
pnpm --filter frontend build
```

---

## Project structure

```
web3-fullstack-starter/
├── packages/
│   ├── contracts/          Foundry — MockToken.sol (ERC20 + faucet)
│   │   ├── src/            MockToken.sol
│   │   ├── test/           MockToken.t.sol (17 tests)
│   │   └── script/         Deploy.s.sol
│   ├── frontend/           React UI
│   │   └── src/
│   │       ├── hooks/      useToken.ts — Wagmi v2 hooks
│   │       ├── components/ TokenCard.tsx
│   │       └── config/     wagmi.ts — RainbowKit + Wagmi setup
│   ├── backend/            Express REST API
│   │   └── src/
│   │       ├── routes/     token.ts — GET/POST endpoints + transfers
│   │       ├── chain.ts    viem publicClient + walletClient
│   │       └── config.ts   typed env config
│   ├── indexer/            ENVIO HyperIndex event indexer
│   │   ├── config.yaml     Contract + network config
│   │   ├── schema.graphql  Transfer + TokenHolder entities
│   │   └── src/EventHandlers.ts
│   └── shared/             Shared types + ABIs
│       └── src/
│           ├── abis/       MockToken.json (auto-synced)
│           ├── addresses.ts LOCAL_ADDRESSES, getAddress()
│           ├── types.ts    TokenInfoResponse, TransferEventResponse, …
│           └── chains.ts   localChain, sepoliaChain
├── scripts/
│   ├── dev.sh              One-shot dev startup
│   └── deploy-local.sh     Deploy + update addresses + rebuild shared
├── docs/skills/            Per-technology reference guides for Claude
└── CLAUDE.md               AI assistant instructions
```

---

## Adding a new contract

1. Write `packages/contracts/src/MyContract.sol`
2. Write `packages/contracts/test/MyContract.t.sol`
3. Add `'MyContract'` to `CONTRACTS` in `packages/contracts/scripts/sync-abis.js`
4. Run ABI sync:

```bash
cd packages/contracts
forge build && forge test -vvv
node scripts/sync-abis.js
pnpm --filter '@web3-fullstack-starter/shared' build
```

5. Export ABI from `packages/shared/src/index.ts`
6. Update `packages/shared/src/addresses.ts` after deploy
7. Add backend route in `packages/backend/src/routes/`
8. Add frontend hook in `packages/frontend/src/hooks/`
9. Update indexer `config.yaml`, `schema.graphql`, `EventHandlers.ts` → run `envio codegen`

---

## Chain IDs

| Network | Chain ID | RPC |
|---|---|---|
| Anvil local | 31337 | `http://127.0.0.1:8545` |
| Sepolia | 11155111 | Set `SEPOLIA_RPC_URL` in `.env` |

---

## Environment variables

**`packages/backend/.env`**
```
TOKEN_ADDRESS=<set by deploy-local.sh>
PORT=3001
RPC_URL=http://127.0.0.1:8545
CHAIN_ID=31337
INDEXER_URL=http://localhost:8080
# PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

**`packages/indexer/.env`**
```
TOKEN_ADDRESS=<set by deploy-local.sh>
```

> The Anvil default private key is the well-known test key — safe for local dev only. Never use on mainnet.

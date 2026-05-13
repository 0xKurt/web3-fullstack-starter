---
name: web3-monorepo
description: Cross-package conventions, ABI sync pipeline, adding contracts and chains.
docs:
  - https://pnpm.io/workspaces
  - https://turbo.build/repo/docs
---

# Web3 Monorepo — Best Practices

## Reference docs
- pnpm workspaces: https://pnpm.io/workspaces
- Turborepo: https://turbo.build/repo/docs
- Foundry: https://book.getfoundry.sh
- viem: https://viem.sh/docs/introduction
- Wagmi v2: https://wagmi.sh/react/getting-started
- RainbowKit: https://www.rainbowkit.com/docs/introduction
- ENVIO: https://docs.envio.dev/docs/HyperIndex/overview

## ABI sync pipeline

Any change to a .sol file requires this sequence:
```bash
forge build                                              # in packages/contracts
forge test -vvv                                          # must pass
node scripts/sync-abis.js                               # in packages/contracts
cd ../shared && pnpm build
```

Or from root:
```bash
pnpm --filter contracts build && \
pnpm --filter contracts sync-abis && \
pnpm --filter '@web3-fullstack-starter/shared' build
```

## Adding a new contract (full checklist)

1. `packages/contracts/src/MyContract.sol` — write with events + custom errors
2. `packages/contracts/test/MyContract.t.sol` — full coverage including reverts + fuzz
3. `packages/contracts/script/Deploy.s.sol` — update or add a deploy entry
4. Add `'MyContract'` to `CONTRACTS` in `packages/contracts/scripts/sync-abis.js`
5. Export ABI from `packages/shared/src/index.ts`
6. Add address to `packages/shared/src/addresses.ts`
7. Run ABI sync pipeline
8. `bash scripts/deploy-local.sh` — updates addresses.ts automatically
9. Add backend route in `packages/backend/src/routes/`
10. Add frontend hook in `packages/frontend/src/hooks/`
11. Update indexer `config.yaml`, `schema.graphql`, `EventHandlers.ts` → run `envio codegen`

## Importing from shared

```typescript
import { getAddress, LOCAL_ADDRESSES, MockTokenABI, localChain } from '@web3-fullstack-starter/shared';

const addr = getAddress('MockToken', 'local'); // `0x${string}`
```

## Environment variable pattern

Never use process.env directly in app code. Always go through a typed config.ts:
```typescript
export const config = {
  tokenAddress: (process.env.TOKEN_ADDRESS ?? DEFAULT_ADDR) as `0x${string}`,
  rpcUrl: process.env.RPC_URL ?? 'http://127.0.0.1:8545',
} as const;
```

## Safe local vs. mainnet deploy

The deploy script seeds Anvil test accounts 0 and 1 using hardcoded addresses that are only valid on local Anvil. This is controlled by a constant in `Deploy.s.sol` — not an env var — so it can never accidentally run on mainnet without a code change.

For mainnet deploys, write a separate deploy script that does NOT call mint() with hardcoded addresses.

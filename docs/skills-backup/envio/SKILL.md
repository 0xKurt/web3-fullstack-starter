---
name: envio-hyperindex
description: >
  ENVIO HyperIndex event indexer. config.yaml, schema.graphql, event handlers,
  custom RPC setup for Anvil, GraphQL queries, Docker requirement.
docs:
  - https://docs.envio.dev/docs/HyperIndex/overview
  - https://docs.envio.dev/docs/HyperIndex/configuration
  - https://docs.envio.dev/docs/HyperIndex/event-handlers
  - https://docs.envio.dev/docs/HyperIndex/graphql-queries
---

# ENVIO HyperIndex — Best Practices

## Reference docs
- Overview: https://docs.envio.dev/docs/HyperIndex/overview
- Config reference: https://docs.envio.dev/docs/HyperIndex/configuration
- Event handlers: https://docs.envio.dev/docs/HyperIndex/event-handlers
- Schema / entities: https://docs.envio.dev/docs/HyperIndex/schema
- GraphQL queries: https://docs.envio.dev/docs/HyperIndex/graphql-queries
- CLI reference: https://docs.envio.dev/docs/HyperIndex/cli
- Custom RPC config: https://docs.envio.dev/docs/HyperIndex/rpc-sync
- Supported networks: https://docs.envio.dev/docs/HyperIndex/supported-networks

ENVIO is under active development. When uncertain about config options or handler APIs,
check the docs above — do not guess. Options change between versions.

## Prerequisites

- Docker must be running (for Hasura GraphQL engine)
- `npm install -g envio` or `pnpm add -g envio`

## config.yaml

```yaml
name: mocktoken-indexer
networks:
  - id: 31337
    start_block: 0

    # Anvil local requires custom RPC — ENVIO HyperSync doesn't cover chain 31337.
    rpc_config:
      url: http://127.0.0.1:8545

    contracts:
      - name: MockToken
        address: "${TOKEN_ADDRESS}"  # from .env
        handler: ./src/EventHandlers.ts
        events:
          # Must match ABI exactly, including indexed keywords
          - event: "Transfer(address indexed from, address indexed to, uint256 value)"
```

## schema.graphql

```graphql
type Transfer {
  id: ID!
  from: String!       # lowercase sender (0x0000… for mints)
  to: String!         # lowercase recipient
  value: BigInt!      # raw wei
  blockNumber: BigInt!
  txHash: String!
  timestamp: BigInt!
}

type TokenHolder {
  id: ID!             # lowercase address
  balance: BigInt!    # running balance in wei
}
```

## Event handler pattern

```typescript
import { MockToken_Transfer_handler } from '../generated/src/Handlers.gen';
import type { Transfer, TokenHolder } from '../generated/src/Types.gen';

MockToken_Transfer_handler(async ({ event, context }) => {
  const { from, to, value } = event.params;

  context.Transfer.set({
    id: `${event.transaction.hash}-${event.logIndex}`,
    from: from.toLowerCase(),
    to: to.toLowerCase(),
    value: BigInt(value),
    blockNumber: BigInt(event.block.number),
    txHash: event.transaction.hash,
    timestamp: BigInt(event.block.timestamp),
  } satisfies Transfer);

  // Update balances (skip 0x0 — that's a mint/burn)
  if (from !== '0x0000000000000000000000000000000000000000') {
    const sender = await context.TokenHolder.get(from.toLowerCase());
    context.TokenHolder.set({
      id: from.toLowerCase(),
      balance: (sender?.balance ?? 0n) - BigInt(value),
    } satisfies TokenHolder);
  }

  if (to !== '0x0000000000000000000000000000000000000000') {
    const recipient = await context.TokenHolder.get(to.toLowerCase());
    context.TokenHolder.set({
      id: to.toLowerCase(),
      balance: (recipient?.balance ?? 0n) + BigInt(value),
    } satisfies TokenHolder);
  }
});
```

DO NOT make HTTP calls inside handlers — they are replayed on resync.

## CLI workflow

```bash
envio codegen    # regenerate types after schema or config changes
envio dev        # start local indexer (Docker required) → GraphQL at http://localhost:8080/v1/graphql
envio stop
envio logs
```

Never edit the `generated/` directory manually.

## GraphQL queries (http://localhost:8080)

```graphql
query RecentTransfers {
  Transfer(order_by: { blockNumber: desc }, limit: 20) {
    from to value blockNumber txHash
  }
}

query HolderBalance {
  TokenHolder_by_pk(id: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266") {
    balance
  }
}
```

## field_selection — accessing transaction/block fields

By default `Transaction_t = {}` and `Block_t = {}`. To access `event.transaction.hash` or `event.block.timestamp`, declare them in `config.yaml` at the **top level** (not under a network):

```yaml
field_selection:
  transaction_fields:
    - hash
  # block_fields:
  #   - number
  #   - timestamp
```

After adding `field_selection`, run `envio codegen` — the generated types will reflect the new fields.

## pnpm workspace setup (monorepo)

ENVIO generates code into `packages/indexer/generated/` and internally runs `pnpm install` inside that directory. In a pnpm workspace this fails silently because pnpm finds the workspace root instead of installing locally.

**Required setup to make envio work in a pnpm workspace:**

1. Add `packages/indexer/generated` to `pnpm-workspace.yaml`:
   ```yaml
   packages:
     - "packages/*"
     - "packages/indexer/generated"
   ```

2. Add `.npmrc` at workspace root to hoist `@envio-dev` packages:
   ```
   public-hoist-pattern[]=@envio-dev/*
   ```

3. Create `packages/indexer/generated/tsconfig.json`:
   ```json
   {
     "compilerOptions": {
       "target": "ES2020",
       "module": "CommonJS",
       "moduleResolution": "Node",
       "strict": false,
       "esModuleInterop": true,
       "skipLibCheck": true,
       "types": ["node"]
     },
     "exclude": ["node_modules"]
   }
   ```

4. Use `envio@2.32.12` or later (2.32.11 has a `HypersyncClient.setLogLevel` bug with `@envio-dev/hypersync-client@1.1.0`).

5. Run `pnpm install` from workspace root, then `pnpm codegen` from `packages/indexer/`.

## Common mistakes

- Forgetting `envio codegen` after schema changes — stale generated types
- Not running Docker — `envio dev` hangs without it
- Using HTTP calls inside handlers — breaks determinism on resync
- Not lowercasing addresses — filtering fails with mixed case
- Using rpc_config on mainnet/Sepolia — HyperSync is much faster, use it
- `field_selection` under `networks[0]` — invalid, must be top-level
- `HypersyncClient.setLogLevel is not a function` — use `envio@2.32.12+`

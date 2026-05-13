---
name: envio-hyperindex
description: >
  ENVIO HyperIndex event indexer. config.yaml, schema.graphql, event handlers,
  ABI decoding, global stats pattern, modular handler structure, codegen workflow,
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

---

## config.yaml

```yaml
name: my-indexer
networks:
  - id: 31337
    start_block: 0

    # Anvil local requires custom RPC — ENVIO HyperSync doesn't cover chain 31337.
    rpc_config:
      url: http://127.0.0.1:8545

    contracts:
      - name: SchemaRegistry
        address: "${SCHEMA_REGISTRY_ADDRESS}"  # from .env
        handler: ./src/EventHandlers.ts
        events:
          # Must match ABI exactly, including indexed keywords
          - event: "Registered(bytes32 indexed uid, address indexed registrant)"

      - name: Provenance
        address: "${PROVENANCE_ADDRESS}"
        handler: ./src/EventHandlers.ts
        events:
          - event: "Attested(bytes32 indexed uid, bytes32 indexed schema, bytes32 indexed subject, address issuer, bytes32 secondary, bytes data)"

# Access transaction/block fields — declare at top level (NOT under networks)
field_selection:
  transaction_fields:
    - hash
  block_fields:
    - number
    - timestamp
```

**Rules:**
- Event signatures must exactly match the ABI including `indexed` keywords.
- `address` values support `${ENV_VAR}` interpolation from `.env`.
- `field_selection` is top-level — placing it under `networks[0]` is a silent bug.
- For mainnet/Sepolia use HyperSync (no `rpc_config`) — it's much faster.

---

## schema.graphql

Design entities to be useful for queries:

```graphql
# Every entity needs id: ID!
type Schema {
  id: ID!                  # bytes32 uid (hex string)
  schema: String!
  registrant: String!      # lowercase address
  usesSecondary: Boolean!
  blockNumber: BigInt!
  txHash: String!
  timestamp: BigInt!
}

type Attestation {
  id: ID!                  # bytes32 uid
  schema: String!          # bytes32 schema uid
  subject: String!         # bytes32 subject
  issuer: String!          # lowercase address
  secondary: String!       # bytes32 (EMPTY_UID if none)
  data: String!            # raw hex bytes
  blockNumber: BigInt!
  txHash: String!
  timestamp: BigInt!
}

# Singleton global stats — id is always "global"
type GlobalStats {
  id: ID!
  totalSchemas: Int!
  totalAttestations: Int!
  uniqueIssuers: Int!
}

# Deduplicated issuer registry — id is lowercase address
type Issuer {
  id: ID!
  firstSeenBlock: BigInt!
  attestationCount: Int!
}
```

**Rules:**
- Use `BigInt!` for block numbers, timestamps, and large integers.
- Store all addresses lowercased.
- `bytes32` values should be stored as hex strings (`"0x..."`) or as-is from `event.params`.
- A singleton global stats entity (id = `"global"`) is the standard pattern for protocol-wide counters.

---

## Modular handler structure

Split handlers by contract into `src/handlers/`:

```
packages/indexer/
  src/
    EventHandlers.ts           ← imports and re-exports all handlers
    handlers/
      SchemaRegistryHandlers.ts
      ProvenanceHandlers.ts
```

**`src/EventHandlers.ts`**
```typescript
import "./handlers/SchemaRegistryHandlers";
import "./handlers/ProvenanceHandlers";
export {};
```

**`src/handlers/SchemaRegistryHandlers.ts`**
```typescript
import { SchemaRegistry_Registered_handler } from "../../generated/src/Handlers.gen";
import type { Schema, GlobalStats, Issuer } from "../../generated/src/Types.gen";

SchemaRegistry_Registered_handler(async ({ event, context }) => {
  // 1. Load global stats FIRST — before any increments
  const stats = (await context.GlobalStats.get("global")) ?? {
    id: "global",
    totalSchemas: 0,
    totalAttestations: 0,
    uniqueIssuers: 0,
  };

  const uid = event.params.uid as string;
  const registrant = (event.params.registrant as string).toLowerCase();

  // 2. Create Schema entity
  context.Schema.set({
    id: uid,
    schema: "unknown",        // decode from tx data if available
    registrant,
    usesSecondary: false,
    blockNumber: BigInt(event.block.number),
    txHash: event.transaction.hash,
    timestamp: BigInt(event.block.timestamp),
  } satisfies Schema);

  // 3. Upsert Issuer (track unique issuers)
  const existing = await context.Issuer.get(registrant);
  if (!existing) {
    stats.uniqueIssuers += 1;
    context.Issuer.set({
      id: registrant,
      firstSeenBlock: BigInt(event.block.number),
      attestationCount: 0,
    } satisfies Issuer);
  }

  // 4. Save stats ONCE at the end
  stats.totalSchemas += 1;
  context.GlobalStats.set(stats as GlobalStats);
});
```

**Key pattern: load GlobalStats at the TOP of the handler before any step that might need it, save once at the end.** Calling `context.GlobalStats.get()` mid-handler after a `.set()` returns stale data.

---

## ABI decoding for `bytes data` fields

When a Solidity event emits `bytes data`, ENVIO gives you the raw hex payload as a string. You must decode it manually. Use ABI encoding rules (each word is 32 bytes = 64 hex chars):

```typescript
// ── ABI decoding helpers ────────────────────────────────────────────────────

/** nth 32-byte word from hex data (0-indexed), returns 64-char hex string */
function word(data: string, n: number): string {
  const clean = data.startsWith("0x") ? data.slice(2) : data;
  return clean.slice(n * 64, n * 64 + 64).padStart(64, "0");
}

/** Extract bytes32 value as "0x..." */
function getBytes32(data: string, n: number): string {
  return "0x" + word(data, n);
}

/** Extract uint256 */
function getUint(data: string, n: number): bigint {
  return BigInt("0x" + word(data, n));
}

/** Extract uint16 — occupies the last 4 hex chars of the word */
function getUint16(data: string, n: number): number {
  return parseInt(word(data, n).slice(60), 16);
}

/** Extract uint32 — occupies the last 8 hex chars of the word */
function getUint32(data: string, n: number): number {
  return parseInt(word(data, n).slice(56), 16);
}

/** Extract bool — last byte of the word */
function getBool(data: string, n: number): boolean {
  return word(data, n).slice(62) !== "00";
}

/** Check if a word is all zeros */
function isZeroWord(data: string, n: number): boolean {
  return word(data, n) === "0".repeat(64);
}

/**
 * Decode a dynamic `string` field.
 * pointerWordIndex is the word that holds the offset pointer to the string.
 * ABI layout: [offset_pointer] ... [length_word][utf8_bytes...]
 */
function decodeString(data: string, pointerWordIndex: number): string {
  const clean = data.startsWith("0x") ? data.slice(2) : data;
  const offsetBytes = parseInt(word(data, pointerWordIndex), 16);
  const offsetWord = offsetBytes / 32;
  const lengthWord = parseInt(word(data, offsetWord), 16);
  if (lengthWord === 0) return "";
  const strHex = clean.slice((offsetWord + 1) * 64, (offsetWord + 1) * 64 + lengthWord * 2);
  return Buffer.from(strHex, "hex").toString("utf8");
}

/**
 * Extract an Ethereum address from a bytes32 value.
 * ABI pads addresses to 32 bytes (12 zero bytes + 20 address bytes).
 */
function extractAddress(bytes32: string): string | null {
  const clean = bytes32.startsWith("0x") ? bytes32.slice(2) : bytes32;
  if (clean.length !== 64) return null;
  const maybeAddr = "0x" + clean.slice(24);
  if (maybeAddr === "0x0000000000000000000000000000000000000000") return null;
  return maybeAddr.toLowerCase();
}
```

**ABI word layout rules:**
- `bool`, `uint8`, `uint16`, `uint32`, `uint256`, `bytes32`, `address` are all static (1 word each, right-aligned)
- `string`, `bytes` (dynamic) → the static slot holds an offset pointer (byte offset from start of data), the actual content starts at `data[offset]`: first word is length, then UTF-8/raw bytes follow
- Struct fields are laid out sequentially in the order they appear in the Solidity definition

**Example — decoding a struct `(uint16 score, bool passed, bytes32 metric)`:**
```typescript
const score  = getUint16(data, 0);   // word 0
const passed = getBool(data, 1);     // word 1
const metric = getBytes32(data, 2);  // word 2
```

**Example — decoding `(bytes32 root, uint32 size, string dataRef)`:**
```typescript
const root    = getBytes32(data, 0);  // word 0: static
const size    = getUint32(data, 1);   // word 1: static
const dataRef = decodeString(data, 2); // word 2: offset pointer → dynamic string
```

---

## Event handler pattern (complete example)

```typescript
import { Provenance_Attested_handler } from "../../generated/src/Handlers.gen";
import type { Attestation, GlobalStats } from "../../generated/src/Types.gen";

Provenance_Attested_handler(async ({ event, context }) => {
  // Load stats first
  const stats = (await context.GlobalStats.get("global")) ?? {
    id: "global",
    totalSchemas: 0,
    totalAttestations: 0,
    uniqueIssuers: 0,
  };

  const uid       = event.params.uid as string;
  const schema    = event.params.schema as string;
  const subject   = event.params.subject as string;
  const issuer    = (event.params.issuer as string).toLowerCase();
  const secondary = event.params.secondary as string;
  const data      = (event.params.data as string) ?? "0x";

  context.Attestation.set({
    id: uid,
    schema,
    subject,
    issuer,
    secondary,
    data,
    blockNumber: BigInt(event.block.number),
    txHash: event.transaction.hash,
    timestamp: BigInt(event.block.timestamp),
  } satisfies Attestation);

  // Upsert issuer
  const existingIssuer = await context.Issuer.get(issuer);
  if (!existingIssuer) {
    stats.uniqueIssuers += 1;
    context.Issuer.set({ id: issuer, firstSeenBlock: BigInt(event.block.number), attestationCount: 1 });
  } else {
    context.Issuer.set({ ...existingIssuer, attestationCount: existingIssuer.attestationCount + 1 });
  }

  stats.totalAttestations += 1;
  context.GlobalStats.set(stats as GlobalStats);
});
```

**DO NOT make HTTP calls inside handlers — they are replayed on resync and must be deterministic.**

---

## CLI workflow

```bash
envio codegen    # regenerate types after schema or config changes — ALWAYS run after deploy
envio dev        # start local indexer (Docker required) → GraphQL at http://localhost:8080/v1/graphql
envio stop
envio logs
```

Never edit the `generated/` directory manually.

---

## Startup sequence — critical order

When starting from a script, always do this in order:

```bash
# 1. Kill stale envio processes from a previous run
pkill -9 -f "envio dev" 2>/dev/null || true
# Free ports envio uses
for port in 8080 9898; do
  lsof -ti ":$port" | xargs kill -9 2>/dev/null || true
done

# 2. Deploy contracts (which writes new addresses to .env)

# 3. Run codegen — syncs generated types to the new addresses
#    Without this, envio detects a hash mismatch and SIGTERMs itself on startup.
pnpm --filter indexer codegen

# 4. Write generated/.env — HASURA_EXTERNAL_PORT is hardcoded to 8080 in the
#    envio binary. If it's missing or wrong, envio waits forever.
mkdir -p packages/indexer/generated
cat > packages/indexer/generated/.env <<EOF
HASURA_EXTERNAL_PORT=8080
HASURA_GRAPHQL_ADMIN_SECRET=testing
EOF

# 5. Start indexer
pnpm --filter indexer dev
```

**`HASURA_EXTERNAL_PORT` must always be `8080`.** The envio Rust binary hardcodes a liveness check to `localhost:8080` — changing this value causes envio to hang indefinitely.

---

## GraphQL queries (http://localhost:8080)

```graphql
query RecentAttestations {
  Attestation(order_by: { blockNumber: desc }, limit: 20) {
    id schema subject issuer secondary data blockNumber txHash timestamp
  }
}

query GlobalStats {
  GlobalStats_by_pk(id: "global") {
    totalSchemas totalAttestations uniqueIssuers
  }
}

query AttestationsBySubject {
  Attestation(where: { subject: { _eq: "0xabc..." } }) {
    id schema issuer timestamp
  }
}

query IssuerActivity {
  Issuer(order_by: { attestationCount: desc }, limit: 10) {
    id attestationCount firstSeenBlock
  }
}
```

---

## pnpm workspace setup (monorepo)

ENVIO generates code into `packages/indexer/generated/` and internally runs `pnpm install` inside that directory. In a pnpm workspace this fails silently because pnpm finds the workspace root instead of installing locally.

**Required setup:**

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

---

## Common mistakes

| Mistake | Fix |
|---|---|
| Forgetting `envio codegen` after schema/config/deploy changes | Always run codegen before `envio dev` |
| `HASURA_EXTERNAL_PORT` not set or set to wrong value | Always write `generated/.env` with `HASURA_EXTERNAL_PORT=8080` |
| Stale `envio dev` process from previous run | `pkill -9 -f "envio dev"` before starting |
| Port 8080 or 9898 already in use | `lsof -ti :8080 | xargs kill -9` |
| Not running Docker | `envio dev` hangs without Docker daemon |
| HTTP calls inside handlers | Breaks determinism on resync — never do this |
| Mixed-case addresses | Always `.toLowerCase()` before storing or comparing |
| GlobalStats loaded after a `.set()` call | Load at the very top, save once at the end |
| `field_selection` nested under `networks[0]` | Must be at top level of `config.yaml` |
| Editing `generated/` by hand | Never — it's overwritten by codegen |
| Using rpc_config on mainnet/Sepolia | Use HyperSync (no rpc_config) — it's much faster |
| `HypersyncClient.setLogLevel is not a function` | Use `envio@2.32.12+` |
| Reading wrong word index for packed types | `uint16` is last 4 hex chars of word; `uint32` last 8; `bool` last 2 |
| Comparing `bytes32` to `"0x" + "0".repeat(64)` (66 chars) | Use `isZeroWord()` or compare 64-char word strings |

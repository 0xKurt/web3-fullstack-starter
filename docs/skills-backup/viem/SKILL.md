---
name: viem
description: >
  viem for both React frontend (via Wagmi) and Express backend (Node.js).
  Covers publicClient, walletClient, readContract, writeContract, simulateContract,
  event logs, error handling, and ABI typing.
docs:
  - https://viem.sh/docs/introduction
  - https://viem.sh/docs/contract/readContract
  - https://viem.sh/docs/contract/writeContract
  - https://viem.sh/docs/contract/simulateContract
  - https://viem.sh/docs/actions/public/getLogs
  - https://viem.sh/docs/glossary/errors
---

# viem — Best Practices

## Reference docs
- Introduction: https://viem.sh/docs/introduction
- readContract: https://viem.sh/docs/contract/readContract
- writeContract: https://viem.sh/docs/contract/writeContract
- simulateContract: https://viem.sh/docs/contract/simulateContract
- getLogs / events: https://viem.sh/docs/actions/public/getLogs
- Error types: https://viem.sh/docs/glossary/errors
- TypeScript: https://viem.sh/docs/typescript
- Chains: https://viem.sh/docs/chains/introduction

IMPORTANT: viem v2 has significant API differences from v1. Always check the docs above.
Do not guess at API shapes. Do not use ethers.js patterns.

## Backend setup (Node.js / Express)

```typescript
// packages/backend/src/chain.ts
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { anvil } from 'viem/chains';
import { config } from './config.js';

export const publicClient = createPublicClient({
  chain: anvil,
  transport: http(config.rpcUrl),
});

export function getWalletClient() {
  if (!config.privateKey) throw new Error('PRIVATE_KEY not set');
  return createWalletClient({
    account: privateKeyToAccount(config.privateKey as `0x${string}`),
    chain: anvil,
    transport: http(config.rpcUrl),
  });
}
```

## Reading contracts (backend)

```typescript
const name = await publicClient.readContract({
  address: config.tokenAddress,
  abi: MockTokenABI.abi,
  functionName: 'name',
});
// name is typed as string

// Batch with multicall
const results = await publicClient.multicall({
  contracts: [
    { address: config.tokenAddress, abi: MockTokenABI.abi, functionName: 'name' },
    { address: config.tokenAddress, abi: MockTokenABI.abi, functionName: 'totalSupply' },
  ],
});
```

## Writing contracts (backend) — always simulate first

```typescript
async function faucet(to: Address) {
  const walletClient = getWalletClient();
  // Simulate — validates locally, returns typed request
  const { request } = await publicClient.simulateContract({
    address: config.tokenAddress,
    abi: MockTokenABI.abi,
    functionName: 'mint',
    args: [to, parseUnits('1000', 18)],
    account: walletClient.account,
  });
  const hash = await walletClient.writeContract(request);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status === 'reverted') throw new Error('Transaction reverted');
  return { hash, receipt };
}
```

## Error handling

```typescript
import { BaseError, ContractFunctionRevertedError } from 'viem';

try {
  await publicClient.simulateContract({ ... });
} catch (err) {
  if (err instanceof BaseError) {
    const revert = err.walk(e => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      // revert.data?.errorName — e.g. 'NotOwner', 'Underflow'
      return res.status(400).json({ error: revert.data?.errorName });
    }
  }
  throw err;
}
```

## Getting events/logs

```typescript
// Typed events
const logs = await publicClient.getContractEvents({
  address: config.tokenAddress,
  abi: MockTokenABI.abi,
  eventName: 'Transfer',
  fromBlock: 0n,
  toBlock: 'latest',
});
// logs[0].args.from — Address, logs[0].args.value — bigint
```

## ABI typing — as const

```typescript
// Inline ABIs must be as const for type inference
const abi = [{ type: 'function', name: 'balanceOf', ... }] as const;

// JSON imports from shared are already typed correctly via resolveJsonModule
import { MockTokenABI } from '@web3-fullstack-starter/shared';
```

## Key types

```typescript
import type { Address, Hash, Hex } from 'viem';
// Address = `0x${string}` (20 bytes / 42 chars)
// Hash = `0x${string}` (32 bytes / 66 chars)
// BigInt for all uint/int values — never Number for uint256
```

## Frontend: viem via Wagmi hooks

On the frontend, prefer Wagmi hooks over calling viem directly:
- reads → useReadContract
- writes → useWriteContract + useWaitForTransactionReceipt
- events → useWatchContractEvent
See docs/skills/rainbowkit/SKILL.md for Wagmi patterns.

When you need a viem client in React: `usePublicClient()`, `useWalletClient()`.

## Common mistakes

- Using Number(bigint) for uint256 — overflows. Use .toString() or keep as bigint.
- Not simulating before writing — wastes gas on reverts.
- Catching generic Error instead of BaseError — misses structured error data.
- Forgetting as const on inline ABIs — loses all type inference.
- Mixing ethers.js patterns (provider.call, new Contract) — they don't exist in viem.

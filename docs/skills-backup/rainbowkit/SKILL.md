---
name: rainbowkit-wagmi
description: >
  Wallet-connected React UIs with RainbowKit + Wagmi v2.
  useReadContract, useWriteContract, transaction lifecycle, chain switching.
  Wagmi v2 has a completely different API from v1.
docs:
  - https://www.rainbowkit.com/docs/introduction
  - https://wagmi.sh/react/getting-started
  - https://wagmi.sh/react/api/hooks
---

# RainbowKit + Wagmi v2 — Best Practices

## Reference docs
- RainbowKit: https://www.rainbowkit.com/docs/introduction
- ConnectButton: https://www.rainbowkit.com/docs/connect-button
- Wagmi v2 hooks: https://wagmi.sh/react/api/hooks
- Wagmi v2 config: https://wagmi.sh/react/api/createConfig
- Migration from v1: https://wagmi.sh/react/guides/migrate-from-v1-to-v2
- WalletConnect projectId: https://cloud.walletconnect.com

WARNING: Wagmi v2 renamed all hooks. v1 hooks (useContractRead, useContractWrite,
usePrepareContractWrite, useWaitForTransaction) will throw errors. Use v2 names.

## v1 → v2 hook rename table

| v1 (broken) | v2 (correct) |
|---|---|
| useContractRead | useReadContract |
| useContractWrite | useWriteContract |
| usePrepareContractWrite | removed — simulate in writeContract |
| useWaitForTransaction | useWaitForTransactionReceipt |
| useContractEvent | useWatchContractEvent |

## Provider setup (main.tsx)

```tsx
import '@rainbow-me/rainbowkit/styles.css'; // must be first
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider } from '@rainbow-me/rainbowkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const queryClient = new QueryClient();

// Order: WagmiProvider → QueryClientProvider → RainbowKitProvider
<WagmiProvider config={wagmiConfig}>
  <QueryClientProvider client={queryClient}>
    <RainbowKitProvider>
      <App />
    </RainbowKitProvider>
  </QueryClientProvider>
</WagmiProvider>
```

## Reading contracts

```typescript
import { useReadContract } from 'wagmi';

const { data: balance, isLoading, refetch } = useReadContract({
  address: LOCAL_ADDRESSES.MockToken,
  abi: MockTokenABI.abi,
  functionName: 'balanceOf',
  args: [address!],
  query: {
    refetchInterval: 3000,
    enabled: isConnected,   // only fetch when wallet connected
  },
});
// balance is bigint | undefined — always use balance?.toString() before displaying
```

## Writing contracts

```typescript
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';

const { writeContract, data: hash, isPending, error } = useWriteContract();
const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });

// After success, refetch the read hook
useEffect(() => { if (isSuccess) refetch(); }, [isSuccess, refetch]);

<button
  onClick={() => writeContract({ address: LOCAL_ADDRESSES.MockToken, abi: MockTokenABI.abi, functionName: 'faucet' })}
  disabled={isPending || isConfirming}
>
  {isPending ? 'Confirm in wallet...' : isConfirming ? 'Mining...' : 'Get Tokens'}
</button>
```

## Account and chain

```typescript
import { useAccount, useChainId, useBalance, useSwitchChain } from 'wagmi';

const { address, isConnected, chain } = useAccount();
const { data: balance } = useBalance({ address });
// balance.value = bigint (wei), balance.formatted = string (ETH)

const { switchChain } = useSwitchChain();
switchChain({ chainId: 31337 }); // switch to Anvil local
```

## Common mistakes

- Missing `@rainbow-me/rainbowkit/styles.css` import — ConnectButton renders unstyled
- Using v1 hook names — throws "not a function" or undefined errors
- Calling data.toString() without null check — data is undefined until loaded
- Not using useEffect to refetch after write success
- Using number for token amounts — always bigint, format with formatEther/formatUnits

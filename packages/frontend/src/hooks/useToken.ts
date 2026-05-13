// Wagmi v2 hooks: https://wagmi.sh/react/api/hooks
// Wagmi is used ONLY for wallet connection and user-signed writes.
// All reads go through the backend API via @tanstack/react-query.
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { useQuery } from '@tanstack/react-query';
import { LOCAL_ADDRESSES, MockTokenABI } from '@web3-fullstack-starter/shared';
import type {
  TokenInfoResponse,
  TokenBalanceResponse,
  TransferEventResponse,
} from '@web3-fullstack-starter/shared';

// ── Read: token info via backend ──────────────────────────────────────────────
// GET /api/token → backend → viem → chain
export function useTokenInfo() {
  return useQuery<TokenInfoResponse>({
    queryKey: ['token-info'],
    queryFn: async () => {
      const res = await fetch('/api/token');
      if (!res.ok) throw new Error(`Backend error ${res.status}`);
      return res.json() as Promise<TokenInfoResponse>;
    },
    refetchInterval: 10_000,
  });
}

// ── Read: balance for a specific address via backend ──────────────────────────
// GET /api/token/balance/:address → backend → viem → chain
export function useTokenBalance(address?: string) {
  return useQuery<TokenBalanceResponse>({
    queryKey: ['token-balance', address],
    queryFn: async () => {
      const res = await fetch(`/api/token/balance/${address}`);
      if (!res.ok) throw new Error(`Backend error ${res.status}`);
      return res.json() as Promise<TokenBalanceResponse>;
    },
    enabled: Boolean(address),
    refetchInterval: 5_000,
  });
}

// ── Read: transfer events via backend → indexer ───────────────────────────────
// GET /api/token/transfers → backend → ENVIO Hasura GraphQL → Postgres
export function useTransferEvents() {
  return useQuery<TransferEventResponse[]>({
    queryKey: ['token-transfers'],
    queryFn: async () => {
      const res = await fetch('/api/token/transfers');
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { hint?: string };
        throw new Error(body.hint ?? `Transfers endpoint returned ${res.status}`);
      }
      return res.json() as Promise<TransferEventResponse[]>;
    },
    refetchInterval: 5_000,
    retry: false, // Don't retry if indexer is down — it stays down until started
  });
}

// ── Write: user-signed via Wagmi → chain (wallet required) ───────────────────
const TOKEN = { address: LOCAL_ADDRESSES.MockToken, abi: MockTokenABI.abi } as const;

export function useTokenFaucet() {
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  return {
    write: () => writeContract({ ...TOKEN, functionName: 'faucet' }),
    isPending: isPending || isConfirming,
    isSuccess,
    error,
    hash,
    reset,
  };
}

export function useTokenTransfer() {
  const { writeContract, data: hash, isPending, error, reset } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({ hash });
  return {
    write: (to: `0x${string}`, amount: bigint) =>
      writeContract({ ...TOKEN, functionName: 'transfer', args: [to, amount] }),
    isPending: isPending || isConfirming,
    isSuccess,
    error,
    hash,
    reset,
  };
}

// viem readContract: https://viem.sh/docs/contract/readContract
// viem simulateContract: https://viem.sh/docs/contract/simulateContract
// viem writeContract: https://viem.sh/docs/contract/writeContract
// ENVIO GraphQL: https://docs.envio.dev/docs/HyperIndex/graphql-queries
import { Router, type Request, type Response } from 'express';
import { BaseError, ContractFunctionRevertedError, formatUnits, type Abi } from 'viem';
import { publicClient, getWalletClient } from '../chain.js';
import { config } from '../config.js';
import { MockTokenABI } from '@web3-fullstack-starter/shared';
import type {
  TokenInfoResponse,
  TokenBalanceResponse,
  TransferEventResponse,
  TxResponse,
} from '@web3-fullstack-starter/shared';

const router: Router = Router();

const CONTRACT = { address: config.tokenAddress, abi: MockTokenABI.abi as Abi } as const;

// ── GET /api/token — token metadata ──────────────────────────────────────────
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [name, symbol, decimals, totalSupply] = await Promise.all([
      publicClient.readContract({ ...CONTRACT, functionName: 'name' }) as Promise<string>,
      publicClient.readContract({ ...CONTRACT, functionName: 'symbol' }) as Promise<string>,
      publicClient.readContract({ ...CONTRACT, functionName: 'decimals' }) as Promise<number>,
      publicClient.readContract({ ...CONTRACT, functionName: 'totalSupply' }) as Promise<bigint>,
    ]);
    const body: TokenInfoResponse = {
      address: config.tokenAddress,
      name,
      symbol,
      decimals,
      totalSupply: totalSupply.toString(),
    };
    res.json(body);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/token/balance/:address ───────────────────────────────────────────
router.get('/balance/:address', async (req: Request, res: Response) => {
  try {
    const addr = req.params.address as `0x${string}`;
    const balance = (await publicClient.readContract({
      ...CONTRACT,
      functionName: 'balanceOf',
      args: [addr],
    })) as bigint;
    const decimals = (await publicClient.readContract({
      ...CONTRACT,
      functionName: 'decimals',
    })) as number;
    const body: TokenBalanceResponse = {
      address: addr,
      balance: balance.toString(),
      formatted: formatUnits(balance, decimals),
    };
    res.json(body);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/token/faucet — drip tokens to caller ────────────────────────────
// The backend calls faucet on behalf of a server-owned wallet.
// For user-signed faucet calls, use the frontend's Wagmi hook directly.
router.post('/faucet', async (_req: Request, res: Response) => {
  try {
    const walletClient = getWalletClient();
    const { request } = await publicClient.simulateContract({
      ...CONTRACT,
      functionName: 'faucet',
      account: walletClient.account,
    });
    const hash = await walletClient.writeContract(request);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    const body: TxResponse = { txHash: hash, status: receipt.status };
    res.json(body);
  } catch (err) {
    handleContractError(err, res);
  }
});

// ── GET /api/token/transfers — Transfer event history from indexer ─────────────
// Queries the ENVIO HyperIndex Hasura GraphQL endpoint.
// Hasura endpoint: http://localhost:8080/v1/graphql
// Schema reference: packages/indexer/schema.graphql
router.get('/transfers', async (_req: Request, res: Response) => {
  const query = `
    query GetTransfers {
      Transfer(order_by: { blockNumber: asc }) {
        from
        to
        value
        blockNumber
        txHash
        timestamp
      }
    }
  `;

  try {
    const response = await fetch(`${config.indexerUrl}/v1/graphql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      throw new Error(`Indexer returned HTTP ${response.status}`);
    }

    const { data, errors } = (await response.json()) as {
      data?: { Transfer: Array<{
        from: string;
        to: string;
        value: string;
        blockNumber: string;
        txHash: string;
        timestamp: string;
      }> };
      errors?: Array<{ message: string }>;
    };

    if (errors?.length) {
      throw new Error(errors.map((e) => e.message).join('; '));
    }

    const transfers: TransferEventResponse[] = (data?.Transfer ?? []).map((e) => ({
      blockNumber: e.blockNumber.toString(),
      txHash: e.txHash,
      from: e.from,
      to: e.to,
      value: e.value.toString(),
      timestamp: e.timestamp?.toString(),
    }));

    res.json(transfers);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(503).json({
      error: 'Indexer unavailable',
      details: message,
      hint: 'Start the indexer with: pnpm --filter indexer dev (requires Docker)',
    });
  }
});

// ── Error helper ──────────────────────────────────────────────────────────────
function handleContractError(err: unknown, res: Response) {
  if (err instanceof BaseError) {
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      return res.status(400).json({
        error: revert.data?.errorName ?? 'ContractReverted',
        details: String(revert.message),
      });
    }
  }
  res.status(500).json({ error: String(err) });
}

export default router;

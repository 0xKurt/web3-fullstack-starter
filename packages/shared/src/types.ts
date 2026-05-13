// Shared API response types — used by both backend (responses) and frontend (fetch calls).
// Import from '@web3-fullstack-starter/shared'.

export interface TokenInfoResponse {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  totalSupply: string;
}

export interface TokenBalanceResponse {
  address: string;
  balance: string;   // raw wei string
  formatted: string; // human-readable (e.g. "1000.0")
}

export interface TransferEventResponse {
  blockNumber: string;
  txHash: string;
  from: string;
  to: string;
  value: string;     // raw wei string
  timestamp?: string;
}

export interface TxResponse {
  txHash: string;
  status: 'success' | 'reverted';
}

export interface ApiError {
  error: string;
  details?: string;
}

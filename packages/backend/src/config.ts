import 'dotenv/config';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

function validateConfig() {
  const required = ['TOKEN_ADDRESS'];
  for (const key of required) requireEnv(key);
}

validateConfig();

export const config = {
  port: parseInt(process.env.PORT ?? '3001', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  rpcUrl: process.env.RPC_URL ?? 'http://127.0.0.1:8545',
  chainId: parseInt(process.env.CHAIN_ID ?? '31337', 10),
  tokenAddress: (process.env.TOKEN_ADDRESS ??
    '0x5FbDB2315678afecb367f032d93F642f64180aa3') as `0x${string}`,
  privateKey: process.env.PRIVATE_KEY as `0x${string}` | undefined,
  indexerUrl: process.env.INDEXER_URL ?? 'http://localhost:8080',
} as const;

// viem docs: https://viem.sh/docs/clients/public
import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { anvil } from 'viem/chains';
import { config } from './config.js';

export const publicClient = createPublicClient({
  chain: anvil,
  transport: http(config.rpcUrl),
});

export function getWalletClient() {
  if (!config.privateKey) throw new Error('PRIVATE_KEY not set — write operations disabled');
  const account = privateKeyToAccount(config.privateKey);
  return createWalletClient({
    account,
    chain: anvil,
    transport: http(config.rpcUrl),
  });
}

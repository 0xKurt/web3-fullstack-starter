// Re-export viem's built-in anvil chain for convenience
export { anvil as localChain } from 'viem/chains';

export const SUPPORTED_CHAIN_IDS = [1, 11155111, 31337] as const;
export type SupportedChainId = (typeof SUPPORTED_CHAIN_IDS)[number];

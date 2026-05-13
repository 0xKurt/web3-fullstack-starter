// RainbowKit docs: https://www.rainbowkit.com/docs/installation
// Wagmi v2 config: https://wagmi.sh/react/api/createConfig
// WalletConnect projectId: https://cloud.walletconnect.com
import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';
import { anvil } from 'viem/chains';

export const wagmiConfig = getDefaultConfig({
  appName: 'Web3 MVP',
  projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'YOUR_WALLETCONNECT_PROJECT_ID',
  chains: [anvil, sepolia],
  ssr: false,
});

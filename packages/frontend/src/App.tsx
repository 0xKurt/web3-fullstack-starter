import '@rainbow-me/rainbowkit/styles.css';
import { RainbowKitProvider } from '@rainbow-me/rainbowkit';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { wagmiConfig } from './config/wagmi';
import { TokenCard } from './components/TokenCard';
import './App.css';

const queryClient = new QueryClient();

export default function App() {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>
          <div className="app">
            <header>
              <h1>Web3 MVP</h1>
              <ConnectButton />
            </header>
            <main>
              <TokenCard />
            </main>
            <footer>
              <a href="http://localhost:3001/api/token" target="_blank" rel="noreferrer">
                Backend API
              </a>
              {' · '}
              <a href="http://localhost:8080" target="_blank" rel="noreferrer">
                ENVIO Indexer
              </a>
              {' · '}
              <a href="https://viem.sh" target="_blank" rel="noreferrer">
                viem docs
              </a>
            </footer>
          </div>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

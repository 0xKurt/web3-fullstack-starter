import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        configure: (proxy) => {
          // Suppress ECONNREFUSED noise while backend is starting up
          proxy.on('error', () => {});
        },
      },
      '/health': {
        target: 'http://localhost:3001',
        configure: (proxy) => {
          proxy.on('error', () => {});
        },
      },
    },
  },
});

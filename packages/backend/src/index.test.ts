import { describe, it, expect } from 'vitest';

// Set required env vars at module scope — must be before the dynamic import below
process.env.TOKEN_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';

const { config } = await import('./config.js');

describe('config', () => {
  it('has a valid port', () => expect(config.port).toBeGreaterThan(0));
  it('has an rpcUrl', () => expect(config.rpcUrl).toMatch(/^https?:\/\//));
  it('has a valid tokenAddress', () =>
    expect(config.tokenAddress).toMatch(/^0x[0-9a-fA-F]{40}$/));
  it('has an indexerUrl', () => expect(config.indexerUrl).toMatch(/^https?:\/\//));
});

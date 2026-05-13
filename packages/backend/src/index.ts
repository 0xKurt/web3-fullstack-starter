import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';
import { config } from './config.js';
import { publicClient } from './chain.js';
import tokenRouter from './routes/token.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

// Logging
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

// CORS: allow all origins in dev; in production the frontend is served from the same origin
app.use(cors({ origin: config.nodeEnv === 'production' ? false : '*' }));

app.use(express.json());

// ── Health check (includes dependency status) ────────────────────────────────
app.get('/health', async (_req, res) => {
  const health: Record<string, unknown> = {
    status: 'ok',
    env: config.nodeEnv,
    chain: { id: config.chainId, rpc: config.rpcUrl, token: config.tokenAddress },
    indexer: config.indexerUrl,
  };

  try {
    await publicClient.getBlockNumber();
    (health.chain as Record<string, unknown>).status = 'ok';
  } catch {
    (health.chain as Record<string, unknown>).status = 'unreachable';
    health.status = 'degraded';
  }

  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/token', tokenRouter);

// ── Serve frontend in production ──────────────────────────────────────────────
if (config.nodeEnv === 'production') {
  // dist/ is two levels up from backend/dist/ → packages/frontend/dist/
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  // SPA fallback — serve index.html for any non-API route
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/health')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
}

// ── Start ─────────────────────────────────────────────────────────────────────
const server = app.listen(config.port, () => {
  console.log(`[backend] http://localhost:${config.port}  (${config.nodeEnv})`);
  console.log(`[backend] chain ${config.chainId} @ ${config.rpcUrl}`);
  console.log(`[backend] indexer @ ${config.indexerUrl}`);
  if (config.nodeEnv === 'production') {
    console.log(`[backend] serving frontend from ../../frontend/dist`);
  }
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
function shutdown(signal: string) {
  console.log(`[backend] ${signal} received — shutting down`);
  server.close(() => {
    console.log('[backend] closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

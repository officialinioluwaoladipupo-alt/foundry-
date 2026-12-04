import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  handleInitializeRequest,
  handleSealGroupRequest,
  handleTransactionsRequest,
  handleValidateCodeRequest,
  handleVerifyRequest,
  handleWebhookRequest,
  type VerifiedPaystackTx,
} from './api/paystack/_shared.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const webhookCache = new Map<string, VerifiedPaystackTx>();
const MAX_WEBHOOK_CACHE = 200;

function cacheWebhookTx(tx: VerifiedPaystackTx) {
  if (webhookCache.size >= MAX_WEBHOOK_CACHE) {
    const oldestKey = webhookCache.keys().next().value;
    if (oldestKey) webhookCache.delete(oldestKey);
  }
  webhookCache.set(tx.reference, tx);
}

async function startServer() {
  const app = express();

  // Paystack Webhook (requires raw body BEFORE express.json)
  app.post(
    '/api/paystack/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    async (req: Request, res: Response) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : undefined;
      await handleWebhookRequest(req, res, rawBody, cacheWebhookTx);
    }
  );

  app.use('/api', (_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  app.use((err: unknown, req: Request, res: Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && req.path.startsWith('/api/')) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // Admin-only: Seal paid course group link with AES-256-GCM
  app.post('/api/paystack/seal-group', async (req: Request, res: Response) => {
    await handleSealGroupRequest(req, res);
  });

  // Public: Validate waitlist / installment access code
  app.post('/api/paystack/validate-code', async (req: Request, res: Response) => {
    await handleValidateCodeRequest(req, res);
  });

  // Public: Initialize authoritative Paystack checkout (new enrollment or Part 2 installment balance)
  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    await handleInitializeRequest(req, res);
  });

  // Public verification for buyer returning from Paystack redirect (?reference=...)
  app.post('/api/paystack/verify', async (req: Request, res: Response) => {
    await handleVerifyRequest(req, res, cacheWebhookTx);
  });

  // Admin-only endpoint to fetch verified paid transactions from Paystack
  app.get('/api/paystack/transactions', async (req: Request, res: Response) => {
    await handleTransactionsRequest(req, res, Array.from(webhookCache.values()));
  });

  const isProd =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Foundry by IVO server listening on port ${port}`);
  });
}

void startServer();

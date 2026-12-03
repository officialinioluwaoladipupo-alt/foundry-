import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAILS = [
  'officialinioluwaoladipupo@gmail.com',
  'inioluwa@ivostudio.com.ng',
];

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | undefined {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return undefined;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return parsed.projectId;
  } catch {
    return undefined;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : {});

interface VerifiedPaystackTx {
  reference: string;
  email: string;
  customerName: string;
  phone: string;
  amountSubunit: number;
  amountFormatted: string;
  currency: string;
  channel: string;
  paidAt: string;
  courseId?: string;
  cohortId?: string;
  tierName?: string;
}

const webhookCache = new Map<string, VerifiedPaystackTx>();
const MAX_WEBHOOK_CACHE = 200;

function formatPaystackAmount(amountSubunit: number, currency: string): string {
  const major = Math.round((Number(amountSubunit) || 0) / 100);
  if ((currency || 'NGN').toUpperCase() === 'NGN') {
    return `₦${major.toLocaleString('en-NG')}`;
  }
  return `${(currency || 'USD').toUpperCase()} ${major.toLocaleString('en-US')}`;
}

function normalizePaystackData(data: Record<string, unknown>): VerifiedPaystackTx | null {
  const reference = typeof data.reference === 'string' ? data.reference.trim() : '';
  if (!reference) return null;

  const customer = (data.customer && typeof data.customer === 'object'
    ? data.customer
    : {}) as Record<string, unknown>;
  const metadata = (data.metadata && typeof data.metadata === 'object'
    ? data.metadata
    : {}) as Record<string, unknown>;

  const email = typeof customer.email === 'string' ? customer.email.trim() : '';
  const first = typeof customer.first_name === 'string' ? customer.first_name.trim() : '';
  const last = typeof customer.last_name === 'string' ? customer.last_name.trim() : '';
  const customerName =
    `${first} ${last}`.trim() ||
    (typeof metadata.name === 'string' ? metadata.name.trim() : '') ||
    (email ? email.split('@')[0] : 'Foundry Student');

  const phone =
    (typeof customer.phone === 'string' ? customer.phone.trim() : '') ||
    (typeof metadata.whatsapp === 'string' ? metadata.whatsapp.trim() : '');

  const amountSubunit = typeof data.amount === 'number' ? data.amount : Number(data.amount) || 0;
  const currency = typeof data.currency === 'string' ? data.currency : 'NGN';

  return {
    reference,
    email,
    customerName,
    phone,
    amountSubunit,
    amountFormatted: formatPaystackAmount(amountSubunit, currency),
    currency,
    channel: typeof data.channel === 'string' ? data.channel : 'paystack',
    paidAt:
      typeof data.paid_at === 'string'
        ? data.paid_at
        : typeof data.created_at === 'string'
          ? data.created_at
          : new Date().toISOString(),
    courseId: typeof metadata.courseId === 'string' ? metadata.courseId : undefined,
    cohortId: typeof metadata.cohortId === 'string' ? metadata.cohortId : undefined,
    tierName: typeof metadata.tierName === 'string' ? metadata.tierName : undefined,
  };
}

function cacheWebhookTx(tx: VerifiedPaystackTx) {
  if (webhookCache.size >= MAX_WEBHOOK_CACHE) {
    const oldestKey = webhookCache.keys().next().value;
    if (oldestKey) webhookCache.delete(oldestKey);
  }
  webhookCache.set(tx.reference, tx);
}

async function verifyAdminBearer(req: Request): Promise<boolean> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return false;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return false;

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    return Boolean(decoded.email_verified && ADMIN_EMAILS.includes(email));
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();

  // Paystack Webhook (requires raw body BEFORE express.json)
  app.post(
    '/api/paystack/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    (req: Request, res: Response) => {
      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      if (!secretKey) {
        res.status(503).json({ received: false, message: 'PAYSTACK_SECRET_KEY not configured.' });
        return;
      }

      const signature = req.headers['x-paystack-signature'];
      if (typeof signature !== 'string' || !Buffer.isBuffer(req.body)) {
        res.status(401).json({ received: false });
        return;
      }

      const expectedHash = crypto
        .createHmac('sha512', secretKey)
        .update(req.body)
        .digest('hex');

      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expectedHash, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        res.status(401).json({ received: false });
        return;
      }

      try {
        const event = JSON.parse(req.body.toString('utf8')) as {
          event?: string;
          data?: Record<string, unknown>;
        };
        if (event.event === 'charge.success' && event.data) {
          const normalized = normalizePaystackData(event.data);
          if (normalized) cacheWebhookTx(normalized);
        }
        res.status(200).json({ received: true });
      } catch {
        res.status(400).json({ received: false });
      }
    }
  );

  app.use(express.json({ limit: '100kb' }));

  // Public verification for buyer returning from Paystack redirect (?reference=...)
  app.post('/api/paystack/verify', async (req: Request, res: Response) => {
    const rawRef = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
    if (!/^[a-zA-Z0-9_.-]{4,100}$/.test(rawRef)) {
      res.status(400).json({ verified: false, message: 'Invalid payment reference.' });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      res.json({
        configured: false,
        verified: false,
        message: 'PAYSTACK_SECRET_KEY is not configured on the server yet.',
      });
      return;
    }

    try {
      const response = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(rawRef)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
          },
        }
      );

      const json = (await response.json()) as {
        status?: boolean;
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!response.ok || !json.status || !json.data || json.data.status !== 'success') {
        res.json({
          configured: true,
          verified: false,
          message: json.message || 'Transaction is not marked successful yet.',
        });
        return;
      }

      const normalized = normalizePaystackData(json.data);
      if (!normalized) {
        res.json({ configured: true, verified: false, message: 'Missing transaction details.' });
        return;
      }

      cacheWebhookTx(normalized);
      res.json({
        configured: true,
        verified: true,
        transaction: normalized,
      });
    } catch {
      res.status(502).json({
        configured: true,
        verified: false,
        message: 'Unable to reach Paystack verification service.',
      });
    }
  });

  // Admin-only endpoint to fetch verified paid transactions from Paystack
  app.get('/api/paystack/transactions', async (req: Request, res: Response) => {
    const isAdmin = await verifyAdminBearer(req);
    if (!isAdmin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      res.json({
        configured: false,
        transactions: Array.from(webhookCache.values()),
      });
      return;
    }

    try {
      const response = await fetch(
        'https://api.paystack.co/transaction?status=success&perPage=50',
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
          },
        }
      );
      const json = (await response.json()) as {
        status?: boolean;
        data?: Array<Record<string, unknown>>;
      };

      const merged = new Map<string, VerifiedPaystackTx>(webhookCache);
      if (response.ok && json.status && Array.isArray(json.data)) {
        for (const item of json.data) {
          const normalized = normalizePaystackData(item);
          if (normalized) merged.set(normalized.reference, normalized);
        }
      }

      const transactions = Array.from(merged.values()).sort((a, b) =>
        b.paidAt.localeCompare(a.paidAt)
      );

      res.json({
        configured: true,
        transactions,
      });
    } catch {
      res.status(502).json({
        configured: true,
        transactions: Array.from(webhookCache.values()),
        message: 'Failed to query Paystack transactions API.',
      });
    }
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

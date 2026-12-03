import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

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
  tierType?: string;
  isWaitlisted?: boolean;
  paymentPlan?: 'full' | 'installment';
  installmentStage?: 'full' | 'deposit' | 'balance';
  parentReference?: string;
  balanceRemaining?: string;
  codeUsed?: string;
  level?: string;
  schoolOrStudio?: string;
  projectsReady?: string;
}

const ADMIN_EMAILS = [
  'officialinioluwaoladipupo@gmail.com',
  'inioluwa@ivostudio.com.ng',
];

function resolveFirebaseProjectId(): string {
  const fromEnv =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Fallback to configured project ID
  }
  return 'principal-day-6n50x';
}

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: resolveFirebaseProjectId() });

function sendJson(res: ServerResponse, statusCode: number, payload: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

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
  const paymentPlan = metadata.paymentPlan === 'installment' ? 'installment' : 'full';
  const rawStage = typeof metadata.installmentStage === 'string' ? metadata.installmentStage : '';
  const installmentStage: 'full' | 'deposit' | 'balance' =
    rawStage === 'balance'
      ? 'balance'
      : rawStage === 'deposit' || paymentPlan === 'installment'
        ? 'deposit'
        : 'full';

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
    tierType: typeof metadata.tierType === 'string' ? metadata.tierType : undefined,
    isWaitlisted: typeof metadata.isWaitlisted === 'boolean' ? metadata.isWaitlisted : undefined,
    paymentPlan,
    installmentStage,
    parentReference:
      typeof metadata.parentReference === 'string' && metadata.parentReference
        ? metadata.parentReference
        : undefined,
    balanceRemaining:
      installmentStage === 'balance'
        ? '₦0 (Settled)'
        : typeof metadata.balanceLabel === 'string' && metadata.balanceLabel
          ? metadata.balanceLabel
          : undefined,
    codeUsed: typeof metadata.codeUsed === 'string' && metadata.codeUsed ? metadata.codeUsed : undefined,
    level: typeof metadata.level === 'string' ? metadata.level : undefined,
    schoolOrStudio: typeof metadata.schoolOrStudio === 'string' ? metadata.schoolOrStudio : undefined,
    projectsReady: typeof metadata.projectsReady === 'string' ? metadata.projectsReady : undefined,
  };
}

async function verifyAdminBearer(req: IncomingMessage): Promise<boolean> {
  const rawHeader = req.headers.authorization;
  const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || '';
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

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const isAdmin = await verifyAdminBearer(req);
  if (!isAdmin) {
    sendJson(res, 403, { error: 'Admin authorization required.' });
    return;
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    sendJson(res, 200, {
      configured: false,
      transactions: [],
    });
    return;
  }

  try {
    const response = await fetch('https://api.paystack.co/transaction?status=success&perPage=100', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        Accept: 'application/json',
      },
    });
    const json = (await response.json()) as {
      status?: boolean;
      data?: Array<Record<string, unknown>>;
    };

    const transactions: VerifiedPaystackTx[] = [];
    if (response.ok && json.status && Array.isArray(json.data)) {
      for (const item of json.data) {
        const normalized = normalizePaystackData(item);
        if (normalized) transactions.push(normalized);
      }
    }

    transactions.sort((a, b) => b.paidAt.localeCompare(a.paidAt));

    sendJson(res, 200, {
      configured: true,
      transactions,
    });
  } catch {
    sendJson(res, 502, {
      configured: true,
      transactions: [],
      message: 'Failed to query Paystack transactions API.',
    });
  }
}

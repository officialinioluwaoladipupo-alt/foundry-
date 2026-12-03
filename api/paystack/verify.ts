import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface InstallmentSummary {
  balanceKobo: number;
  balanceFormatted: string;
  balancePaid: boolean;
  balanceReference?: string;
  balancePaidAt?: string;
  maskedEmail?: string;
}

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
  balanceLabel?: string;
  balanceKobo?: number;
  installmentSummary?: InstallmentSummary;
  codeUsed?: string;
  level?: string;
  schoolOrStudio?: string;
  projectsReady?: string;
  courseGroupLink?: string;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function resolveFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const envProject =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envDb = process.env.FIREBASE_DATABASE_ID?.trim();
  if (envProject && envDb) {
    return { projectId: envProject, firestoreDatabaseId: envDb };
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId && parsed.firestoreDatabaseId) {
        return {
          projectId: parsed.projectId,
          firestoreDatabaseId: parsed.firestoreDatabaseId,
        };
      }
    }
  } catch {
    // Fallback
  }
  return {
    projectId: 'principal-day-6n50x',
    firestoreDatabaseId: 'ai-studio-828fb813-d332-40e7-ba2a-d3c50805d834',
  };
}

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as { fields?: Record<string, unknown> }).fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

async function fetchFirestoreDoc(
  collectionName: string,
  docId: string
): Promise<Record<string, unknown> | null> {
  try {
    const { projectId, firestoreDatabaseId } = resolveFirebaseConfig();
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${collectionName}/${encodeURIComponent(docId)}`;
    const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, unknown> };
    if (!json.fields) return null;
    const decoded: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(json.fields)) {
      decoded[k] = decodeFirestoreValue(v);
    }
    return decoded;
  } catch {
    return null;
  }
}

function parseNairaStringToKobo(priceStr: unknown): number {
  if (typeof priceStr !== 'string') return 0;
  const digits = priceStr.replace(/[^0-9]/g, '');
  const major = Number(digits);
  if (!Number.isFinite(major) || major <= 0) return 0;
  return major * 100;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function unsealGroupUrl(sealed: string, secretKey: string): string | undefined {
  if (!sealed || !sealed.startsWith('v1:')) return undefined;
  const parts = sealed.split(':');
  if (parts.length !== 4) return undefined;
  try {
    const key = crypto.createHash('sha256').update(`${secretKey}:foundry-group-seal`).digest();
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const cipherText = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8');
    return /^https?:\/\//i.test(plain) ? plain : undefined;
  } catch {
    return undefined;
  }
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
    balanceLabel:
      typeof metadata.balanceLabel === 'string' && metadata.balanceLabel
        ? metadata.balanceLabel
        : undefined,
    balanceKobo: Number(metadata.balanceKobo) || undefined,
    codeUsed: typeof metadata.codeUsed === 'string' && metadata.codeUsed ? metadata.codeUsed : undefined,
    level: typeof metadata.level === 'string' ? metadata.level : undefined,
    schoolOrStudio: typeof metadata.schoolOrStudio === 'string' ? metadata.schoolOrStudio : undefined,
    projectsReady: typeof metadata.projectsReady === 'string' ? metadata.projectsReady : undefined,
  };
}

async function findBalanceSettlement(
  depositRef: string,
  secretKey: string
): Promise<{ reference: string; paidAt: string } | null> {
  try {
    const res = await fetch('https://api.paystack.co/transaction?status=success&perPage=100', {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      status?: boolean;
      data?: Array<{
        reference?: string;
        paid_at?: string;
        created_at?: string;
        metadata?: Record<string, unknown>;
      }>;
    };
    if (!json.status || !Array.isArray(json.data)) return null;
    for (const tx of json.data) {
      const stage =
        typeof tx.metadata?.installmentStage === 'string' ? tx.metadata.installmentStage : '';
      const parentRef =
        typeof tx.metadata?.parentReference === 'string'
          ? tx.metadata.parentReference.trim()
          : '';
      if (stage === 'balance' && parentRef === depositRef && typeof tx.reference === 'string') {
        return {
          reference: tx.reference.trim(),
          paidAt:
            typeof tx.paid_at === 'string'
              ? tx.paid_at
              : typeof tx.created_at === 'string'
                ? tx.created_at
                : new Date().toISOString(),
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { verified: false, message: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { verified: false, message: 'Invalid request body.' });
    return;
  }

  const rawRef = typeof body.reference === 'string' ? body.reference.trim() : '';
  if (!/^[a-zA-Z0-9_.-]{4,100}$/.test(rawRef)) {
    sendJson(res, 400, { verified: false, message: 'Invalid payment reference.' });
    return;
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    sendJson(res, 200, {
      configured: false,
      verified: false,
      message: 'PAYSTACK_SECRET_KEY is not configured in environment variables yet.',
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
      sendJson(res, 200, {
        configured: true,
        verified: false,
        message: json.message || 'Transaction is not marked successful yet.',
      });
      return;
    }

    const metadata = (json.data.metadata && typeof json.data.metadata === 'object'
      ? json.data.metadata
      : {}) as Record<string, unknown>;
    const expectedSubunit = Number(metadata.expectedAmountSubunit) || 0;
    const actualSubunit = Number(json.data.amount) || 0;

    if (actualSubunit <= 0 || (expectedSubunit > 0 && actualSubunit < expectedSubunit)) {
      sendJson(res, 200, {
        configured: true,
        verified: false,
        message: 'Paid amount does not match the authorized course price.',
      });
      return;
    }

    const normalized = normalizePaystackData(json.data);
    if (!normalized) {
      sendJson(res, 200, {
        configured: true,
        verified: false,
        message: 'Missing transaction details.',
      });
      return;
    }

    const targetCourseId =
      normalized.courseId ||
      (typeof body.courseId === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(body.courseId)
        ? body.courseId
        : '14-day-portfolio');
    const courseDoc = await fetchFirestoreDoc('courses', targetCourseId);
    if (courseDoc && typeof courseDoc.sealed_group_link === 'string') {
      const revealed = unsealGroupUrl(courseDoc.sealed_group_link, secretKey);
      if (revealed) normalized.courseGroupLink = revealed;
    }

    if (normalized.paymentPlan === 'installment' && normalized.installmentStage !== 'balance') {
      let balanceKobo = normalized.balanceKobo || 0;
      if (balanceKobo <= 0 && normalized.codeUsed) {
        const codeDoc = await fetchFirestoreDoc('accessCodes', normalized.codeUsed.toUpperCase());
        if (codeDoc) {
          balanceKobo =
            Number(codeDoc.balanceKobo) || parseNairaStringToKobo(codeDoc.balanceLabel);
        }
      }
      if (balanceKobo <= 0 && courseDoc) {
        const pricing = (courseDoc.pricing && typeof courseDoc.pricing === 'object'
          ? courseDoc.pricing
          : {}) as Record<string, unknown>;
        const standardKobo = parseNairaStringToKobo(pricing.ngn_standard);
        balanceKobo =
          parseNairaStringToKobo(pricing.ngn_balance) ||
          Math.max(0, standardKobo - normalized.amountSubunit);
      }

      const settled = await findBalanceSettlement(normalized.reference, secretKey);
      const balanceFormatted = formatPaystackAmount(balanceKobo, normalized.currency);
      normalized.balanceKobo = balanceKobo;
      normalized.balanceLabel = settled ? '₦0 (Settled)' : balanceFormatted;
      normalized.installmentSummary = {
        balanceKobo,
        balanceFormatted,
        balancePaid: Boolean(settled),
        balanceReference: settled?.reference,
        balancePaidAt: settled?.paidAt,
        maskedEmail: maskEmail(normalized.email),
      };
    }

    sendJson(res, 200, {
      configured: true,
      verified: true,
      transaction: normalized,
    });
  } catch {
    sendJson(res, 502, {
      configured: true,
      verified: false,
      message: 'Unable to reach Paystack verification service.',
    });
  }
}

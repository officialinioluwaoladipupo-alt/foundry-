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
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as FirebaseAppletConfig;
      if (parsed.projectId && parsed.firestoreDatabaseId) {
        return {
          projectId: parsed.projectId,
          firestoreDatabaseId: parsed.firestoreDatabaseId,
        };
      }
    }
  } catch {
    // Fallback below
  }
  return {
    projectId: 'principal-day-6n50x',
    firestoreDatabaseId: 'ai-studio-828fb813-d332-40e7-ba2a-d3c50805d834',
  };
}

const fbConfig = loadFirebaseConfig();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: fbConfig.projectId });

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
  balanceRemaining?: string;
  balanceLabel?: string;
  balanceKobo?: number;
  installmentSummary?: InstallmentSummary;
  codeUsed?: string;
  level?: string;
  schoolOrStudio?: string;
  projectsReady?: string;
  courseGroupLink?: string;
}

const webhookCache = new Map<string, VerifiedPaystackTx>();
const MAX_WEBHOOK_CACHE = 200;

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
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbConfig.projectId)}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/${collectionName}/${encodeURIComponent(docId)}`;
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

function sealGroupUrl(groupUrl: string, secretKey: string): string {
  const key = crypto.createHash('sha256').update(`${secretKey}:foundry-group-seal`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(groupUrl, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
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

function resolveCallbackOrigin(req: Request): string {
  const rawOrigin = req.headers.origin;
  if (rawOrigin) {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Continue
    }
  }
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost) || req.headers.host || '';
  if (host) {
    const proto = host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  return process.env.APP_URL?.trim() || 'https://foundry.ivostudio.com.ng';
}

async function checkPaystackRedemptions(
  code: string,
  email: string,
  courseId: string,
  secretKey: string
): Promise<{ codeCount: number; emailAlreadyPaidWithCode: boolean }> {
  try {
    const res = await fetch('https://api.paystack.co/transaction?status=success&perPage=100', {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    if (!res.ok) return { codeCount: 0, emailAlreadyPaidWithCode: false };
    const json = (await res.json()) as {
      status?: boolean;
      data?: Array<{
        customer?: { email?: string };
        metadata?: Record<string, unknown>;
      }>;
    };
    if (!json.status || !Array.isArray(json.data)) {
      return { codeCount: 0, emailAlreadyPaidWithCode: false };
    }
    let codeCount = 0;
    let emailAlreadyPaidWithCode = false;
    const normalizedEmail = email.toLowerCase();
    for (const tx of json.data) {
      const stage =
        typeof tx.metadata?.installmentStage === 'string'
          ? tx.metadata.installmentStage.trim()
          : '';
      if (stage === 'balance') continue;

      const txCode =
        typeof tx.metadata?.codeUsed === 'string' ? tx.metadata.codeUsed.trim().toUpperCase() : '';
      const txCourse =
        typeof tx.metadata?.courseId === 'string' ? tx.metadata.courseId.trim() : '';
      const txEmail =
        typeof tx.customer?.email === 'string' ? tx.customer.email.trim().toLowerCase() : '';
      if (txCode === code) {
        codeCount += 1;
        if (normalizedEmail && txEmail === normalizedEmail && txCourse === courseId) {
          emailAlreadyPaidWithCode = true;
        }
      }
    }
    return { codeCount, emailAlreadyPaidWithCode };
  } catch {
    return { codeCount: 0, emailAlreadyPaidWithCode: false };
  }
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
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

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clamp(value: string, max: number): string {
  return (value || '').trim().slice(0, max);
}

async function persistWebhookEnrollmentToFirestore(
  txData: Record<string, unknown>
): Promise<boolean> {
  const rawRef = typeof txData.reference === 'string' ? txData.reference.trim() : '';
  if (!/^[a-zA-Z0-9_.-]{4,100}$/.test(rawRef)) return false;

  const metadata = (txData.metadata && typeof txData.metadata === 'object'
    ? txData.metadata
    : {}) as Record<string, unknown>;
  const customer = (txData.customer && typeof txData.customer === 'object'
    ? txData.customer
    : {}) as Record<string, unknown>;

  const courseId = typeof metadata.courseId === 'string' ? metadata.courseId.trim() : '';
  const cohortId =
    typeof metadata.cohortId === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(metadata.cohortId.trim())
      ? metadata.cohortId.trim()
      : 'cohort-1';
  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(courseId)) return false;

  const expectedSubunit = Number(metadata.expectedAmountSubunit) || 0;
  const actualSubunit = Number(txData.amount) || 0;
  if (actualSubunit <= 0 || (expectedSubunit > 0 && actualSubunit < expectedSubunit)) {
    return false;
  }

  const emailRaw = typeof customer.email === 'string' ? customer.email.trim() : '';
  const safeEmail = emailRaw.length >= 5 ? clamp(emailRaw, 160) : 'buyer@paystack.co';
  const first = typeof customer.first_name === 'string' ? customer.first_name.trim() : '';
  const last = typeof customer.last_name === 'string' ? customer.last_name.trim() : '';
  const nameCandidate =
    `${first} ${last}`.trim() ||
    (typeof metadata.name === 'string' ? metadata.name.trim() : '') ||
    safeEmail.split('@')[0];
  const safeName = nameCandidate.length >= 2 ? clamp(nameCandidate, 80) : 'Foundry Student';

  const phoneRaw =
    (typeof customer.phone === 'string' ? customer.phone.trim() : '') ||
    (typeof metadata.whatsapp === 'string' ? metadata.whatsapp.trim() : '');
  const safePhone = phoneRaw.length >= 6 ? clamp(phoneRaw, 30) : 'Provided at Paystack';

  const levelRaw = typeof metadata.level === 'string' ? metadata.level.trim() : '';
  const safeLevel = levelRaw.length >= 2 ? clamp(levelRaw, 60) : 'Student';

  const schoolRaw =
    typeof metadata.schoolOrStudio === 'string' ? metadata.schoolOrStudio.trim() : '';
  const safeSchool = schoolRaw.length >= 2 ? clamp(schoolRaw, 120) : 'Paystack Checkout';

  const projectsRaw =
    typeof metadata.projectsReady === 'string' ? metadata.projectsReady.trim() : '';
  const safeProjects = projectsRaw.length >= 1 ? clamp(projectsRaw, 30) : '3';

  const paymentPlan = metadata.paymentPlan === 'installment' ? 'installment' : 'full';
  const rawStage = typeof metadata.installmentStage === 'string' ? metadata.installmentStage : '';
  const installmentStage: 'full' | 'deposit' | 'balance' =
    rawStage === 'balance'
      ? 'balance'
      : rawStage === 'deposit' || paymentPlan === 'installment'
        ? 'deposit'
        : 'full';

  const paymentStatus =
    paymentPlan === 'full' || installmentStage === 'balance' ? 'confirmed' : 'deposit_paid';

  const rawTierType = typeof metadata.tierType === 'string' ? metadata.tierType.trim() : 'paystack';
  const allowedTierTypes = [
    'standard_full',
    'early_bird_full',
    'standard_installment',
    'early_bird_installment',
    'paystack',
  ];
  const tierType = allowedTierTypes.includes(rawTierType) ? rawTierType : 'paystack';
  const tierNameRaw =
    typeof metadata.tierName === 'string' && metadata.tierName.trim().length >= 2
      ? metadata.tierName.trim()
      : 'Paystack Confirmed';
  const safeTierName = clamp(tierNameRaw, 60);

  const currency = typeof txData.currency === 'string' ? txData.currency : 'NGN';
  const amountPaid = clamp(formatPaystackAmount(actualSubunit, currency), 40);

  const enrollmentId = sanitizeId(`enr_paystack_${rawRef}`);
  const userId = sanitizeId(`paystack_${rawRef}`);
  const docName = `projects/${fbConfig.projectId}/databases/${fbConfig.firestoreDatabaseId}/documents/enrollments/${enrollmentId}`;

  const fields: Record<string, unknown> = {
    userId: { stringValue: userId },
    cohortId: { stringValue: cohortId },
    courseId: { stringValue: courseId },
    tierId: { stringValue: clamp(tierType, 40) },
    tierName: { stringValue: safeTierName },
    tierType: { stringValue: tierType },
    isWaitlisted: { booleanValue: Boolean(metadata.isWaitlisted) },
    name: { stringValue: safeName },
    email: { stringValue: safeEmail },
    whatsapp: { stringValue: safePhone },
    level: { stringValue: safeLevel },
    schoolOrStudio: { stringValue: safeSchool },
    projectsReady: { stringValue: safeProjects },
    paymentPlan: { stringValue: paymentPlan },
    paymentStatus: { stringValue: paymentStatus },
    installmentStage: { stringValue: installmentStage },
    paymentReference: { stringValue: clamp(rawRef, 100) },
    amountPaid: { stringValue: amountPaid },
    acceptedTerms: { booleanValue: true },
  };

  if (typeof metadata.codeUsed === 'string' && metadata.codeUsed.trim()) {
    fields.accessCodeUsed = { stringValue: clamp(metadata.codeUsed.trim().toUpperCase(), 64) };
  }
  if (typeof metadata.parentReference === 'string' && metadata.parentReference.trim()) {
    fields.parentReference = { stringValue: clamp(metadata.parentReference.trim(), 100) };
  }
  if (installmentStage === 'balance') {
    fields.balanceRemaining = { stringValue: '₦0 (Settled)' };
  } else if (typeof metadata.balanceLabel === 'string' && metadata.balanceLabel.trim()) {
    fields.balanceRemaining = { stringValue: clamp(metadata.balanceLabel.trim(), 40) };
  }

  try {
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbConfig.projectId)}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents:commit`;
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        writes: [
          {
            update: { name: docName, fields },
            currentDocument: { exists: false },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ],
      }),
    });

    if (res.ok) return true;
    if (res.status === 400 || res.status === 409) {
      const errText = await res.text();
      if (errText.includes('ALREADY_EXISTS') || errText.includes('FAILED_PRECONDITION')) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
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
    balanceRemaining:
      installmentStage === 'balance'
        ? '₦0 (Settled)'
        : typeof metadata.balanceLabel === 'string' && metadata.balanceLabel
          ? metadata.balanceLabel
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
    async (req: Request, res: Response) => {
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
        let synced = false;
        if (event.event === 'charge.success' && event.data) {
          const ref = typeof event.data.reference === 'string' ? event.data.reference.trim() : '';
          if (/^[a-zA-Z0-9_.-]{4,100}$/.test(ref)) {
            const verifyRes = await fetch(
              `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
              {
                method: 'GET',
                headers: {
                  Authorization: `Bearer ${secretKey}`,
                  Accept: 'application/json',
                },
              }
            );
            if (verifyRes.ok) {
              const verifyJson = (await verifyRes.json()) as {
                status?: boolean;
                data?: Record<string, unknown>;
              };
              if (verifyJson.status && verifyJson.data && verifyJson.data.status === 'success') {
                const normalized = normalizePaystackData(verifyJson.data);
                if (normalized) cacheWebhookTx(normalized);
                synced = await persistWebhookEnrollmentToFirestore(verifyJson.data);
              }
            }
          }
        }
        res.status(200).json({ received: true, synced });
      } catch {
        res.status(400).json({ received: false });
      }
    }
  );

  app.use(express.json({ limit: '100kb' }));

  // Admin-only: Seal paid course group link with AES-256-GCM
  app.post('/api/paystack/seal-group', async (req: Request, res: Response) => {
    const isAdmin = await verifyAdminBearer(req);
    if (!isAdmin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }

    const rawUrl = typeof req.body?.groupUrl === 'string' ? req.body.groupUrl.trim() : '';
    if (rawUrl.length < 8 || rawUrl.length > 300) {
      res.status(400).json({ error: 'Invalid course group URL.' });
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).json({ error: 'Group URL must start with https:// or http://.' });
        return;
      }
    } catch {
      res.status(400).json({ error: 'Invalid course group URL format.' });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      res.json({ configured: false, sealedGroupLink: '' });
      return;
    }

    res.json({ configured: true, sealedGroupLink: sealGroupUrl(rawUrl, secretKey) });
  });

  // Public: Validate waitlist / installment access code
  app.post('/api/paystack/validate-code', async (req: Request, res: Response) => {
    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';

    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) || !/^[A-Z0-9_-]{4,40}$/.test(rawCode)) {
      res.json({ valid: false, message: 'Enter a valid course code.' });
      return;
    }

    const codeDoc = await fetchFirestoreDoc('accessCodes', rawCode);
    if (!codeDoc || codeDoc.active !== true || codeDoc.courseId !== courseId) {
      res.json({ valid: false, message: 'Invalid or inactive code for this course.' });
      return;
    }

    const maxUses = typeof codeDoc.maxUses === 'number' ? codeDoc.maxUses : 0;
    const storedUsed = typeof codeDoc.usedCount === 'number' ? codeDoc.usedCount : 0;
    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    const liveStats =
      maxUses > 0 && secretKey
        ? await checkPaystackRedemptions(rawCode, '', courseId, secretKey)
        : { codeCount: 0, emailAlreadyPaidWithCode: false };

    if (maxUses > 0 && Math.max(storedUsed, liveStats.codeCount) >= maxUses) {
      res.json({ valid: false, message: 'This access code has reached its seat limit.' });
      return;
    }

    const balanceLabel = String(codeDoc.balanceLabel || '');
    const balanceKobo =
      (typeof codeDoc.balanceKobo === 'number' && codeDoc.balanceKobo > 0
        ? codeDoc.balanceKobo
        : parseNairaStringToKobo(balanceLabel)) || 0;

    res.json({
      valid: true,
      code: String(codeDoc.code || rawCode),
      tierType: String(codeDoc.tierType || 'early_bird_full'),
      isWaitlisted: Boolean(codeDoc.isWaitlisted),
      paymentPlan: codeDoc.paymentPlan === 'installment' ? 'installment' : 'full',
      amountLabel: String(codeDoc.amountLabel || ''),
      balanceLabel,
      balanceKobo,
      amountKobo: Number(codeDoc.amountKobo) || 0,
      paystackFallbackUrl:
        typeof codeDoc.paystackFallbackUrl === 'string' ? codeDoc.paystackFallbackUrl : '',
    });
  });

  // Public: Initialize authoritative Paystack checkout (new enrollment or Part 2 installment balance)
  app.post('/api/paystack/initialize', async (req: Request, res: Response) => {
    if (req.body?.mode === 'balance') {
      const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
      const cohortIdInput = typeof req.body?.cohortId === 'string' ? req.body.cohortId.trim() : '';
      const depositReference =
        typeof req.body?.depositReference === 'string' ? req.body.depositReference.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 160) : '';

      if (
        !/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) ||
        !/^[a-zA-Z0-9_.-]{4,100}$/.test(depositReference) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        req.body?.acceptedTerms !== true
      ) {
        res.status(400).json({
          error: 'Enter a valid Paystack deposit reference, matching email, and confirm terms.',
        });
        return;
      }

      const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
      const courseDoc = await fetchFirestoreDoc('courses', courseId);
      if (!courseDoc || courseDoc.published !== true) {
        res.status(404).json({ error: 'Course is not available for balance settlement.' });
        return;
      }

      const pricing = (courseDoc.pricing && typeof courseDoc.pricing === 'object'
        ? courseDoc.pricing
        : {}) as Record<string, unknown>;
      const standardKobo = parseNairaStringToKobo(pricing.ngn_standard);
      const preferStatic = Boolean(pricing.prefer_static_links);
      const staticDepositFallback =
        typeof pricing.paystack_deposit_url === 'string' ? pricing.paystack_deposit_url.trim() : '';

      if (!secretKey) {
        if (preferStatic && /^https?:\/\//i.test(staticDepositFallback)) {
          res.json({
            mode: 'static',
            configured: false,
            checkoutUrl: staticDepositFallback,
            paymentPlan: 'installment',
            installmentStage: 'balance',
          });
          return;
        }
        res.json({
          mode: 'unconfigured',
          configured: false,
          message:
            'Paystack secret key must be configured before verifying and collecting second-installment balances.',
        });
        return;
      }

      try {
        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(depositReference)}`,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
          }
        );
        const verifyJson = (await verifyRes.json()) as {
          status?: boolean;
          data?: Record<string, unknown>;
        };
        if (!verifyRes.ok || !verifyJson.status || !verifyJson.data || verifyJson.data.status !== 'success') {
          res.status(400).json({
            error: 'We could not find a successful Paystack deposit matching that reference.',
          });
          return;
        }

        const depositData = verifyJson.data;
        const depositMeta = (depositData.metadata && typeof depositData.metadata === 'object'
          ? depositData.metadata
          : {}) as Record<string, unknown>;
        const depositCustomer = (depositData.customer && typeof depositData.customer === 'object'
          ? depositData.customer
          : {}) as Record<string, unknown>;

        const depositCourseId =
          typeof depositMeta.courseId === 'string' ? depositMeta.courseId.trim() : '';
        if (depositCourseId && depositCourseId !== courseId) {
          res.status(400).json({
            error: 'That Paystack deposit reference belongs to a different course.',
          });
          return;
        }
        if (depositMeta.installmentStage === 'balance') {
          res.status(400).json({
            error: 'That reference is already a completed second-installment settlement.',
          });
          return;
        }
        if (depositMeta.paymentPlan !== 'installment') {
          res.status(400).json({
            error: 'That Paystack payment was already completed in full—no balance is owed.',
          });
          return;
        }

        const depositEmail =
          typeof depositCustomer.email === 'string' ? depositCustomer.email.trim() : '';
        if (!depositEmail || depositEmail.toLowerCase() !== email.toLowerCase()) {
          res.status(403).json({
            error: 'Email address does not match the original deposit receipt on Paystack.',
          });
          return;
        }

        const existingSettlement = await findBalanceSettlement(depositReference, secretKey);
        if (existingSettlement) {
          res.status(400).json({
            error: `This installment balance has already been paid in full (Ref: ${existingSettlement.reference}).`,
          });
          return;
        }

        const depositAmountKobo = Number(depositData.amount) || 0;
        const codeUsed =
          typeof depositMeta.codeUsed === 'string' ? depositMeta.codeUsed.trim().toUpperCase() : '';
        let balanceKobo = Number(depositMeta.balanceKobo) || 0;
        if (balanceKobo <= 0 && codeUsed) {
          const codeDoc = await fetchFirestoreDoc('accessCodes', codeUsed);
          if (codeDoc) {
            balanceKobo =
              Number(codeDoc.balanceKobo) || parseNairaStringToKobo(codeDoc.balanceLabel);
          }
        }
        if (balanceKobo <= 0) {
          balanceKobo =
            parseNairaStringToKobo(pricing.ngn_balance) ||
            Math.max(0, standardKobo - depositAmountKobo);
        }
        if (balanceKobo < 10000) {
          res.status(400).json({ error: 'Unable to determine a valid remaining balance amount.' });
          return;
        }

        const resolvedCohortId =
          typeof depositMeta.cohortId === 'string' &&
          /^[a-zA-Z0-9_-]{2,64}$/.test(depositMeta.cohortId.trim())
            ? depositMeta.cohortId.trim()
            : /^[a-zA-Z0-9_-]{2,64}$/.test(cohortIdInput)
              ? cohortIdInput
              : 'cohort-1';
        const baseTierName =
          typeof depositMeta.tierName === 'string' && depositMeta.tierName.trim()
            ? depositMeta.tierName.trim()
            : 'Installment';
        const balanceTierName = `${baseTierName} · Final Balance`.slice(0, 60);
        const tierType =
          typeof depositMeta.tierType === 'string' ? depositMeta.tierType : 'standard_installment';
        const isWaitlisted = Boolean(depositMeta.isWaitlisted);
        const callbackUrl = `${resolveCallbackOrigin(req)}/#/onboarding`;

        const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            email: depositEmail,
            amount: balanceKobo,
            currency: 'NGN',
            callback_url: callbackUrl,
            metadata: {
              courseId,
              cohortId: resolvedCohortId,
              tierType,
              tierName: balanceTierName,
              isWaitlisted,
              paymentPlan: 'installment',
              installmentStage: 'balance',
              parentReference: depositReference,
              balanceKobo: 0,
              balanceLabel: '₦0 (Settled)',
              codeUsed,
              expectedAmountSubunit: balanceKobo,
              name:
                typeof depositMeta.name === 'string' && depositMeta.name.trim()
                  ? depositMeta.name.trim()
                  : `${String(depositCustomer.first_name || '')} ${String(depositCustomer.last_name || '')}`.trim() ||
                    'Foundry Student',
              whatsapp:
                typeof depositMeta.whatsapp === 'string' && depositMeta.whatsapp.trim()
                  ? depositMeta.whatsapp.trim()
                  : typeof depositCustomer.phone === 'string'
                    ? depositCustomer.phone.trim()
                    : '',
              level: typeof depositMeta.level === 'string' ? depositMeta.level : 'Student',
              schoolOrStudio:
                typeof depositMeta.schoolOrStudio === 'string'
                  ? depositMeta.schoolOrStudio
                  : 'Paystack Checkout',
              projectsReady:
                typeof depositMeta.projectsReady === 'string' ? depositMeta.projectsReady : '3',
            },
          }),
        });

        const initJson = (await initRes.json()) as {
          status?: boolean;
          message?: string;
          data?: { authorization_url?: string; reference?: string };
        };

        if (!initRes.ok || !initJson.status || !initJson.data?.authorization_url) {
          res.status(502).json({
            error: initJson.message || 'Unable to start Paystack balance payment session.',
          });
          return;
        }

        res.json({
          mode: 'dynamic',
          configured: true,
          checkoutUrl: initJson.data.authorization_url,
          reference: initJson.data.reference,
          tierType,
          isWaitlisted,
          paymentPlan: 'installment',
          installmentStage: 'balance',
        });
      } catch {
        res.status(502).json({ error: 'Unable to initialize balance checkout right now.' });
      }
      return;
    }

    const courseId = typeof req.body?.courseId === 'string' ? req.body.courseId.trim() : '';
    const cohortId = typeof req.body?.cohortId === 'string' ? req.body.cohortId.trim() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 160) : '';
    const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim().slice(0, 30) : '';
    const level = typeof req.body?.level === 'string' ? req.body.level.trim().slice(0, 60) : 'Student';
    const schoolOrStudio =
      typeof req.body?.schoolOrStudio === 'string' ? req.body.schoolOrStudio.trim().slice(0, 120) : '';
    const projectsReady =
      typeof req.body?.projectsReady === 'string' ? req.body.projectsReady.trim().slice(0, 30) : '3';

    if (
      !/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(cohortId) ||
      name.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      whatsapp.length < 6 ||
      schoolOrStudio.length < 2 ||
      req.body?.acceptedTerms !== true
    ) {
      res.status(400).json({ error: 'Please complete all required checkout fields.' });
      return;
    }

    if (code && !/^[A-Z0-9_-]{4,40}$/.test(code)) {
      res.status(400).json({ error: 'Invalid access code format.' });
      return;
    }

    const courseDoc = await fetchFirestoreDoc('courses', courseId);
    if (!courseDoc || courseDoc.published !== true) {
      res.status(404).json({ error: 'Course is not available for enrollment.' });
      return;
    }

    const courseStatus = String(courseDoc.status || '');
    if (!['early_bird', 'standard', 'self_paced'].includes(courseStatus)) {
      res.status(400).json({ error: 'Enrollment is not currently open for this course.' });
      return;
    }

    const pricing = (courseDoc.pricing && typeof courseDoc.pricing === 'object'
      ? courseDoc.pricing
      : {}) as Record<string, unknown>;
    const standardKobo = parseNairaStringToKobo(pricing.ngn_standard);
    const preferStatic = Boolean(pricing.prefer_static_links);

    let tierType:
      | 'standard_full'
      | 'early_bird_full'
      | 'standard_installment'
      | 'early_bird_installment' = 'standard_full';
    let tierName = courseStatus === 'self_paced' ? 'Self-Paced Edition' : 'Standard';
    let isWaitlisted = false;
    let paymentPlan: 'full' | 'installment' = 'full';
    let installmentStage: 'full' | 'deposit' = 'full';
    let amountKobo = standardKobo;
    let balanceKobo = 0;
    let balanceLabel = '';
    let fallbackUrl =
      typeof pricing.paystack_standard_url === 'string' ? pricing.paystack_standard_url.trim() : '';

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();

    if (code) {
      const codeDoc = await fetchFirestoreDoc('accessCodes', code);
      if (!codeDoc || codeDoc.active !== true || codeDoc.courseId !== courseId) {
        res.status(400).json({ error: 'Invalid or inactive access code for this course.' });
        return;
      }

      const maxUses = typeof codeDoc.maxUses === 'number' ? codeDoc.maxUses : 0;
      const storedUsed = typeof codeDoc.usedCount === 'number' ? codeDoc.usedCount : 0;

      if (secretKey) {
        const stats = await checkPaystackRedemptions(code, email, courseId, secretKey);
        if (stats.emailAlreadyPaidWithCode) {
          res.status(400).json({ error: 'This email address has already redeemed this access code.' });
          return;
        }
        if (maxUses > 0 && Math.max(storedUsed, stats.codeCount) >= maxUses) {
          res.status(400).json({ error: 'This access code has reached its seat limit.' });
          return;
        }
      } else if (maxUses > 0 && storedUsed >= maxUses) {
        res.status(400).json({ error: 'This access code has reached its seat limit.' });
        return;
      }

      const docTierType = String(codeDoc.tierType || '');
      if (
        docTierType === 'early_bird_full' ||
        docTierType === 'standard_installment' ||
        docTierType === 'early_bird_installment'
      ) {
        tierType = docTierType;
      }
      isWaitlisted = Boolean(codeDoc.isWaitlisted);
      paymentPlan = codeDoc.paymentPlan === 'installment' ? 'installment' : 'full';
      installmentStage = paymentPlan === 'installment' ? 'deposit' : 'full';
      amountKobo = Number(codeDoc.amountKobo) || 0;
      if (paymentPlan === 'installment') {
        const rawBalLabel =
          typeof codeDoc.balanceLabel === 'string' ? codeDoc.balanceLabel.trim() : '';
        balanceKobo =
          (typeof codeDoc.balanceKobo === 'number' && codeDoc.balanceKobo > 0
            ? codeDoc.balanceKobo
            : parseNairaStringToKobo(rawBalLabel)) ||
          parseNairaStringToKobo(pricing.ngn_balance) ||
          Math.max(0, standardKobo - amountKobo);
        balanceLabel = rawBalLabel || (balanceKobo > 0 ? formatPaystackAmount(balanceKobo, 'NGN') : '');
      }
      fallbackUrl =
        typeof codeDoc.paystackFallbackUrl === 'string' ? codeDoc.paystackFallbackUrl.trim() : '';
      tierName =
        tierType === 'early_bird_full'
          ? 'Waitlist Early-Bird'
          : tierType === 'early_bird_installment'
            ? 'Waitlist Installment Deposit'
            : 'Standard Installment Deposit';
    }

    const validFallbackUrl = /^https?:\/\//i.test(fallbackUrl) ? fallbackUrl : '';

    if (preferStatic || !secretKey) {
      if (validFallbackUrl) {
        res.json({
          mode: 'static',
          configured: Boolean(secretKey),
          checkoutUrl: validFallbackUrl,
          tierType,
          isWaitlisted,
          paymentPlan,
          installmentStage,
        });
        return;
      }
      res.json({
        mode: 'unconfigured',
        configured: false,
        message:
          'Paystack checkout is not configured yet. Add PAYSTACK_SECRET_KEY or a Paystack payment link in Admin.',
      });
      return;
    }

    if (amountKobo < 10000) {
      res.status(400).json({ error: 'Invalid course pricing configuration.' });
      return;
    }

    const callbackUrl = `${resolveCallbackOrigin(req)}/#/onboarding`;
    try {
      const initRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          email,
          amount: amountKobo,
          currency: 'NGN',
          callback_url: callbackUrl,
          metadata: {
            courseId,
            cohortId,
            tierType,
            tierName,
            isWaitlisted,
            paymentPlan,
            installmentStage,
            balanceKobo,
            balanceLabel,
            codeUsed: code || '',
            expectedAmountSubunit: amountKobo,
            name,
            whatsapp,
            level,
            schoolOrStudio,
            projectsReady,
          },
        }),
      });

      const initJson = (await initRes.json()) as {
        status?: boolean;
        message?: string;
        data?: { authorization_url?: string; reference?: string };
      };

      if (!initRes.ok || !initJson.status || !initJson.data?.authorization_url) {
        if (validFallbackUrl) {
          res.json({
            mode: 'static',
            configured: true,
            checkoutUrl: validFallbackUrl,
            tierType,
            isWaitlisted,
            paymentPlan,
            installmentStage,
          });
          return;
        }
        res.status(502).json({
          error: initJson.message || 'Unable to start Paystack checkout session.',
        });
        return;
      }

      res.json({
        mode: 'dynamic',
        configured: true,
        checkoutUrl: initJson.data.authorization_url,
        reference: initJson.data.reference,
        tierType,
        isWaitlisted,
        paymentPlan,
        installmentStage,
      });
    } catch {
      res.status(502).json({ error: 'Unable to initialize checkout right now.' });
    }
  });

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

      const metadata = (json.data.metadata && typeof json.data.metadata === 'object'
        ? json.data.metadata
        : {}) as Record<string, unknown>;
      const expectedSubunit = Number(metadata.expectedAmountSubunit) || 0;
      const actualSubunit = Number(json.data.amount) || 0;

      if (actualSubunit <= 0 || (expectedSubunit > 0 && actualSubunit < expectedSubunit)) {
        res.json({
          configured: true,
          verified: false,
          message: 'Paid amount does not match the authorized course price.',
        });
        return;
      }

      const normalized = normalizePaystackData(json.data);
      if (!normalized) {
        res.json({ configured: true, verified: false, message: 'Missing transaction details.' });
        return;
      }

      const targetCourseId =
        normalized.courseId ||
        (typeof req.body?.courseId === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(req.body.courseId)
          ? req.body.courseId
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
        'https://api.paystack.co/transaction?status=success&perPage=100',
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

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

export interface InstallmentSummary {
  balanceKobo: number;
  balanceFormatted: string;
  balancePaid: boolean;
  balanceReference?: string;
  balancePaidAt?: string;
  maskedEmail?: string;
}

export interface VerifiedPaystackTx {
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

export const ADMIN_EMAILS = [
  'officialinioluwaoladipupo@gmail.com',
  'inioluwa@ivostudio.com.ng',
];

const JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedJwks: { keys: Array<crypto.JsonWebKey & { kid?: string }>; expiresAt: number } | null =
  null;

const MAX_JSON_BODY_BYTES = 100 * 1024;
const MAX_RAW_BODY_BYTES = 256 * 1024;

export function sendJson(res: ServerResponse, statusCode: number, payload: unknown) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

export async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
      throw new Error('Request body too large.');
    }
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > MAX_JSON_BODY_BYTES) {
      throw new Error('Request body too large.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

export async function readRawBuffer(req: VercelRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    return req.body.length <= MAX_RAW_BODY_BYTES ? req.body : Buffer.alloc(0);
  }
  if (typeof req.body === 'string') {
    const buf = Buffer.from(req.body, 'utf8');
    return buf.length <= MAX_RAW_BODY_BYTES ? buf : Buffer.alloc(0);
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > MAX_RAW_BODY_BYTES) {
      throw new Error('Webhook payload too large.');
    }
    chunks.push(buf);
  }
  if (chunks.length > 0) return Buffer.concat(chunks);
  if (req.body && typeof req.body === 'object') {
    return Buffer.from(JSON.stringify(req.body), 'utf8');
  }
  return Buffer.alloc(0);
}

export function resolveFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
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
    // Fallback below
  }
  return {
    projectId: 'principal-day-6n50x',
    firestoreDatabaseId: 'ai-studio-828fb813-d332-40e7-ba2a-d3c50805d834',
  };
}

export function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const values = (v.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(values) ? values.map((item) => decodeFirestoreValue(item)) : [];
  }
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

export async function fetchFirestoreDoc(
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

async function fetchGoogleJwks(
  forceRefresh = false
): Promise<Array<crypto.JsonWebKey & { kid?: string }>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAt > now) {
    return cachedJwks.keys;
  }
  const res = await fetch(JWK_URL, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error('Unable to load Firebase public signing keys.');
  }
  const json = (await res.json()) as {
    keys?: Array<crypto.JsonWebKey & { kid?: string }>;
  };
  const keys = Array.isArray(json.keys) ? json.keys : [];
  cachedJwks = { keys, expiresAt: now + 60 * 60 * 1000 };
  return keys;
}

async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<{ email?: string; email_verified?: boolean } | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  let keys = await fetchGoogleJwks(false);
  let matchedKey = keys.find((k) => k.kid === header.kid);
  if (!matchedKey) {
    keys = await fetchGoogleJwks(true);
    matchedKey = keys.find((k) => k.kid === header.kid);
  }
  if (!matchedKey) return null;

  const publicKey = crypto.createPublicKey({ key: matchedKey, format: 'jwk' });
  const verified = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
    publicKey,
    Buffer.from(sigB64, 'base64url')
  );
  if (!verified) return null;

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return null;
  }

  return payload;
}

export async function verifyAdminBearer(req: IncomingMessage): Promise<boolean> {
  const rawHeader = req.headers.authorization;
  const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || '';
  if (!header.startsWith('Bearer ')) return false;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return false;

  try {
    const { projectId } = resolveFirebaseConfig();
    const decoded = await verifyFirebaseIdToken(token, projectId);
    if (!decoded) return false;
    const email = (decoded.email || '').toLowerCase();
    return Boolean(decoded.email_verified && ADMIN_EMAILS.includes(email));
  } catch {
    return false;
  }
}

export function parseNairaStringToKobo(priceStr: unknown): number {
  if (typeof priceStr === 'number') {
    return Number.isFinite(priceStr) && priceStr > 0 ? Math.round(priceStr * 100) : 0;
  }
  if (typeof priceStr !== 'string') return 0;
  const cleaned = priceStr.replace(/[^0-9.]/g, '');
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  const major = match ? Number(match[0]) : 0;
  if (!Number.isFinite(major) || major <= 0) return 0;
  return Math.round(major * 100);
}

export function formatPaystackAmount(amountSubunit: number, currency = 'NGN'): string {
  const major = Math.round((Number(amountSubunit) || 0) / 100);
  if ((currency || 'NGN').toUpperCase() === 'NGN') {
    return `₦${major.toLocaleString('en-NG')}`;
  }
  return `${(currency || 'USD').toUpperCase()} ${major.toLocaleString('en-US')}`;
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function sealGroupUrl(groupUrl: string, secretKey: string): string {
  const key = crypto.createHash('sha256').update(`${secretKey}:foundry-group-seal`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(groupUrl, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function unsealGroupUrl(sealed: string, secretKey: string): string | undefined {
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

const DEFAULT_APP_ORIGIN = 'https://foundry.ivostudio.com.ng';

function isAllowedCallbackOrigin(candidate: string): string | null {
  try {
    const parsed = new URL(candidate);
    if (parsed.username || parsed.password) return null;

    const host = parsed.hostname.toLowerCase();
    const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (isLocalHost) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.origin : null;
    }

    if (parsed.protocol !== 'https:') return null;

    const configuredAppUrl = process.env.APP_URL?.trim();
    if (configuredAppUrl) {
      try {
        const appParsed = new URL(configuredAppUrl);
        if (parsed.origin === appParsed.origin) return parsed.origin;
      } catch {
        // Ignore malformed APP_URL
      }
    }

    const allowedExact = new Set(['foundry.ivostudio.com.ng', 'ivostudio.com.ng']);
    const allowedSuffixes = [
      '.ivostudio.com.ng',
      '.vercel.app',
      '.run.app',
      '.web.app',
      '.firebaseapp.com',
      '.googleusercontent.com',
      '.usercontent.goog',
      '.aistudio.google.com',
    ];

    if (allowedExact.has(host) || allowedSuffixes.some((suffix) => host.endsWith(suffix))) {
      return parsed.origin;
    }

    return null;
  } catch {
    return null;
  }
}

export function resolveCallbackOrigin(req: IncomingMessage): string {
  const rawOrigin = Array.isArray(req.headers.origin)
    ? req.headers.origin[0]
    : req.headers.origin;
  if (rawOrigin) {
    const validatedOrigin = isAllowedCallbackOrigin(rawOrigin.trim());
    if (validatedOrigin) return validatedOrigin;
  }

  const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'];
  const rawHost =
    (forwardedHost ||
      (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host) ||
      '')
      .split(',')[0]
      .trim();

  if (rawHost && /^[a-zA-Z0-9.:\[\]-]{1,255}$/.test(rawHost)) {
    const hostnameOnly = rawHost.split(':')[0].toLowerCase();
    const proto =
      hostnameOnly === 'localhost' || hostnameOnly === '127.0.0.1' || hostnameOnly === '[::1]'
        ? 'http'
        : 'https';
    const validatedHostOrigin = isAllowedCallbackOrigin(`${proto}://${rawHost}`);
    if (validatedHostOrigin) return validatedHostOrigin;
  }

  const configuredOrigin = process.env.APP_URL?.trim();
  if (configuredOrigin) {
    try {
      const parsed = new URL(configuredOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fallback below
    }
  }
  return DEFAULT_APP_ORIGIN;
}

function computeMinimumCourseFeeKobo(courseDoc: Record<string, unknown>): number {
  const pricing = (courseDoc.pricing && typeof courseDoc.pricing === 'object'
    ? courseDoc.pricing
    : {}) as Record<string, unknown>;
  const status = String(courseDoc.status || '');
  const standardKobo = parseNairaStringToKobo(pricing.ngn_standard);
  const earlyBirdKobo =
    status === 'early_bird' ? parseNairaStringToKobo(pricing.ngn_early_bird) : 0;
  const depositKobo =
    pricing.show_installments && status !== 'self_paced'
      ? parseNairaStringToKobo(pricing.ngn_deposit)
      : 0;

  const candidates = [standardKobo, earlyBirdKobo, depositKobo].filter((val) => val >= 10000);
  return candidates.length > 0 ? Math.min(...candidates) : 0;
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clamp(value: string, max: number): string {
  return (value || '').trim().slice(0, max);
}

export function normalizePaystackData(data: Record<string, unknown>): VerifiedPaystackTx | null {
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

export async function fetchAllPaystackSuccessTransactions(
  secretKey: string,
  maxPages = 10
): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  data: Array<Record<string, unknown>>;
}> {
  const all: Array<Record<string, unknown>> = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await fetch(
      `https://api.paystack.co/transaction?status=success&perPage=100&page=${page}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: 'application/json',
        },
      }
    );
    const json = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: Array<Record<string, unknown>>;
      meta?: { pageCount?: number };
    };
    if (!res.ok || !json.status) {
      if (page === 1) {
        return {
          ok: false,
          statusCode: res.status || 502,
          error: json.message || `Paystack API returned HTTP ${res.status}.`,
          data: [],
        };
      }
      break;
    }
    const items = Array.isArray(json.data) ? json.data : [];
    all.push(...items);
    const pageCount = Number(json.meta?.pageCount) || 0;
    if (items.length < 100 || (pageCount > 0 && page >= pageCount)) {
      break;
    }
  }
  return { ok: true, statusCode: 200, data: all };
}

export async function checkPaystackRedemptions(
  code: string,
  email: string,
  courseId: string,
  secretKey: string
): Promise<{ codeCount: number; emailAlreadyPaidWithCode: boolean }> {
  try {
    const fetched = await fetchAllPaystackSuccessTransactions(secretKey, 10);
    if (!fetched.ok) return { codeCount: 0, emailAlreadyPaidWithCode: false };

    let codeCount = 0;
    let emailAlreadyPaidWithCode = false;
    const normalizedEmail = email.toLowerCase();
    for (const tx of fetched.data) {
      const metadata = (tx.metadata && typeof tx.metadata === 'object'
        ? tx.metadata
        : {}) as Record<string, unknown>;
      const customer = (tx.customer && typeof tx.customer === 'object'
        ? tx.customer
        : {}) as Record<string, unknown>;

      const stage =
        typeof metadata.installmentStage === 'string' ? metadata.installmentStage.trim() : '';
      if (stage === 'balance') continue;

      const txCode =
        typeof metadata.codeUsed === 'string' ? metadata.codeUsed.trim().toUpperCase() : '';
      const txCourse =
        typeof metadata.courseId === 'string' ? metadata.courseId.trim() : '';
      const txEmail =
        typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : '';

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

export async function findBalanceSettlement(
  depositRef: string,
  secretKey: string
): Promise<{ reference: string; paidAt: string } | null> {
  try {
    const fetched = await fetchAllPaystackSuccessTransactions(secretKey, 10);
    if (!fetched.ok) return null;

    for (const tx of fetched.data) {
      const metadata = (tx.metadata && typeof tx.metadata === 'object'
        ? tx.metadata
        : {}) as Record<string, unknown>;
      const stage =
        typeof metadata.installmentStage === 'string' ? metadata.installmentStage : '';
      const parentRef =
        typeof metadata.parentReference === 'string' ? metadata.parentReference.trim() : '';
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

export async function persistVerifiedEnrollmentToFirestore(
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
  const currency = typeof txData.currency === 'string' ? txData.currency.trim().toUpperCase() : '';
  if (currency !== 'NGN' || actualSubunit <= 0) {
    return false;
  }
  if (expectedSubunit > 0 && actualSubunit < expectedSubunit) {
    return false;
  }

  const [courseDoc, cohortDoc] = await Promise.all([
    fetchFirestoreDoc('courses', courseId),
    fetchFirestoreDoc('cohorts', cohortId),
  ]);
  if (!courseDoc || courseDoc.published !== true) {
    return false;
  }
  if (cohortDoc && cohortDoc.courseId !== courseId) {
    return false;
  }
  if (expectedSubunit <= 0) {
    const minCourseFeeKobo = computeMinimumCourseFeeKobo(courseDoc);
    if (minCourseFeeKobo <= 0 || actualSubunit < minCourseFeeKobo) {
      return false;
    }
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

  const amountPaid = clamp(formatPaystackAmount(actualSubunit, currency), 40);

  const enrollmentId = sanitizeId(`enr_paystack_${rawRef}`);
  const userId = sanitizeId(`paystack_${rawRef}`);

  const { projectId, firestoreDatabaseId } = resolveFirebaseConfig();
  const docName = `projects/${projectId}/databases/${firestoreDatabaseId}/documents/enrollments/${enrollmentId}`;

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
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:commit`;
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

async function handleBalanceCheckout(
  req: VercelRequest,
  res: ServerResponse,
  body: Record<string, unknown>
) {
  const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
  const cohortIdInput = typeof body.cohortId === 'string' ? body.cohortId.trim() : '';
  const depositReference =
    typeof body.depositReference === 'string' ? body.depositReference.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';

  if (
    !/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) ||
    !/^[a-zA-Z0-9_.-]{4,100}$/.test(depositReference) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    body.acceptedTerms !== true
  ) {
    sendJson(res, 400, {
      error: 'Enter a valid Paystack deposit reference, matching email, and confirm terms.',
    });
    return;
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  const courseDoc = await fetchFirestoreDoc('courses', courseId);
  if (!courseDoc || courseDoc.published !== true) {
    sendJson(res, 404, { error: 'Course is not available for balance settlement.' });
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
      sendJson(res, 200, {
        mode: 'static',
        configured: false,
        checkoutUrl: staticDepositFallback,
        paymentPlan: 'installment',
        installmentStage: 'balance',
      });
      return;
    }
    sendJson(res, 200, {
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
        headers: {
          Authorization: `Bearer ${secretKey}`,
          Accept: 'application/json',
        },
      }
    );
    const verifyJson = (await verifyRes.json()) as {
      status?: boolean;
      data?: Record<string, unknown>;
    };

    if (!verifyRes.ok || !verifyJson.status || !verifyJson.data || verifyJson.data.status !== 'success') {
      sendJson(res, 400, {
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
    if (!depositCourseId || depositCourseId !== courseId) {
      sendJson(res, 400, {
        error: 'That Paystack deposit reference belongs to a different course.',
      });
      return;
    }

    const depositCurrency =
      typeof depositData.currency === 'string' ? depositData.currency.trim().toUpperCase() : '';
    if (depositCurrency !== 'NGN') {
      sendJson(res, 400, {
        error: 'Only NGN installment deposits can be settled through this checkout.',
      });
      return;
    }

    if (depositMeta.installmentStage === 'balance') {
      sendJson(res, 400, {
        error: 'That reference is already a completed second-installment settlement.',
      });
      return;
    }

    if (depositMeta.paymentPlan !== 'installment') {
      sendJson(res, 400, {
        error: 'That Paystack payment was already completed in full—no balance is owed.',
      });
      return;
    }

    const depositEmail =
      typeof depositCustomer.email === 'string' ? depositCustomer.email.trim() : '';
    if (!depositEmail || depositEmail.toLowerCase() !== email.toLowerCase()) {
      sendJson(res, 403, {
        error: 'Email address does not match the original deposit receipt on Paystack.',
      });
      return;
    }

    const existingBalanceRef = await findBalanceSettlement(depositReference, secretKey);
    if (existingBalanceRef) {
      sendJson(res, 400, {
        error: `This installment balance has already been paid in full (Ref: ${existingBalanceRef.reference}).`,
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
      sendJson(res, 400, { error: 'Unable to determine a valid remaining balance amount.' });
      return;
    }

    const resolvedCohortId =
      typeof depositMeta.cohortId === 'string' &&
      /^[a-zA-Z0-9_-]{2,64}$/.test(depositMeta.cohortId.trim())
        ? depositMeta.cohortId.trim()
        : /^[a-zA-Z0-9_-]{2,64}$/.test(cohortIdInput)
          ? cohortIdInput
          : 'cohort-1';

    const cohortDoc = await fetchFirestoreDoc('cohorts', resolvedCohortId);
    if (cohortDoc && cohortDoc.courseId !== courseId) {
      sendJson(res, 400, { error: 'Cohort does not match the selected course.' });
      return;
    }

    const baseTierName =
      typeof depositMeta.tierName === 'string' && depositMeta.tierName.trim()
        ? depositMeta.tierName.trim()
        : 'Installment';
    const balanceTierName = `${baseTierName} · Final Balance`.slice(0, 60);
    const tierType =
      typeof depositMeta.tierType === 'string' ? depositMeta.tierType : 'standard_installment';
    const isWaitlisted = Boolean(depositMeta.isWaitlisted);

    const callbackOrigin = resolveCallbackOrigin(req);
    const callbackUrl = `${callbackOrigin}/onboarding?course=${encodeURIComponent(courseId)}`;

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
      sendJson(res, 502, {
        error: initJson.message || 'Unable to start Paystack balance payment session.',
      });
      return;
    }

    sendJson(res, 200, {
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
    sendJson(res, 502, { error: 'Unable to initialize balance checkout right now.' });
  }
}

export async function handleInitializeRequest(req: VercelRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid request body.' });
    return;
  }

  if (body.mode === 'balance') {
    await handleBalanceCheckout(req, res, body);
    return;
  }

  const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
  const cohortId = typeof body.cohortId === 'string' ? body.cohortId.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
  const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim().slice(0, 30) : '';
  const level = typeof body.level === 'string' ? body.level.trim().slice(0, 60) : 'Student';
  const schoolOrStudio =
    typeof body.schoolOrStudio === 'string' ? body.schoolOrStudio.trim().slice(0, 120) : '';
  const projectsReady =
    typeof body.projectsReady === 'string' ? body.projectsReady.trim().slice(0, 30) : '3';
  const requestedPaymentPlan = body.paymentPlan === 'installment' ? 'installment' : 'full';

  if (
    !/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) ||
    !/^[a-zA-Z0-9_-]{2,64}$/.test(cohortId) ||
    name.length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    whatsapp.length < 6 ||
    schoolOrStudio.length < 2 ||
    body.acceptedTerms !== true
  ) {
    sendJson(res, 400, { error: 'Please complete all required checkout fields.' });
    return;
  }

  if (code && !/^[A-Z0-9_-]{4,40}$/.test(code)) {
    sendJson(res, 400, { error: 'Invalid access code format.' });
    return;
  }

  try {
    const [courseDoc, cohortDoc] = await Promise.all([
      fetchFirestoreDoc('courses', courseId),
      fetchFirestoreDoc('cohorts', cohortId),
    ]);

    if (!courseDoc || courseDoc.published !== true) {
      sendJson(res, 404, { error: 'Course is not available for enrollment.' });
      return;
    }

    const courseStatus = String(courseDoc.status || '');
    if (!['early_bird', 'standard', 'self_paced'].includes(courseStatus)) {
      sendJson(res, 400, { error: 'Enrollment is not currently open for this course.' });
      return;
    }

    // Live cohort ownership & capacity enforcement
    const isLiveCohort =
      courseDoc.delivery_mode !== 'self_paced' && courseStatus !== 'self_paced';
    if (cohortDoc && cohortDoc.courseId !== courseId) {
      sendJson(res, 400, { error: 'Selected cohort does not belong to this course.' });
      return;
    }
    if (isLiveCohort) {
      if (!cohortDoc || cohortDoc.isPublic !== true) {
        sendJson(res, 400, { error: 'Selected cohort is not available for enrollment.' });
        return;
      }
      const cohortSeatsLeft =
        typeof cohortDoc.seatsLeft === 'number' ? cohortDoc.seatsLeft : Number(cohortDoc.seatsLeft);
      if (
        cohortDoc.status === 'full' ||
        (Number.isFinite(cohortSeatsLeft) && cohortSeatsLeft <= 0)
      ) {
        sendJson(res, 400, {
          error: 'This cohort is sold out. Join the waitlist for the next cohort.',
        });
        return;
      }
    }

    const pricing = (courseDoc.pricing && typeof courseDoc.pricing === 'object'
      ? courseDoc.pricing
      : {}) as Record<string, unknown>;
    const standardKobo = parseNairaStringToKobo(pricing.ngn_standard);
    const earlyBirdKobo = parseNairaStringToKobo(pricing.ngn_early_bird);
    const depositKobo = parseNairaStringToKobo(pricing.ngn_deposit);
    const configuredBalanceKobo = parseNairaStringToKobo(pricing.ngn_balance);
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
        sendJson(res, 400, { error: 'Invalid or inactive access code for this course.' });
        return;
      }

      const maxUses = typeof codeDoc.maxUses === 'number' ? codeDoc.maxUses : 0;
      const storedUsed = typeof codeDoc.usedCount === 'number' ? codeDoc.usedCount : 0;

      if (secretKey) {
        const stats = await checkPaystackRedemptions(code, email, courseId, secretKey);
        if (stats.emailAlreadyPaidWithCode) {
          sendJson(res, 400, {
            error: 'This email address has already redeemed this access code.',
          });
          return;
        }
        if (maxUses > 0 && Math.max(storedUsed, stats.codeCount) >= maxUses) {
          sendJson(res, 400, { error: 'This access code has reached its seat limit.' });
          return;
        }
      } else if (maxUses > 0 && storedUsed >= maxUses) {
        sendJson(res, 400, { error: 'This access code has reached its seat limit.' });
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
          configuredBalanceKobo ||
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
    } else {
      // Public tier resolution: honor active early-bird status + optional public installment plan
      const cohortEarlyBird =
        cohortDoc?.earlyBird && typeof cohortDoc.earlyBird === 'object'
          ? (cohortDoc.earlyBird as Record<string, unknown>)
          : null;
      const earlyBirdSeatsLeft =
        cohortEarlyBird && typeof cohortEarlyBird.seatsLeft === 'number'
          ? cohortEarlyBird.seatsLeft
          : Number.POSITIVE_INFINITY;
      const usePublicEarlyBird =
        courseStatus === 'early_bird' && earlyBirdKobo > 0 && earlyBirdSeatsLeft > 0;

      const baseTotalKobo = usePublicEarlyBird ? earlyBirdKobo : standardKobo;
      const canUsePublicInstallment =
        requestedPaymentPlan === 'installment' &&
        Boolean(pricing.show_installments) &&
        courseStatus !== 'self_paced' &&
        depositKobo > 0 &&
        depositKobo < baseTotalKobo;

      if (canUsePublicInstallment) {
        paymentPlan = 'installment';
        installmentStage = 'deposit';
        tierType = usePublicEarlyBird ? 'early_bird_installment' : 'standard_installment';
        tierName = usePublicEarlyBird
          ? 'Early-Bird Installment Deposit'
          : 'Standard Installment Deposit';
        amountKobo = depositKobo;
        balanceKobo = usePublicEarlyBird
          ? Math.max(0, earlyBirdKobo - depositKobo)
          : configuredBalanceKobo || Math.max(0, standardKobo - depositKobo);
        balanceLabel =
          !usePublicEarlyBird &&
          typeof pricing.ngn_balance === 'string' &&
          pricing.ngn_balance.trim()
            ? pricing.ngn_balance.trim()
            : balanceKobo > 0
              ? formatPaystackAmount(balanceKobo, 'NGN')
              : '';
        if (
          typeof pricing.paystack_deposit_url === 'string' &&
          pricing.paystack_deposit_url.trim()
        ) {
          fallbackUrl = pricing.paystack_deposit_url.trim();
        }
      } else if (usePublicEarlyBird) {
        tierType = 'early_bird_full';
        tierName = 'Early-Bird';
        amountKobo = earlyBirdKobo;
        if (
          typeof pricing.paystack_early_url === 'string' &&
          pricing.paystack_early_url.trim()
        ) {
          fallbackUrl = pricing.paystack_early_url.trim();
        }
      }
    }

    const validFallbackUrl = /^https?:\/\//i.test(fallbackUrl) ? fallbackUrl : '';

    if (preferStatic || !secretKey) {
      if (validFallbackUrl) {
        sendJson(res, 200, {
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
      sendJson(res, 200, {
        mode: 'unconfigured',
        configured: false,
        message:
          'Paystack checkout is not configured yet. Add PAYSTACK_SECRET_KEY or a Paystack payment link in Admin.',
      });
      return;
    }

    if (amountKobo < 10000) {
      sendJson(res, 400, { error: 'Invalid course pricing configuration.' });
      return;
    }

    const callbackOrigin = resolveCallbackOrigin(req);
    const callbackUrl = `${callbackOrigin}/onboarding?course=${encodeURIComponent(courseId)}`;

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
      sendJson(res, 502, {
        error: initJson.message || 'Unable to start Paystack checkout session.',
      });
      return;
    }

    sendJson(res, 200, {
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
    sendJson(res, 502, { error: 'Unable to initialize checkout right now.' });
  }
}

export async function handleVerifyRequest(
  req: VercelRequest,
  res: ServerResponse,
  onVerified?: (tx: VerifiedPaystackTx) => void
) {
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
    const txCurrency =
      typeof json.data.currency === 'string' ? json.data.currency.trim().toUpperCase() : '';

    if (txCurrency !== 'NGN' || actualSubunit <= 0 || (expectedSubunit > 0 && actualSubunit < expectedSubunit)) {
      sendJson(res, 200, {
        configured: true,
        verified: false,
        message: 'Paid amount or currency does not match the authorized course price.',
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

    const bodyCourseId =
      typeof body.courseId === 'string' && /^[a-zA-Z0-9_-]{2,80}$/.test(body.courseId)
        ? body.courseId
        : '';

    if (normalized.courseId && bodyCourseId && normalized.courseId !== bodyCourseId) {
      // Trust Paystack transaction metadata courseId over query fallback
      normalized.courseId = normalized.courseId.trim();
    }

    const targetCourseId = normalized.courseId || bodyCourseId || '14-day-portfolio';
    const courseDoc = await fetchFirestoreDoc('courses', targetCourseId);
    if (!courseDoc || courseDoc.published !== true) {
      sendJson(res, 200, {
        configured: true,
        verified: false,
        message: 'Transaction course could not be matched to a published Foundry course.',
      });
      return;
    }

    if (expectedSubunit <= 0) {
      const minCourseFeeKobo = computeMinimumCourseFeeKobo(courseDoc);
      if (minCourseFeeKobo <= 0 || actualSubunit < minCourseFeeKobo) {
        sendJson(res, 200, {
          configured: true,
          verified: false,
          message: 'Paid amount does not meet the minimum authorized tuition for this course.',
        });
        return;
      }
    }

    // Record the Paystack-verified enrollment server-side immediately
    await persistVerifiedEnrollmentToFirestore(json.data);

    if (typeof courseDoc.sealed_group_link === 'string') {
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

    onVerified?.(normalized);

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

export async function handleValidateCodeRequest(req: VercelRequest, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { valid: false, message: 'Method not allowed.' });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { valid: false, message: 'Invalid request body.' });
    return;
  }

  const courseId = typeof body.courseId === 'string' ? body.courseId.trim() : '';
  const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';

  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(courseId) || !/^[A-Z0-9_-]{4,40}$/.test(rawCode)) {
    sendJson(res, 200, { valid: false, message: 'Enter a valid course code.' });
    return;
  }

  try {
    const codeDoc = await fetchFirestoreDoc('accessCodes', rawCode);
    if (!codeDoc || codeDoc.active !== true || codeDoc.courseId !== courseId) {
      sendJson(res, 200, {
        valid: false,
        message: 'Invalid or inactive code for this course.',
      });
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
      sendJson(res, 200, {
        valid: false,
        message: 'This access code has reached its seat limit.',
      });
      return;
    }

    const balanceLabel = String(codeDoc.balanceLabel || '');
    const balanceKobo =
      (typeof codeDoc.balanceKobo === 'number' && codeDoc.balanceKobo > 0
        ? codeDoc.balanceKobo
        : parseNairaStringToKobo(balanceLabel)) || 0;

    sendJson(res, 200, {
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
  } catch {
    sendJson(res, 502, {
      valid: false,
      message: 'Unable to validate access code right now.',
    });
  }
}

export async function handleTransactionsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  extraCached: VerifiedPaystackTx[] = []
) {
  try {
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
        transactions: extraCached,
      });
      return;
    }

    const fetched = await fetchAllPaystackSuccessTransactions(secretKey, 10);
    if (!fetched.ok) {
      sendJson(res, 502, {
        configured: true,
        transactions: extraCached,
        error: fetched.error || `Paystack API returned HTTP ${fetched.statusCode}.`,
      });
      return;
    }

    const merged = new Map<string, VerifiedPaystackTx>();
    for (const cachedTx of extraCached) {
      merged.set(cachedTx.reference, cachedTx);
    }
    for (const item of fetched.data) {
      const normalized = normalizePaystackData(item);
      if (normalized) merged.set(normalized.reference, normalized);
    }

    const transactions = Array.from(merged.values()).sort((a, b) =>
      b.paidAt.localeCompare(a.paidAt)
    );

    sendJson(res, 200, {
      configured: true,
      transactions,
    });
  } catch {
    sendJson(res, 502, {
      configured: true,
      transactions: extraCached,
      error: 'Failed to query Paystack transactions API.',
    });
  }
}

export async function handleSealGroupRequest(req: VercelRequest, res: ServerResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      sendJson(res, 405, { error: 'Method not allowed.' });
      return;
    }

    const isAdmin = await verifyAdminBearer(req);
    if (!isAdmin) {
      sendJson(res, 403, { error: 'Admin authorization required.' });
      return;
    }

    let body: Record<string, unknown> = {};
    try {
      body = await readJsonBody(req);
    } catch {
      sendJson(res, 400, { error: 'Invalid JSON request body.' });
      return;
    }

    const rawUrl = typeof body.groupUrl === 'string' ? body.groupUrl.trim() : '';
    if (rawUrl.length < 8 || rawUrl.length > 300) {
      sendJson(res, 400, { error: 'Invalid course group URL.' });
      return;
    }

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        sendJson(res, 400, { error: 'Group URL must start with https:// or http://.' });
        return;
      }
    } catch {
      sendJson(res, 400, { error: 'Invalid course group URL format.' });
      return;
    }

    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      sendJson(res, 200, { configured: false, sealedGroupLink: '' });
      return;
    }

    const sealedGroupLink = sealGroupUrl(rawUrl, secretKey);
    sendJson(res, 200, { configured: true, sealedGroupLink });
  } catch {
    sendJson(res, 500, { error: 'Unable to process group link seal request.' });
  }
}

export async function handleWebhookRequest(
  req: VercelRequest,
  res: ServerResponse,
  rawBodyOverride?: Buffer,
  onVerified?: (tx: VerifiedPaystackTx) => void
) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { received: false });
    return;
  }

  const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secretKey) {
    sendJson(res, 503, { received: false, message: 'PAYSTACK_SECRET_KEY not configured.' });
    return;
  }

  const rawSig = req.headers['x-paystack-signature'];
  const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
  if (typeof signature !== 'string') {
    sendJson(res, 401, { received: false });
    return;
  }

  const rawBody = rawBodyOverride ?? (await readRawBuffer(req));
  if (rawBody.length === 0) {
    sendJson(res, 400, { received: false });
    return;
  }

  const expectedHash = crypto.createHmac('sha512', secretKey).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedHash, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    sendJson(res, 401, { received: false });
    return;
  }

  try {
    const event = JSON.parse(rawBody.toString('utf8')) as {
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
            if (normalized) onVerified?.(normalized);
            synced = await persistVerifiedEnrollmentToFirestore(verifyJson.data);
          }
        }
      }
    }
    sendJson(res, 200, { received: true, synced });
  } catch {
    sendJson(res, 400, { received: false });
  }
}

import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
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

type FirestoreField = Record<string, unknown>;

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as FirestoreField;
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

async function fetchAccessCodeDoc(code: string): Promise<Record<string, unknown> | null> {
  const { projectId, firestoreDatabaseId } = resolveFirebaseConfig();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/accessCodes/${encodeURIComponent(code)}`;
  const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!res.ok) return null;
  const json = (await res.json()) as { fields?: Record<string, unknown> };
  if (!json.fields) return null;
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

function parseNairaStringToKobo(priceStr: unknown): number {
  if (typeof priceStr !== 'string') return 0;
  const digits = priceStr.replace(/[^0-9]/g, '');
  const major = Number(digits);
  if (!Number.isFinite(major) || major <= 0) return 0;
  return major * 100;
}

async function countLivePaystackCodeUses(code: string, secretKey: string): Promise<number> {
  try {
    const res = await fetch('https://api.paystack.co/transaction?status=success&perPage=100', {
      method: 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, Accept: 'application/json' },
    });
    if (!res.ok) return 0;
    const json = (await res.json()) as {
      status?: boolean;
      data?: Array<{ metadata?: Record<string, unknown> }>;
    };
    if (!json.status || !Array.isArray(json.data)) return 0;
    let count = 0;
    for (const tx of json.data) {
      const stage =
        typeof tx.metadata?.installmentStage === 'string'
          ? tx.metadata.installmentStage.trim()
          : '';
      if (stage === 'balance') continue;
      const used =
        typeof tx.metadata?.codeUsed === 'string' ? tx.metadata.codeUsed.trim().toUpperCase() : '';
      if (used === code) count += 1;
    }
    return count;
  } catch {
    return 0;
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
    const codeDoc = await fetchAccessCodeDoc(rawCode);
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
    const liveUsed =
      maxUses > 0 && secretKey ? await countLivePaystackCodeUses(rawCode, secretKey) : 0;

    if (maxUses > 0 && Math.max(storedUsed, liveUsed) >= maxUses) {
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

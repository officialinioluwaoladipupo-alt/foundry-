import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export const config = {
  api: {
    bodyParser: false,
  },
};

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status?: (code: number) => VercelResponse;
  json?: (payload: unknown) => void;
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

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clamp(value: string, max: number): string {
  return (value || '').trim().slice(0, max);
}

function formatPaystackAmount(amountSubunit: number, currency: string): string {
  const major = Math.round((Number(amountSubunit) || 0) / 100);
  if ((currency || 'NGN').toUpperCase() === 'NGN') {
    return `₦${major.toLocaleString('en-NG')}`;
  }
  return `${(currency || 'USD').toUpperCase()} ${major.toLocaleString('en-US')}`;
}

async function readRawBuffer(req: VercelRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  if (chunks.length > 0) return Buffer.concat(chunks);
  if (req.body && typeof req.body === 'object') {
    return Buffer.from(JSON.stringify(req.body), 'utf8');
  }
  return Buffer.alloc(0);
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
            updateTransforms: [
              { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            ],
          },
        ],
      }),
    });

    if (res.ok) return true;
    // 400 FAILED_PRECONDITION / 409 ALREADY_EXISTS means enrollment already recorded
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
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

  const rawBody = await readRawBuffer(req);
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
      const ref =
        typeof event.data.reference === 'string' ? event.data.reference.trim() : '';
      if (/^[a-zA-Z0-9_.-]{4,100}$/.test(ref)) {
        // Re-verify directly with Paystack API as defense-in-depth before writing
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
            synced = await persistWebhookEnrollmentToFirestore(verifyJson.data);
          }
        }
      }
    }
    sendJson(res, 200, { received: true, synced });
  } catch {
    sendJson(res, 400, { received: false });
  }
}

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
}

function parseNairaStringToKobo(priceStr: unknown): number {
  if (typeof priceStr !== 'string') return 0;
  const digits = priceStr.replace(/[^0-9]/g, '');
  const major = Number(digits);
  if (!Number.isFinite(major) || major <= 0) return 0;
  return major * 100;
}

function formatPaystackNaira(amountSubunit: number): string {
  const major = Math.round((Number(amountSubunit) || 0) / 100);
  return `₦${major.toLocaleString('en-NG')}`;
}

function resolveCallbackOrigin(req: IncomingMessage): string {
  const rawOrigin = Array.isArray(req.headers.origin)
    ? req.headers.origin[0]
    : req.headers.origin;
  if (rawOrigin) {
    try {
      const parsed = new URL(rawOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Continue to host header
    }
  }
  const forwardedHost = Array.isArray(req.headers['x-forwarded-host'])
    ? req.headers['x-forwarded-host'][0]
    : req.headers['x-forwarded-host'];
  const host =
    forwardedHost ||
    (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host) ||
    '';
  if (host) {
    const proto = host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https';
    return `${proto}://${host}`;
  }
  return process.env.APP_URL?.trim() || 'https://foundry.ivostudio.com.ng';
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
        if (txEmail === normalizedEmail && txCourse === courseId) {
          emailAlreadyPaidWithCode = true;
        }
      }
    }
    return { codeCount, emailAlreadyPaidWithCode };
  } catch {
    return { codeCount: 0, emailAlreadyPaidWithCode: false };
  }
}

async function findSettledBalanceReference(
  depositRef: string,
  secretKey: string
): Promise<string | null> {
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
        return tx.reference.trim();
      }
    }
    return null;
  } catch {
    return null;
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
    if (depositCourseId && depositCourseId !== courseId) {
      sendJson(res, 400, {
        error: 'That Paystack deposit reference belongs to a different course.',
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

    const existingBalanceRef = await findSettledBalanceReference(depositReference, secretKey);
    if (existingBalanceRef) {
      sendJson(res, 400, {
        error: `This installment balance has already been paid in full (Ref: ${existingBalanceRef}).`,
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

    const baseTierName =
      typeof depositMeta.tierName === 'string' && depositMeta.tierName.trim()
        ? depositMeta.tierName.trim()
        : 'Installment';
    const balanceTierName = `${baseTierName} · Final Balance`.slice(0, 60);
    const tierType =
      typeof depositMeta.tierType === 'string' ? depositMeta.tierType : 'standard_installment';
    const isWaitlisted = Boolean(depositMeta.isWaitlisted);

    const callbackOrigin = resolveCallbackOrigin(req);
    const callbackUrl = `${callbackOrigin}/#/onboarding`;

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

export default async function handler(req: VercelRequest, res: ServerResponse) {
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
    const courseDoc = await fetchFirestoreDoc('courses', courseId);
    if (!courseDoc || courseDoc.published !== true) {
      sendJson(res, 404, { error: 'Course is not available for enrollment.' });
      return;
    }

    const courseStatus = String(courseDoc.status || '');
    if (!['early_bird', 'standard', 'self_paced'].includes(courseStatus)) {
      sendJson(res, 400, { error: 'Enrollment is not currently open for this course.' });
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
          parseNairaStringToKobo(pricing.ngn_balance) ||
          Math.max(0, standardKobo - amountKobo);
        balanceLabel = rawBalLabel || (balanceKobo > 0 ? formatPaystackNaira(balanceKobo) : '');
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
    const callbackUrl = `${callbackOrigin}/#/onboarding`;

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
        sendJson(res, 200, {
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

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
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
    // Fallback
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

function sealGroupUrl(groupUrl: string, secretKey: string): string {
  const key = crypto.createHash('sha256').update(`${secretKey}:foundry-group-seal`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(groupUrl, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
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
}

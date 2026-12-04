import type { ServerResponse } from 'node:http';
import { handleVerifyRequest, type VercelRequest } from './_shared.ts';

export default async function handler(req: VercelRequest, res: ServerResponse) {
  await handleVerifyRequest(req, res);
}

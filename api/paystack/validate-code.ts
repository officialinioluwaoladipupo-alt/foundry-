import type { ServerResponse } from 'node:http';
import { handleValidateCodeRequest, type VercelRequest } from './_shared.ts';

export default async function handler(req: VercelRequest, res: ServerResponse) {
  await handleValidateCodeRequest(req, res);
}

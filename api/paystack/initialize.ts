import type { ServerResponse } from 'node:http';
import { handleInitializeRequest, type VercelRequest } from './_shared.ts';

export default async function handler(req: VercelRequest, res: ServerResponse) {
  await handleInitializeRequest(req, res);
}

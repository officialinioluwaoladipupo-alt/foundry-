import type { ServerResponse } from 'node:http';
import { handleSealGroupRequest, type VercelRequest } from './_shared.ts';

export default async function handler(req: VercelRequest, res: ServerResponse) {
  await handleSealGroupRequest(req, res);
}

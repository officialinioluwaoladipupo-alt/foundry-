import type { ServerResponse } from 'node:http';
import { handleWebhookRequest, type VercelRequest } from './_shared.ts';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: VercelRequest, res: ServerResponse) {
  await handleWebhookRequest(req, res);
}

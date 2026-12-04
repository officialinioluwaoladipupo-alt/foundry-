import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleTransactionsRequest } from './_shared.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleTransactionsRequest(req, res);
}

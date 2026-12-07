import { handleGetState } from '../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  sendMethodNotAllowed,
} from '../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'GET') {
    await handleGetState(req, res);
    return;
  }
  sendMethodNotAllowed(res, ['GET']);
}

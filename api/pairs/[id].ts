import { handleDeletePair, handleUpdatePair } from '../../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  sendMethodNotAllowed,
} from '../../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'PATCH') {
    await handleUpdatePair(req, res);
    return;
  }
  if (req.method === 'DELETE') {
    await handleDeletePair(req, res);
    return;
  }
  sendMethodNotAllowed(res, ['PATCH', 'DELETE']);
}

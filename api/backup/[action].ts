import { handleImportBackup, handleResetBackup } from '../../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  getParam,
  sendMethodNotAllowed,
} from '../../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const action = getParam(req, 'action', 0);

  if (action === 'import') {
    if (req.method === 'POST') {
      await handleImportBackup(req, res);
      return;
    }
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  if (action === 'reset') {
    if (req.method === 'POST') {
      await handleResetBackup(req, res);
      return;
    }
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  res.status(404).json({ error: 'Backup endpoint not found.' });
}

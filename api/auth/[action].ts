import {
  handleChangePassword,
  handleGetSession,
  handleVerifyPin,
} from '../../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  getParam,
  sendMethodNotAllowed,
} from '../../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const action = getParam(req, 'action', 0);

  if (action === 'session') {
    if (req.method === 'GET') {
      await handleGetSession(req, res);
      return;
    }
    sendMethodNotAllowed(res, ['GET']);
    return;
  }

  if (action === 'verify-pin') {
    if (req.method === 'POST') {
      await handleVerifyPin(req, res);
      return;
    }
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  if (action === 'change-password') {
    if (req.method === 'POST') {
      await handleChangePassword(req, res);
      return;
    }
    sendMethodNotAllowed(res, ['POST']);
    return;
  }

  res.status(404).json({ error: 'Auth endpoint not found.' });
}

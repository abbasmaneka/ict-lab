import { handleAddStudents } from '../../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  sendMethodNotAllowed,
} from '../../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'POST') {
    await handleAddStudents(req, res);
    return;
  }
  sendMethodNotAllowed(res, ['POST']);
}

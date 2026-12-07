import { handleDeleteStudent, handleUpdateStudent } from '../../src/server/handlers.ts';
import {
  type ApiRequest,
  type ApiResponse,
  sendMethodNotAllowed,
} from '../../src/server/types.ts';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'PATCH') {
    await handleUpdateStudent(req, res);
    return;
  }
  if (req.method === 'DELETE') {
    await handleDeleteStudent(req, res);
    return;
  }
  sendMethodNotAllowed(res, ['PATCH', 'DELETE']);
}

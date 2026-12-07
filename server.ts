import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleAddStudents,
  handleChangePassword,
  handleCreateCheckpoint,
  handleCreatePair,
  handleDeleteCheckpoint,
  handleDeletePair,
  handleDeleteStudent,
  handleGetSession,
  handleGetState,
  handleImportBackup,
  handleResetBackup,
  handleReviewPair,
  handleUpdateCheckpoint,
  handleUpdateCheckpointSubmission,
  handleUpdateCourse,
  handleUpdatePair,
  handleUpdateStudent,
  handleVerifyPin,
} from './src/server/handlers.ts';
import { ensureDataFile } from './src/server/portalStore.ts';
import type { ApiRequest, ApiResponse } from './src/server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function wrapHandler(
  fn: (req: ApiRequest, res: ApiResponse) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    fn(req as unknown as ApiRequest, res as unknown as ApiResponse).catch(next);
  };
}

async function startServer() {
  await ensureDataFile();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/state', wrapHandler(handleGetState));
  app.get('/api/auth/session', wrapHandler(handleGetSession));
  app.post('/api/auth/verify-pin', wrapHandler(handleVerifyPin));
  app.post('/api/auth/change-password', wrapHandler(handleChangePassword));

  app.post('/api/pairs', wrapHandler(handleCreatePair));
  app.patch('/api/pairs/:id', wrapHandler(handleUpdatePair));
  app.post('/api/pairs/:id/review', wrapHandler(handleReviewPair));
  app.patch(
    '/api/pairs/:id/checkpoints/:checkpointId',
    wrapHandler(handleUpdateCheckpointSubmission)
  );
  app.delete('/api/pairs/:id', wrapHandler(handleDeletePair));

  app.post('/api/students', wrapHandler(handleAddStudents));
  app.patch('/api/students/:id', wrapHandler(handleUpdateStudent));
  app.delete('/api/students/:id', wrapHandler(handleDeleteStudent));

  app.post('/api/checkpoints', wrapHandler(handleCreateCheckpoint));
  app.patch('/api/checkpoints/:id', wrapHandler(handleUpdateCheckpoint));
  app.delete('/api/checkpoints/:id', wrapHandler(handleDeleteCheckpoint));

  app.patch('/api/course', wrapHandler(handleUpdateCourse));
  app.post('/api/backup/import', wrapHandler(handleImportBackup));
  app.post('/api/backup/reset', wrapHandler(handleResetBackup));

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

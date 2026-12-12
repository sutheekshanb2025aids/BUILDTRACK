import { Router } from 'express';
import { getDatabaseStatus } from '../config/database.js';

const router = Router();

router.get('/health', (_request, response) => {
  const database = getDatabaseStatus();
  const healthy = database === 'connected';
  response.status(healthy ? 200 : 503).json({
    success: healthy,
    message: healthy ? 'BuildTrack API is healthy' : 'BuildTrack API database is unavailable',
    data: {
      status: healthy ? 'healthy' : 'degraded',
      database,
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;

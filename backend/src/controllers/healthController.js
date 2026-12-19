import { getDatabaseStatus } from '../config/db.js';

export function getHealth(_req, res) {
  const dbStatus = getDatabaseStatus();
  const dbReady = dbStatus === 'connected';
  res.status(200).json({
    success: true,
    message: 'TCE Exam Portal API is running',
    status: dbReady ? 'ok' : 'degraded',
    database: {
      status: dbStatus,
      ready: dbReady,
    },
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}

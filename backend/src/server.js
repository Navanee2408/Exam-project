import http from 'node:http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { ensureSingleAdminOnStartup } from './services/adminAuthService.js';
import { initSocketServer } from './sockets/index.js';

async function startServer() {
  const httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  app.set('io', io);

  if (env.mongodbUri) {
    try {
      await connectDB();
      await ensureSingleAdminOnStartup();
    } catch {
      logger.warn('Server continuing without active database connection.');
    }
  } else {
    logger.warn('MONGODB_URI not set; starting API server without database connection.');
  }

  httpServer.listen(env.port, () => {
    logger.info(
      { port: env.port, nodeEnv: env.nodeEnv, allowedOrigins: env.allowedOrigins },
      'TCE Exam Portal API listening'
    );
  });

  const shutdown = (signal) => {
    logger.info({ signal }, 'Shutting down server gracefully');
    httpServer.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();

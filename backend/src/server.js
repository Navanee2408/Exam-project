import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { ensureSingleAdminOnStartup } from './services/adminAuthService.js';
import { initSocketServer } from './sockets/index.js';

export function createGracefulShutdown({
  httpServer,
  io = null,
  disconnectDbFn = disconnectDB,
  exitFn = (code) => process.exit(code),
  log = logger,
  timeoutMs = 10000,
} = {}) {
  let shutdownPromise = null;

  return function shutdown(signal = 'SIGTERM') {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    log.info({ signal }, 'Shutting down server gracefully');

    shutdownPromise = (async () => {
      let hadError = false;
      const forceTimer = setTimeout(() => {
        log.error({ signal, timeoutMs }, 'Graceful shutdown timed out; forcing exit');
        exitFn(1);
      }, timeoutMs);
      if (typeof forceTimer.unref === 'function') {
        forceTimer.unref();
      }

      try {
        if (io && typeof io.close === 'function') {
          await new Promise((resolve) => {
            try {
              io.close((err) => {
                if (err) {
                  hadError = true;
                  log.error({ err: err.message }, 'Error closing Socket.IO server');
                }
                resolve();
              });
            } catch (err) {
              hadError = true;
              log.error({ err: err.message }, 'Failed to close Socket.IO server');
              resolve();
            }
          });
        }

        if (httpServer && typeof httpServer.close === 'function') {
          if (typeof httpServer.closeIdleConnections === 'function') {
            httpServer.closeIdleConnections();
          }
          await new Promise((resolve) => {
            try {
              httpServer.close((err) => {
                if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') {
                  hadError = true;
                  log.error({ err: err.message }, 'Error closing HTTP server');
                }
                resolve();
              });
            } catch (err) {
              hadError = true;
              log.error({ err: err.message }, 'Failed to close HTTP server');
              resolve();
            }
          });
        }

        if (typeof disconnectDbFn === 'function') {
          try {
            await disconnectDbFn();
          } catch (err) {
            hadError = true;
            log.error({ err: err.message }, 'Error closing MongoDB connection');
          }
        }
      } finally {
        clearTimeout(forceTimer);
        exitFn(hadError ? 1 : 0);
      }
    })();

    return shutdownPromise;
  };
}

export async function startServer() {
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

  const shutdown = createGracefulShutdown({ httpServer, io });

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  return { httpServer, io, shutdown };
}

const isEntryPoint =
  Boolean(process.argv[1]) &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isEntryPoint) {
  startServer();
}

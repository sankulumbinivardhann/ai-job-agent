// Entry point: validates env, connects to MongoDB, starts HTTP, shuts down gracefully.
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';
import { recoverInterruptedSearches } from './services/search.service.js';
import { abortAllRuns } from './agent/runEvents.js';
import { closeMcpRegistry } from './agent/mcpClient.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start() {
  await connectDB();
  await recoverInterruptedSearches();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
  });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`${signal} received, shutting down`);

    // Force exit if open connections (e.g. SSE streams) keep us alive too long
    const timer = setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    timer.unref();

    abortAllRuns(); // running agents record "cancelled" and stop
    server.close(async () => {
      try {
        await closeMcpRegistry();
        await disconnectDB();
        process.exit(0);
      } catch (err) {
        logger.error('Error during shutdown', err);
        process.exit(1);
      }
    });
    server.closeIdleConnections();
    // Open SSE streams never go idle: give runs a moment to emit their last step, then close them.
    setTimeout(() => server.closeAllConnections(), 2000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', reason instanceof Error ? reason : { reason: String(reason) });
});
process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception, exiting', err);
  process.exit(1);
});

start().catch((err) => {
  logger.error('Failed to start server', err);
  process.exit(1);
});

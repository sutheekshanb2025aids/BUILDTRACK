import { pathToFileURL } from 'node:url';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { createApp } from './app.js';

export async function startServer() {
  await connectDatabase();
  const app = createApp();
  const host = env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
  const server = app.listen(env.PORT, host, () => {
    console.log(`BuildTrack API listening on http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; closing BuildTrack API`);
    server.close(async (error) => {
      if (error) {
        console.error(`HTTP server shutdown failed: ${error.message}`);
        process.exitCode = 1;
      }
      try {
        await disconnectDatabase();
      } catch (disconnectError) {
        console.error(`MongoDB shutdown failed: ${disconnectError.message}`);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch(async (error) => {
    console.error(`Unable to start BuildTrack API (${error.name}). Check MongoDB availability and MONGODB_URI.`);
    try {
      await disconnectDatabase();
    } catch (disconnectError) {
      console.error(`MongoDB cleanup failed: ${disconnectError.message}`);
    }
    process.exitCode = 1;
  });
}

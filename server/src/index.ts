import { createApp } from './app.js';
import { config, validateProductionConfig } from './config.js';
import { createDatabase, seedDemoDataIfEmpty } from './db/database.js';

validateProductionConfig(config);

const db = createDatabase(config.dbPath);
if (config.seedDemoData) {
  seedDemoDataIfEmpty(db);
}

const app = createApp(db, {
  jwtSecret: config.jwtSecret,
  clientOrigin: config.clientOrigin,
  isProduction: config.isProduction,
  cookieSecure: config.cookieSecure,
  enableDemoAuth: config.enableDemoAuth,
  expiringSoonDays: config.expiringSoonDays,
  clientDistPath: config.isProduction ? config.clientDistPath : undefined,
  authRateLimitMax: config.authRateLimitMax,
  googleClientId: config.googleClientId,
  googleClientSecret: config.googleClientSecret,
  googleCallbackUrl: config.googleCallbackUrl,
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Ryadom server listening on http://0.0.0.0:${config.port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

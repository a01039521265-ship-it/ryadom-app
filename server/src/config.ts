import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '../.env') });
dotenv.config();

export const DEFAULT_JWT_SECRET = 'ryadom-dev-secret-change-in-production';

export type CookieSecureMode = 'auto' | 'true' | 'false';

function parseCookieSecureMode(raw: string | undefined): CookieSecureMode {
  if (raw === 'true' || raw === 'false' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

export const config = {
  port: Number(process.env.PORT || 4000),
  jwtSecret: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  expiringSoonDays: Number(process.env.EXPIRING_SOON_DAYS || 30),
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'ryadom.sqlite'),
  tursoDatabaseUrl: process.env.TURSO_DATABASE_URL || '',
  tursoAuthToken: process.env.TURSO_AUTH_TOKEN || '',
  clientDistPath:
    process.env.CLIENT_DIST_PATH ||
    path.resolve(import.meta.dirname, '../../client/dist'),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleCallbackUrl:
    process.env.GOOGLE_CALLBACK_URL ||
    (process.env.NODE_ENV === 'production' && process.env.CLIENT_ORIGIN
      ? `${process.env.CLIENT_ORIGIN.replace(/\/+$/, '')}/api/auth/google/callback`
      : 'http://localhost:4000/api/auth/google/callback'),
  isProduction: process.env.NODE_ENV === 'production',
  cookieSecure: parseCookieSecureMode(process.env.COOKIE_SECURE),
  enableDemoAuth: process.env.ENABLE_DEMO_AUTH
    ? process.env.ENABLE_DEMO_AUTH === 'true'
    : process.env.NODE_ENV !== 'production',
  seedDemoData: process.env.SEED_DEMO_DATA
    ? process.env.SEED_DEMO_DATA === 'true'
    : process.env.NODE_ENV !== 'production',
  authRateLimitMax: Number(process.env.AUTH_RATE_LIMIT_MAX || 40),
};

export function validateProductionConfig(cfg: {
  isProduction: boolean;
  jwtSecret: string;
}): void {
  if (!cfg.isProduction) {
    return;
  }
  if (!cfg.jwtSecret || cfg.jwtSecret === DEFAULT_JWT_SECRET || cfg.jwtSecret.length < 16) {
    throw new Error(
      'В production-режиме необходимо задать надёжный JWT_SECRET (минимум 16 символов)'
    );
  }
}

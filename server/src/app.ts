import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import type { DbClient } from './db/database.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter, type AuthRouterConfig } from './routes/auth.js';
import { createEventsRouter } from './routes/events.js';
import { createFamilyRouter } from './routes/family.js';
import { createKitsRouter } from './routes/kits.js';
import { createMedicinesRouter } from './routes/medicines.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createShoppingRouter } from './routes/shopping.js';

export interface AppConfig extends AuthRouterConfig {
  expiringSoonDays: number;
  clientDistPath?: string;
}

export function createApp(db: DbClient, cfg: AppConfig): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          origin === cfg.clientOrigin ||
          (!cfg.isProduction &&
            /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(
              origin
            ))
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', async (_req, res, next) => {
    try {
      await db.queryOne('SELECT 1');
      res.json({ status: 'ok', service: 'ryadom-server' });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api', createAuthRouter(db, cfg));
  app.use('/api', createEventsRouter(db, cfg.jwtSecret));
  app.use('/api', createFamilyRouter(db, cfg.jwtSecret));
  app.use('/api', createKitsRouter(db, cfg.jwtSecret, cfg.expiringSoonDays));
  app.use('/api', createMedicinesRouter(db, cfg.jwtSecret, cfg.expiringSoonDays));
  app.use('/api', createNotificationsRouter(db, cfg.jwtSecret, cfg.expiringSoonDays));
  app.use('/api', createShoppingRouter(db, cfg.jwtSecret));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Маршрут API не найден' });
  });

  const hasClientDist = Boolean(
    cfg.clientDistPath && fs.existsSync(path.join(cfg.clientDistPath, 'index.html'))
  );

  if (hasClientDist && cfg.clientDistPath) {
    const distDir = cfg.clientDistPath;
    app.use(express.static(distDir, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        service: 'ryadom-server',
        message: `API работает. Откройте интерфейс приложения: ${cfg.clientOrigin}`,
        health: '/api/health',
      });
    });
  }

  app.use(errorHandler);

  return app;
}

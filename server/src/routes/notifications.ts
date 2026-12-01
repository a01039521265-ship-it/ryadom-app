import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import { z } from 'zod';
import { createAuthMiddleware } from '../middleware/auth.js';
import {
  listNotifications,
  markNotificationsRead,
} from '../services/notificationService.js';

const readSchema = z.object({
  ids: z.array(z.string()).optional(),
});

export function createNotificationsRouter(
  db: DatabaseSync,
  jwtSecret: string,
  expiringSoonDays: number
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/notifications', requireAuth, (req, res, next) => {
    try {
      const result = listNotifications(db, req.user!.id, expiringSoonDays);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/read', requireAuth, (req, res, next) => {
    try {
      const data = readSchema.parse(req.body ?? {});
      markNotificationsRead(db, req.user!.id, expiringSoonDays, data.ids);
      const updated = listNotifications(db, req.user!.id, expiringSoonDays);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

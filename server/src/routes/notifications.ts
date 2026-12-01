import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import {
  listNotifications,
  markNotificationsRead,
} from '../services/notificationService.js';

const readSchema = z.object({
  ids: z.array(z.string()).optional(),
});

export function createNotificationsRouter(
  db: DbClient,
  jwtSecret: string,
  expiringSoonDays: number
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/notifications', requireAuth, async (req, res, next) => {
    try {
      const result = await listNotifications(db, req.user!.id, expiringSoonDays);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/notifications/read', requireAuth, async (req, res, next) => {
    try {
      const data = readSchema.parse(req.body ?? {});
      await markNotificationsRead(db, req.user!.id, expiringSoonDays, data.ids);
      const updated = await listNotifications(db, req.user!.id, expiringSoonDays);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

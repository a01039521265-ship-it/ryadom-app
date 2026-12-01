import { Router } from 'express';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { familyEventBus } from '../services/eventBus.js';
import { getUserFamilyMembership } from '../services/familyService.js';

export function createEventsRouter(db: DbClient, jwtSecret: string): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/events', requireAuth, async (req, res, next) => {
    try {
      const membership = await getUserFamilyMembership(db, req.user!.id);
      if (!membership) {
        res.status(403).json({ error: 'Сначала присоединитесь к семье' });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      res.write('event: connected\ndata: {"ok":true}\n\n');

      const unsubscribe = familyEventBus.subscribe(membership.family.id, res);
      const heartbeat = setInterval(() => {
        res.write(': ping\n\n');
      }, 25000);

      req.on('close', () => {
        clearInterval(heartbeat);
        unsubscribe();
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { familyEventBus } from '../services/eventBus.js';
import {
  getFamilyDetails,
  leaveFamily,
  regenerateInviteCode,
  removeFamilyMember,
  updateFamily,
} from '../services/familyService.js';

const updateFamilySchema = z.object({
  name: z.string().trim().min(1, 'Введите название семьи').max(80).optional(),
  expiringSoonDays: z
    .number()
    .int()
    .min(1, 'Минимум 1 день')
    .max(180, 'Максимум 180 дней')
    .optional(),
});

export function createFamilyRouter(db: DbClient, jwtSecret: string): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/family', requireAuth, async (req, res, next) => {
    try {
      const details = await getFamilyDetails(db, req.user!.id);
      res.json(details);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/family', requireAuth, async (req, res, next) => {
    try {
      const data = updateFamilySchema.parse(req.body);
      const family = await updateFamily(db, req.user!.id, data);
      familyEventBus.emit(family.id, 'family_changed');
      res.json({ family });
    } catch (err) {
      next(err);
    }
  });

  router.post('/family/regenerate-code', requireAuth, async (req, res, next) => {
    try {
      const family = await regenerateInviteCode(db, req.user!.id);
      familyEventBus.emit(family.id, 'family_changed');
      res.json({ family });
    } catch (err) {
      next(err);
    }
  });

  router.post('/family/leave', requireAuth, async (req, res, next) => {
    try {
      const result = await leaveFamily(db, req.user!.id);
      familyEventBus.emit(result.formerFamilyId, 'family_changed');
      res.json({
        user: result.user,
        family: null,
        role: null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/family/members/:userId', requireAuth, async (req, res, next) => {
    try {
      const result = await removeFamilyMember(db, req.user!.id, String(req.params.userId));
      familyEventBus.emit(result.familyId, 'family_changed');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

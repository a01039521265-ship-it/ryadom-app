import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { familyEventBus } from '../services/eventBus.js';
import {
  createKit,
  deleteKit,
  getFamilyKitWithStats,
  listFamilyKits,
  requireFamilyId,
  updateKit,
} from '../services/kitService.js';

const createKitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название аптечки')
    .max(60, 'Название слишком длинное'),
  description: z.string().trim().max(160, 'Описание слишком длинное').optional(),
});

const updateKitSchema = z.object({
  name: z.string().trim().min(1, 'Название не может быть пустым').max(60).optional(),
  description: z.string().trim().max(160).nullable().optional(),
});

export function createKitsRouter(
  db: DbClient,
  jwtSecret: string,
  expiringSoonDays: number
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/kits', requireAuth, async (req, res, next) => {
    try {
      const kits = await listFamilyKits(db, req.user!.id, expiringSoonDays);
      res.json({ kits });
    } catch (err) {
      next(err);
    }
  });

  router.get('/kits/:kitId', requireAuth, async (req, res, next) => {
    try {
      const kit = await getFamilyKitWithStats(db, req.user!.id, String(req.params.kitId));
      res.json({ kit });
    } catch (err) {
      next(err);
    }
  });

  router.post('/kits', requireAuth, async (req, res, next) => {
    try {
      const data = createKitSchema.parse(req.body);
      const kit = await createKit(db, req.user!.id, data);
      familyEventBus.emit(kit.familyId, 'kits_changed');
      res.status(201).json({ kit });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/kits/:kitId', requireAuth, async (req, res, next) => {
    try {
      const data = updateKitSchema.parse(req.body);
      const kit = await updateKit(db, req.user!.id, String(req.params.kitId), data);
      familyEventBus.emit(kit.familyId, 'kits_changed');
      res.json({ kit });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/kits/:kitId', requireAuth, async (req, res, next) => {
    try {
      const familyId = await requireFamilyId(db, req.user!.id);
      await deleteKit(db, req.user!.id, String(req.params.kitId));
      familyEventBus.emit(familyId, 'kits_changed');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

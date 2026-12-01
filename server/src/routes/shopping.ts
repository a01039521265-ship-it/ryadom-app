import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { familyEventBus } from '../services/eventBus.js';
import { requireFamilyId } from '../services/kitService.js';
import {
  clearBoughtShoppingItems,
  completeShoppingItem,
  createShoppingItem,
  deleteShoppingItem,
  listShoppingItems,
} from '../services/shoppingService.js';

const MEDICINE_CATEGORIES = [
  'pain_fever',
  'cold',
  'allergy',
  'digestion',
  'first_aid',
  'vitamins',
  'other',
] as const;

const createShoppingSchema = z.object({
  name: z.string().trim().max(100).optional(),
  category: z.enum(MEDICINE_CATEGORIES).optional(),
  quantity: z.string().trim().max(40).optional(),
  note: z.string().trim().max(240).optional(),
  medicineId: z.string().min(1).optional(),
  targetKitId: z.string().min(1).optional(),
});

const completeShoppingSchema = z.object({
  isBought: z.boolean().optional(),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Укажите срок годности в формате ГГГГ-ММ-ДД')
    .optional(),
  kitId: z.string().min(1).optional(),
});

export function createShoppingRouter(db: DbClient, jwtSecret: string): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/shopping', requireAuth, async (req, res, next) => {
    try {
      const result = await listShoppingItems(db, req.user!.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/shopping', requireAuth, async (req, res, next) => {
    try {
      const data = createShoppingSchema.parse(req.body);
      const item = await createShoppingItem(db, req.user!.id, data);
      const familyId = await requireFamilyId(db, req.user!.id);
      familyEventBus.emit(familyId, 'shopping_changed');
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  });

  router.post('/shopping/:itemId/complete', requireAuth, async (req, res, next) => {
    try {
      const data = completeShoppingSchema.parse(req.body ?? {});
      const result = await completeShoppingItem(
        db,
        req.user!.id,
        String(req.params.itemId),
        data
      );
      familyEventBus.emit(result.familyId, 'shopping_changed');
      if (result.medicineUpdated) {
        familyEventBus.emit(result.familyId, 'medicines_changed');
      }
      res.json({ item: result.item, medicineUpdated: result.medicineUpdated });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/shopping/bought', requireAuth, async (req, res, next) => {
    try {
      const { familyId } = await clearBoughtShoppingItems(db, req.user!.id);
      familyEventBus.emit(familyId, 'shopping_changed');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/shopping/:itemId', requireAuth, async (req, res, next) => {
    try {
      const { familyId } = await deleteShoppingItem(
        db,
        req.user!.id,
        String(req.params.itemId)
      );
      familyEventBus.emit(familyId, 'shopping_changed');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

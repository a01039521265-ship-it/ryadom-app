import { Router } from 'express';
import { z } from 'zod';
import type { DbClient } from '../db/database.js';
import { createAuthMiddleware } from '../middleware/auth.js';
import { familyEventBus } from '../services/eventBus.js';
import { requireFamilyId } from '../services/kitService.js';
import {
  createMedicine,
  deleteMedicine,
  listKitMedicines,
  markMedicineOpenedToday,
  searchFamilyMedicines,
  updateMedicine,
} from '../services/medicineService.js';
import type { ExpiryStatus, MedicineCategory } from '../types/domain.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const MEDICINE_CATEGORIES = [
  'pain_fever',
  'cold',
  'allergy',
  'digestion',
  'first_aid',
  'vitamins',
  'other',
] as const;

const categorySchema = z.enum(MEDICINE_CATEGORIES);

const createMedicineSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Введите название препарата')
    .max(100, 'Название слишком длинное'),
  category: categorySchema.optional(),
  expiresAt: z
    .string()
    .regex(isoDateRegex, 'Укажите срок годности в формате ГГГГ-ММ-ДД'),
  openedAt: z.string().regex(isoDateRegex, 'Неверный формат даты вскрытия').nullable().optional(),
  paoDays: z.number().int().min(1).max(1825).nullable().optional(),
  quantity: z.string().trim().max(40).optional(),
  note: z.string().trim().max(240).optional(),
});

const updateMedicineSchema = z.object({
  name: z.string().trim().min(1, 'Название не может быть пустым').max(100).optional(),
  category: categorySchema.optional(),
  expiresAt: z.string().regex(isoDateRegex, 'Неверный формат даты').optional(),
  openedAt: z.string().regex(isoDateRegex, 'Неверный формат даты вскрытия').nullable().optional(),
  paoDays: z.number().int().min(1).max(1825).nullable().optional(),
  quantity: z.string().trim().max(40).nullable().optional(),
  note: z.string().trim().max(240).nullable().optional(),
  kitId: z.string().min(1).optional(),
});

const openMedicineSchema = z.object({
  paoDays: z.number().int().min(1).max(1825).optional(),
});

export function createMedicinesRouter(
  db: DbClient,
  jwtSecret: string,
  expiringSoonDays: number
): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db, jwtSecret);

  router.get('/kits/:kitId/medicines', requireAuth, async (req, res, next) => {
    try {
      const medicines = await listKitMedicines(
        db,
        req.user!.id,
        String(req.params.kitId),
        expiringSoonDays
      );
      res.json({ medicines });
    } catch (err) {
      next(err);
    }
  });

  router.post('/kits/:kitId/medicines', requireAuth, async (req, res, next) => {
    try {
      const data = createMedicineSchema.parse(req.body);
      const medicine = await createMedicine(
        db,
        req.user!.id,
        String(req.params.kitId),
        expiringSoonDays,
        data
      );
      const familyId = await requireFamilyId(db, req.user!.id);
      familyEventBus.emit(familyId, 'medicines_changed');
      res.status(201).json({ medicine });
    } catch (err) {
      next(err);
    }
  });

  router.get('/medicines', requireAuth, async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : undefined;
      const status: ExpiryStatus | undefined =
        rawStatus === 'ok' || rawStatus === 'expiring_soon' || rawStatus === 'expired'
          ? rawStatus
          : undefined;

      const rawCategory =
        typeof req.query.category === 'string' ? req.query.category : undefined;
      const categoryParsed = categorySchema.safeParse(rawCategory);
      const category: MedicineCategory | undefined = categoryParsed.success
        ? categoryParsed.data
        : undefined;

      const medicines = await searchFamilyMedicines(db, req.user!.id, expiringSoonDays, {
        query: q,
        status,
        category,
      });
      res.json({ medicines });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/medicines/:medicineId', requireAuth, async (req, res, next) => {
    try {
      const data = updateMedicineSchema.parse(req.body);
      const medicine = await updateMedicine(
        db,
        req.user!.id,
        String(req.params.medicineId),
        expiringSoonDays,
        data
      );
      const familyId = await requireFamilyId(db, req.user!.id);
      familyEventBus.emit(familyId, 'medicines_changed');
      res.json({ medicine });
    } catch (err) {
      next(err);
    }
  });

  router.post('/medicines/:medicineId/open', requireAuth, async (req, res, next) => {
    try {
      const data = openMedicineSchema.parse(req.body ?? {});
      const medicine = await markMedicineOpenedToday(
        db,
        req.user!.id,
        String(req.params.medicineId),
        data.paoDays
      );
      const familyId = await requireFamilyId(db, req.user!.id);
      familyEventBus.emit(familyId, 'medicines_changed');
      res.json({ medicine });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/medicines/:medicineId', requireAuth, async (req, res, next) => {
    try {
      const { familyId } = await deleteMedicine(
        db,
        req.user!.id,
        String(req.params.medicineId)
      );
      familyEventBus.emit(familyId, 'medicines_changed');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

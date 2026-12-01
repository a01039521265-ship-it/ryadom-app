import crypto from 'node:crypto';
import type { DbClient } from '../db/database.js';
import type { MedicineCategory, ShoppingItem } from '../types/domain.js';
import { AppError } from '../utils/errors.js';
import { requireFamilyId, requireFamilyKit } from './kitService.js';

interface ShoppingJoinedRow {
  id: string;
  family_id: string;
  medicine_id: string | null;
  target_kit_id: string | null;
  target_kit_name: string | null;
  name: string;
  category: MedicineCategory;
  quantity: string | null;
  note: string | null;
  is_bought: number;
  created_by: string;
  added_by_name: string | null;
  created_at: string;
}

const SHOPPING_SELECT = `
  SELECT s.*, k.name AS target_kit_name, u.full_name AS added_by_name
  FROM shopping_items s
  LEFT JOIN kits k ON k.id = s.target_kit_id
  LEFT JOIN users u ON u.id = s.created_by
`;

function mapShoppingRow(row: ShoppingJoinedRow): ShoppingItem {
  return {
    id: row.id,
    familyId: row.family_id,
    medicineId: row.medicine_id,
    targetKitId: row.target_kit_id,
    targetKitName: row.target_kit_name,
    name: row.name,
    category: row.category || 'other',
    quantity: row.quantity,
    note: row.note,
    isBought: Boolean(Number(row.is_bought)),
    createdBy: row.created_by,
    addedByName: row.added_by_name,
    createdAt: row.created_at,
  };
}

export async function listShoppingItems(
  db: DbClient,
  userId: string
): Promise<{ items: ShoppingItem[]; pendingCount: number }> {
  const familyId = await requireFamilyId(db, userId);

  const rows = await db.queryAll<ShoppingJoinedRow>(
    `
      ${SHOPPING_SELECT}
      WHERE s.family_id = ?
      ORDER BY s.is_bought ASC, s.created_at DESC
    `,
    [familyId]
  );

  const items = rows.map(mapShoppingRow);
  const pendingCount = items.filter((item) => !item.isBought).length;
  return { items, pendingCount };
}

export async function createShoppingItem(
  db: DbClient,
  userId: string,
  params: {
    name?: string;
    category?: MedicineCategory;
    quantity?: string;
    note?: string;
    medicineId?: string;
    targetKitId?: string;
  }
): Promise<ShoppingItem> {
  const familyId = await requireFamilyId(db, userId);

  let resolvedName = params.name?.trim() || '';
  let resolvedCategory: MedicineCategory = params.category ?? 'other';
  let resolvedQuantity = params.quantity?.trim() || null;
  const resolvedNote = params.note?.trim() || null;
  let resolvedKitId = params.targetKitId || null;

  if (params.medicineId) {
    const med = await db.queryOne<{
      id: string;
      kit_id: string;
      name: string;
      category: MedicineCategory;
      quantity: string | null;
    }>(
      `
        SELECT m.id, m.kit_id, m.name, m.category, m.quantity
        FROM medicines m
        JOIN kits k ON k.id = m.kit_id
        WHERE m.id = ? AND k.family_id = ?
      `,
      [params.medicineId, familyId]
    );

    if (!med) {
      throw new AppError(404, 'Препарат не найден');
    }

    const existingPending = await db.queryOne(
      'SELECT id FROM shopping_items WHERE family_id = ? AND medicine_id = ? AND is_bought = 0',
      [familyId, med.id]
    );

    if (existingPending) {
      throw new AppError(409, 'Этот препарат уже есть в списке покупок');
    }

    resolvedName = resolvedName || med.name;
    resolvedCategory = params.category ?? med.category ?? 'other';
    resolvedQuantity = resolvedQuantity ?? med.quantity;
    resolvedKitId = resolvedKitId ?? med.kit_id;
  }

  if (!resolvedName) {
    throw new AppError(400, 'Введите название препарата для покупки');
  }

  if (resolvedKitId) {
    await requireFamilyKit(db, userId, resolvedKitId);
  }

  const id = crypto.randomUUID();
  await db.execute(
    `
      INSERT INTO shopping_items (id, family_id, medicine_id, target_kit_id, name, category, quantity, note, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      id,
      familyId,
      params.medicineId ?? null,
      resolvedKitId,
      resolvedName,
      resolvedCategory,
      resolvedQuantity,
      resolvedNote,
      userId,
    ]
  );

  const row = (await db.queryOne<ShoppingJoinedRow>(
    `${SHOPPING_SELECT} WHERE s.id = ?`,
    [id]
  ))!;
  return mapShoppingRow(row);
}

export async function completeShoppingItem(
  db: DbClient,
  userId: string,
  itemId: string,
  params: {
    isBought?: boolean;
    expiresAt?: string;
    kitId?: string;
  }
): Promise<{ item: ShoppingItem; familyId: string; medicineUpdated: boolean }> {
  const familyId = await requireFamilyId(db, userId);

  const existing = await db.queryOne<{
    id: string;
    family_id: string;
    medicine_id: string | null;
    target_kit_id: string | null;
    name: string;
    category: MedicineCategory;
    quantity: string | null;
    note: string | null;
  }>('SELECT * FROM shopping_items WHERE id = ? AND family_id = ?', [itemId, familyId]);

  if (!existing) {
    throw new AppError(404, 'Позиция списка покупок не найдена');
  }

  const nextBought = params.isBought !== undefined ? params.isBought : true;
  const targetKitId = params.kitId || existing.target_kit_id;
  if (nextBought && params.expiresAt && targetKitId) {
    await requireFamilyKit(db, userId, targetKitId);
  }

  let medicineUpdated = false;

  await db.transaction(async (tx) => {
    await tx.execute('UPDATE shopping_items SET is_bought = ? WHERE id = ?', [
      nextBought ? 1 : 0,
      itemId,
    ]);

    if (nextBought && params.expiresAt) {
      if (existing.medicine_id) {
        const medExists = await tx.queryOne(
          `
            SELECT m.id
            FROM medicines m
            JOIN kits k ON k.id = m.kit_id
            WHERE m.id = ? AND k.family_id = ?
          `,
          [existing.medicine_id, familyId]
        );

        if (medExists) {
          await tx.execute(
            `
              UPDATE medicines
              SET expires_at = ?, opened_at = NULL, kit_id = COALESCE(?, kit_id), updated_at = datetime('now')
              WHERE id = ?
            `,
            [params.expiresAt, targetKitId || null, existing.medicine_id]
          );

          await tx.execute('DELETE FROM notification_reads WHERE medicine_id = ?', [
            existing.medicine_id,
          ]);
          medicineUpdated = true;
        }
      }

      if (!medicineUpdated && targetKitId) {
        const newMedId = crypto.randomUUID();
        await tx.execute(
          `
            INSERT INTO medicines (id, kit_id, name, category, expires_at, quantity, note, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
          [
            newMedId,
            targetKitId,
            existing.name,
            existing.category || 'other',
            params.expiresAt,
            existing.quantity,
            existing.note,
            userId,
          ]
        );
        await tx.execute('UPDATE shopping_items SET medicine_id = ? WHERE id = ?', [
          newMedId,
          itemId,
        ]);
        medicineUpdated = true;
      }
    }
  });

  const row = (await db.queryOne<ShoppingJoinedRow>(
    `${SHOPPING_SELECT} WHERE s.id = ?`,
    [itemId]
  ))!;
  return { item: mapShoppingRow(row), familyId, medicineUpdated };
}

export async function deleteShoppingItem(
  db: DbClient,
  userId: string,
  itemId: string
): Promise<{ familyId: string }> {
  const familyId = await requireFamilyId(db, userId);
  const existing = await db.queryOne(
    'SELECT id FROM shopping_items WHERE id = ? AND family_id = ?',
    [itemId, familyId]
  );

  if (!existing) {
    throw new AppError(404, 'Позиция списка покупок не найдена');
  }

  await db.execute('DELETE FROM shopping_items WHERE id = ?', [itemId]);
  return { familyId };
}

export async function clearBoughtShoppingItems(
  db: DbClient,
  userId: string
): Promise<{ familyId: string }> {
  const familyId = await requireFamilyId(db, userId);
  await db.execute('DELETE FROM shopping_items WHERE family_id = ? AND is_bought = 1', [
    familyId,
  ]);
  return { familyId };
}

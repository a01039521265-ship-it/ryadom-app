import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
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
    isBought: Boolean(row.is_bought),
    createdBy: row.created_by,
    addedByName: row.added_by_name,
    createdAt: row.created_at,
  };
}

export function listShoppingItems(
  db: DatabaseSync,
  userId: string
): { items: ShoppingItem[]; pendingCount: number } {
  const familyId = requireFamilyId(db, userId);

  const rows = db
    .prepare(`
      ${SHOPPING_SELECT}
      WHERE s.family_id = ?
      ORDER BY s.is_bought ASC, s.created_at DESC
    `)
    .all(familyId) as unknown as ShoppingJoinedRow[];

  const items = rows.map(mapShoppingRow);
  const pendingCount = items.filter((item) => !item.isBought).length;
  return { items, pendingCount };
}

export function createShoppingItem(
  db: DatabaseSync,
  userId: string,
  params: {
    name?: string;
    category?: MedicineCategory;
    quantity?: string;
    note?: string;
    medicineId?: string;
    targetKitId?: string;
  }
): ShoppingItem {
  const familyId = requireFamilyId(db, userId);

  let resolvedName = params.name?.trim() || '';
  let resolvedCategory: MedicineCategory = params.category ?? 'other';
  let resolvedQuantity = params.quantity?.trim() || null;
  let resolvedNote = params.note?.trim() || null;
  let resolvedKitId = params.targetKitId || null;

  if (params.medicineId) {
    const med = db
      .prepare(`
        SELECT m.id, m.kit_id, m.name, m.category, m.quantity
        FROM medicines m
        JOIN kits k ON k.id = m.kit_id
        WHERE m.id = ? AND k.family_id = ?
      `)
      .get(params.medicineId, familyId) as
      | {
          id: string;
          kit_id: string;
          name: string;
          category: MedicineCategory;
          quantity: string | null;
        }
      | undefined;

    if (!med) {
      throw new AppError(404, 'Препарат не найден');
    }

    const existingPending = db
      .prepare(
        'SELECT id FROM shopping_items WHERE family_id = ? AND medicine_id = ? AND is_bought = 0'
      )
      .get(familyId, med.id);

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
    requireFamilyKit(db, userId, resolvedKitId);
  }

  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO shopping_items (id, family_id, medicine_id, target_kit_id, name, category, quantity, note, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    familyId,
    params.medicineId ?? null,
    resolvedKitId,
    resolvedName,
    resolvedCategory,
    resolvedQuantity,
    resolvedNote,
    userId
  );

  const row = db
    .prepare(`${SHOPPING_SELECT} WHERE s.id = ?`)
    .get(id) as unknown as ShoppingJoinedRow;
  return mapShoppingRow(row);
}

export function completeShoppingItem(
  db: DatabaseSync,
  userId: string,
  itemId: string,
  params: {
    isBought?: boolean;
    expiresAt?: string;
    kitId?: string;
  }
): { item: ShoppingItem; familyId: string; medicineUpdated: boolean } {
  const familyId = requireFamilyId(db, userId);

  const existing = db
    .prepare('SELECT * FROM shopping_items WHERE id = ? AND family_id = ?')
    .get(itemId, familyId) as
    | {
        id: string;
        family_id: string;
        medicine_id: string | null;
        target_kit_id: string | null;
        name: string;
        category: MedicineCategory;
        quantity: string | null;
        note: string | null;
      }
    | undefined;

  if (!existing) {
    throw new AppError(404, 'Позиция списка покупок не найдена');
  }

  const nextBought = params.isBought !== undefined ? params.isBought : true;
  let medicineUpdated = false;

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE shopping_items SET is_bought = ? WHERE id = ?').run(
      nextBought ? 1 : 0,
      itemId
    );

    if (nextBought && params.expiresAt) {
      const targetKitId = params.kitId || existing.target_kit_id;
      if (targetKitId) {
        requireFamilyKit(db, userId, targetKitId);
      }

      if (existing.medicine_id) {
        const medExists = db
          .prepare(`
            SELECT m.id
            FROM medicines m
            JOIN kits k ON k.id = m.kit_id
            WHERE m.id = ? AND k.family_id = ?
          `)
          .get(existing.medicine_id, familyId);

        if (medExists) {
          db.prepare(`
            UPDATE medicines
            SET expires_at = ?, opened_at = NULL, kit_id = COALESCE(?, kit_id), updated_at = datetime('now')
            WHERE id = ?
          `).run(params.expiresAt, targetKitId || null, existing.medicine_id);

          db.prepare('DELETE FROM notification_reads WHERE medicine_id = ?').run(
            existing.medicine_id
          );
          medicineUpdated = true;
        }
      }

      if (!medicineUpdated && targetKitId) {
        const newMedId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO medicines (id, kit_id, name, category, expires_at, quantity, note, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          newMedId,
          targetKitId,
          existing.name,
          existing.category || 'other',
          params.expiresAt,
          existing.quantity,
          existing.note,
          userId
        );
        db.prepare('UPDATE shopping_items SET medicine_id = ? WHERE id = ?').run(
          newMedId,
          itemId
        );
        medicineUpdated = true;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare(`${SHOPPING_SELECT} WHERE s.id = ?`)
    .get(itemId) as unknown as ShoppingJoinedRow;
  return { item: mapShoppingRow(row), familyId, medicineUpdated };
}

export function deleteShoppingItem(
  db: DatabaseSync,
  userId: string,
  itemId: string
): { familyId: string } {
  const familyId = requireFamilyId(db, userId);
  const existing = db
    .prepare('SELECT id FROM shopping_items WHERE id = ? AND family_id = ?')
    .get(itemId, familyId);

  if (!existing) {
    throw new AppError(404, 'Позиция списка покупок не найдена');
  }

  db.prepare('DELETE FROM shopping_items WHERE id = ?').run(itemId);
  return { familyId };
}

export function clearBoughtShoppingItems(
  db: DatabaseSync,
  userId: string
): { familyId: string } {
  const familyId = requireFamilyId(db, userId);
  db.prepare('DELETE FROM shopping_items WHERE family_id = ? AND is_bought = 1').run(
    familyId
  );
  return { familyId };
}

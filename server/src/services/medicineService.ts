import crypto from 'node:crypto';
import type { DbClient } from '../db/database.js';
import type {
  ExpiryStatus,
  MedicineCategory,
  MedicineWithStatus,
} from '../types/domain.js';
import { AppError } from '../utils/errors.js';
import { calculateExpiryInfo, getTodayIsoDate } from '../utils/expiry.js';
import { requireFamilyContext, requireFamilyKit } from './kitService.js';

interface MedicineJoinedRow {
  id: string;
  kit_id: string;
  kit_name: string;
  name: string;
  category: MedicineCategory;
  expires_at: string;
  opened_at: string | null;
  pao_days: number | null;
  quantity: string | null;
  note: string | null;
  created_by: string;
  added_by_name: string | null;
  created_at: string;
  updated_at: string;
}

const MEDICINE_JOIN_SELECT = `
  SELECT m.*, k.name AS kit_name, u.full_name AS added_by_name
  FROM medicines m
  JOIN kits k ON k.id = m.kit_id
  LEFT JOIN users u ON u.id = m.created_by
`;

function mapMedicineRow(
  row: MedicineJoinedRow,
  expiringSoonDays: number
): MedicineWithStatus {
  const paoDays = row.pao_days !== null ? Number(row.pao_days) : null;
  const { status, daysUntilExpiry, effectiveExpiresAt, expiryReason } =
    calculateExpiryInfo(row.expires_at, expiringSoonDays, undefined, {
      openedAt: row.opened_at,
      paoDays,
    });

  return {
    id: row.id,
    kitId: row.kit_id,
    kitName: row.kit_name,
    name: row.name,
    category: row.category || 'other',
    expiresAt: row.expires_at,
    openedAt: row.opened_at,
    paoDays,
    quantity: row.quantity,
    note: row.note,
    createdBy: row.created_by,
    addedByName: row.added_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status,
    daysUntilExpiry,
    effectiveExpiresAt,
    expiryReason,
  };
}

async function getMedicineWithStatusById(
  db: DbClient,
  medicineId: string,
  expiringSoonDays: number
): Promise<MedicineWithStatus> {
  const row = (await db.queryOne<MedicineJoinedRow>(
    `${MEDICINE_JOIN_SELECT} WHERE m.id = ?`,
    [medicineId]
  ))!;
  return mapMedicineRow(row, expiringSoonDays);
}

function sortByUrgency(a: MedicineWithStatus, b: MedicineWithStatus): number {
  if (a.daysUntilExpiry !== b.daysUntilExpiry) {
    return a.daysUntilExpiry - b.daysUntilExpiry;
  }
  return a.name.localeCompare(b.name, 'ru');
}

export async function listKitMedicines(
  db: DbClient,
  userId: string,
  kitId: string,
  _defaultExpiringSoonDays?: number
): Promise<MedicineWithStatus[]> {
  const { expiringSoonDays } = await requireFamilyContext(db, userId);
  await requireFamilyKit(db, userId, kitId);

  const rows = await db.queryAll<MedicineJoinedRow>(
    `${MEDICINE_JOIN_SELECT} WHERE m.kit_id = ?`,
    [kitId]
  );

  return rows
    .map((row) => mapMedicineRow(row, expiringSoonDays))
    .sort(sortByUrgency);
}

export async function searchFamilyMedicines(
  db: DbClient,
  userId: string,
  _defaultExpiringSoonDays: number,
  filters: { query?: string; status?: ExpiryStatus; category?: MedicineCategory }
): Promise<MedicineWithStatus[]> {
  const { familyId, expiringSoonDays } = await requireFamilyContext(db, userId);

  const rows = await db.queryAll<MedicineJoinedRow>(
    `${MEDICINE_JOIN_SELECT} WHERE k.family_id = ?`,
    [familyId]
  );

  const needle = filters.query?.trim().toLowerCase() || '';

  return rows
    .map((row) => mapMedicineRow(row, expiringSoonDays))
    .filter((item) => {
      if (needle) {
        const hay = `${item.name} ${item.note ?? ''} ${item.kitName}`.toLowerCase();
        if (!hay.includes(needle)) {
          return false;
        }
      }
      if (filters.status && item.status !== filters.status) {
        return false;
      }
      if (filters.category && item.category !== filters.category) {
        return false;
      }
      return true;
    })
    .sort(sortByUrgency);
}

export async function createMedicine(
  db: DbClient,
  userId: string,
  kitId: string,
  _defaultExpiringSoonDays: number,
  params: {
    name: string;
    category?: MedicineCategory;
    expiresAt: string;
    openedAt?: string | null;
    paoDays?: number | null;
    quantity?: string;
    note?: string;
  }
): Promise<MedicineWithStatus> {
  const { expiringSoonDays } = await requireFamilyContext(db, userId);
  await requireFamilyKit(db, userId, kitId);
  const id = crypto.randomUUID();

  await db.execute(
    `
      INSERT INTO medicines (id, kit_id, name, category, expires_at, opened_at, pao_days, quantity, note, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      id,
      kitId,
      params.name.trim(),
      params.category ?? 'other',
      params.expiresAt,
      params.openedAt || null,
      params.paoDays ?? null,
      params.quantity?.trim() || null,
      params.note?.trim() || null,
      userId,
    ]
  );

  return getMedicineWithStatusById(db, id, expiringSoonDays);
}

export async function updateMedicine(
  db: DbClient,
  userId: string,
  medicineId: string,
  _defaultExpiringSoonDays: number,
  params: {
    name?: string;
    category?: MedicineCategory;
    expiresAt?: string;
    openedAt?: string | null;
    paoDays?: number | null;
    quantity?: string | null;
    note?: string | null;
    kitId?: string;
  }
): Promise<MedicineWithStatus> {
  const { familyId, expiringSoonDays } = await requireFamilyContext(db, userId);

  const existing = await db.queryOne<{
    id: string;
    kit_id: string;
    name: string;
    category: MedicineCategory;
    expires_at: string;
    opened_at: string | null;
    pao_days: number | null;
    quantity: string | null;
    note: string | null;
  }>(
    `
      SELECT m.*
      FROM medicines m
      JOIN kits k ON k.id = m.kit_id
      WHERE m.id = ? AND k.family_id = ?
    `,
    [medicineId, familyId]
  );

  if (!existing) {
    throw new AppError(404, 'Препарат не найден');
  }

  let targetKitId = existing.kit_id;
  if (params.kitId && params.kitId !== existing.kit_id) {
    await requireFamilyKit(db, userId, params.kitId);
    targetKitId = params.kitId;
  }

  const existingPao = existing.pao_days !== null ? Number(existing.pao_days) : null;
  const nextName = params.name !== undefined ? params.name.trim() : existing.name;
  const nextCategory = params.category !== undefined ? params.category : existing.category;
  const nextExpiresAt = params.expiresAt !== undefined ? params.expiresAt : existing.expires_at;
  const nextOpenedAt = params.openedAt !== undefined ? params.openedAt || null : existing.opened_at;
  const nextPaoDays = params.paoDays !== undefined ? params.paoDays : existingPao;
  const nextQuantity =
    params.quantity !== undefined ? params.quantity?.trim() || null : existing.quantity;
  const nextNote = params.note !== undefined ? params.note?.trim() || null : existing.note;

  await db.execute(
    `
      UPDATE medicines
      SET kit_id = ?, name = ?, category = ?, expires_at = ?, opened_at = ?, pao_days = ?, quantity = ?, note = ?, updated_at = datetime('now')
      WHERE id = ?
    `,
    [
      targetKitId,
      nextName,
      nextCategory,
      nextExpiresAt,
      nextOpenedAt,
      nextPaoDays,
      nextQuantity,
      nextNote,
      medicineId,
    ]
  );

  if (
    nextExpiresAt !== existing.expires_at ||
    nextOpenedAt !== existing.opened_at ||
    nextPaoDays !== existingPao
  ) {
    await db.execute('DELETE FROM notification_reads WHERE medicine_id = ?', [medicineId]);
  }

  return getMedicineWithStatusById(db, medicineId, expiringSoonDays);
}

export async function markMedicineOpenedToday(
  db: DbClient,
  userId: string,
  medicineId: string,
  paoDays?: number
): Promise<MedicineWithStatus> {
  const { familyId, expiringSoonDays } = await requireFamilyContext(db, userId);

  const existing = await db.queryOne<{ id: string; pao_days: number | null }>(
    `
      SELECT m.id, m.pao_days
      FROM medicines m
      JOIN kits k ON k.id = m.kit_id
      WHERE m.id = ? AND k.family_id = ?
    `,
    [medicineId, familyId]
  );

  if (!existing) {
    throw new AppError(404, 'Препарат не найден');
  }

  const resolvedPao = paoDays ?? (existing.pao_days !== null ? Number(existing.pao_days) : null);
  if (!resolvedPao || resolvedPao <= 0) {
    throw new AppError(400, 'Укажите срок годности после вскрытия в днях');
  }

  const today = getTodayIsoDate();
  await db.execute(
    `
      UPDATE medicines
      SET opened_at = ?, pao_days = ?, updated_at = datetime('now')
      WHERE id = ?
    `,
    [today, resolvedPao, medicineId]
  );

  await db.execute('DELETE FROM notification_reads WHERE medicine_id = ?', [medicineId]);

  return getMedicineWithStatusById(db, medicineId, expiringSoonDays);
}

export async function deleteMedicine(
  db: DbClient,
  userId: string,
  medicineId: string
): Promise<{ familyId: string }> {
  const { familyId } = await requireFamilyContext(db, userId);
  const existing = await db.queryOne(
    `
      SELECT m.id
      FROM medicines m
      JOIN kits k ON k.id = m.kit_id
      WHERE m.id = ? AND k.family_id = ?
    `,
    [medicineId, familyId]
  );

  if (!existing) {
    throw new AppError(404, 'Препарат не найден');
  }

  await db.execute('DELETE FROM medicines WHERE id = ?', [medicineId]);
  return { familyId };
}

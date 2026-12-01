import crypto from 'node:crypto';
import type { DbClient } from '../db/database.js';
import type { Kit, KitWithStats } from '../types/domain.js';
import { AppError } from '../utils/errors.js';
import { calculateExpiryInfo } from '../utils/expiry.js';
import { getUserFamilyMembership } from './familyService.js';

interface KitRow {
  id: string;
  family_id: string;
  name: string;
  description: string | null;
  created_by: string;
  created_at: string;
}

function mapKitRow(row: KitRow): Kit {
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    description: row.description,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function requireFamilyContext(
  db: DbClient,
  userId: string
): Promise<{ familyId: string; expiringSoonDays: number }> {
  const membership = await getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(403, 'Сначала завершите анкету и присоединитесь к семье');
  }
  return {
    familyId: membership.family.id,
    expiringSoonDays: membership.family.expiringSoonDays,
  };
}

export async function requireFamilyId(db: DbClient, userId: string): Promise<string> {
  return (await requireFamilyContext(db, userId)).familyId;
}

export async function requireFamilyKit(
  db: DbClient,
  userId: string,
  kitId: string
): Promise<Kit> {
  const familyId = await requireFamilyId(db, userId);
  const row = await db.queryOne<KitRow>(
    'SELECT * FROM kits WHERE id = ? AND family_id = ?',
    [kitId, familyId]
  );

  if (!row) {
    throw new AppError(404, 'Аптечка не найдена');
  }
  return mapKitRow(row);
}

async function buildKitStatsMap(
  db: DbClient,
  familyId: string,
  expiringSoonDays: number,
  kitId?: string
): Promise<Map<string, { total: number; expiringSoon: number; expired: number }>> {
  const medicines = kitId
    ? await db.queryAll<{
        kit_id: string;
        expires_at: string;
        opened_at: string | null;
        pao_days: number | null;
      }>('SELECT kit_id, expires_at, opened_at, pao_days FROM medicines WHERE kit_id = ?', [
        kitId,
      ])
    : await db.queryAll<{
        kit_id: string;
        expires_at: string;
        opened_at: string | null;
        pao_days: number | null;
      }>(
        `
          SELECT m.kit_id, m.expires_at, m.opened_at, m.pao_days
          FROM medicines m
          JOIN kits k ON k.id = m.kit_id
          WHERE k.family_id = ?
        `,
        [familyId]
      );

  const statsByKit = new Map<
    string,
    { total: number; expiringSoon: number; expired: number }
  >();

  for (const med of medicines) {
    const entry = statsByKit.get(med.kit_id) ?? {
      total: 0,
      expiringSoon: 0,
      expired: 0,
    };
    entry.total += 1;
    const { status } = calculateExpiryInfo(med.expires_at, expiringSoonDays, undefined, {
      openedAt: med.opened_at,
      paoDays: med.pao_days !== null ? Number(med.pao_days) : null,
    });
    if (status === 'expired') {
      entry.expired += 1;
    } else if (status === 'expiring_soon') {
      entry.expiringSoon += 1;
    }
    statsByKit.set(med.kit_id, entry);
  }
  return statsByKit;
}

export async function getFamilyKitWithStats(
  db: DbClient,
  userId: string,
  kitId: string
): Promise<KitWithStats> {
  const { familyId, expiringSoonDays } = await requireFamilyContext(db, userId);
  const kit = await requireFamilyKit(db, userId, kitId);
  const statsMap = await buildKitStatsMap(db, familyId, expiringSoonDays, kitId);
  const stats = statsMap.get(kit.id) ?? { total: 0, expiringSoon: 0, expired: 0 };
  return {
    ...kit,
    totalMedicines: stats.total,
    expiringSoonCount: stats.expiringSoon,
    expiredCount: stats.expired,
  };
}

export async function listFamilyKits(
  db: DbClient,
  userId: string,
  _defaultExpiringSoonDays?: number
): Promise<KitWithStats[]> {
  const { familyId, expiringSoonDays } = await requireFamilyContext(db, userId);

  const kits = await db.queryAll<KitRow>(
    'SELECT * FROM kits WHERE family_id = ? ORDER BY created_at ASC',
    [familyId]
  );

  const statsByKit = await buildKitStatsMap(db, familyId, expiringSoonDays);

  return kits.map((row) => {
    const stats = statsByKit.get(row.id) ?? { total: 0, expiringSoon: 0, expired: 0 };
    return {
      ...mapKitRow(row),
      totalMedicines: stats.total,
      expiringSoonCount: stats.expiringSoon,
      expiredCount: stats.expired,
    };
  });
}

export async function createKit(
  db: DbClient,
  userId: string,
  params: { name: string; description?: string }
): Promise<Kit> {
  const familyId = await requireFamilyId(db, userId);
  const id = crypto.randomUUID();

  await db.execute(
    `
      INSERT INTO kits (id, family_id, name, description, created_by)
      VALUES (?, ?, ?, ?, ?)
    `,
    [id, familyId, params.name.trim(), params.description?.trim() || null, userId]
  );

  const created = (await db.queryOne<KitRow>('SELECT * FROM kits WHERE id = ?', [id]))!;
  return mapKitRow(created);
}

export async function updateKit(
  db: DbClient,
  userId: string,
  kitId: string,
  params: { name?: string; description?: string | null }
): Promise<Kit> {
  const existing = await requireFamilyKit(db, userId, kitId);
  const nextName = params.name !== undefined ? params.name.trim() : existing.name;
  const nextDescription =
    params.description !== undefined ? params.description?.trim() || null : existing.description;

  await db.execute('UPDATE kits SET name = ?, description = ? WHERE id = ?', [
    nextName,
    nextDescription,
    kitId,
  ]);

  const updated = (await db.queryOne<KitRow>('SELECT * FROM kits WHERE id = ?', [kitId]))!;
  return mapKitRow(updated);
}

export async function deleteKit(
  db: DbClient,
  userId: string,
  kitId: string
): Promise<void> {
  await requireFamilyKit(db, userId, kitId);
  await db.execute('DELETE FROM kits WHERE id = ?', [kitId]);
}

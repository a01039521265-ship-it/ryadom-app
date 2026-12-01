import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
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

export function requireFamilyContext(
  db: DatabaseSync,
  userId: string
): { familyId: string; expiringSoonDays: number } {
  const membership = getUserFamilyMembership(db, userId);
  if (!membership) {
    throw new AppError(403, 'Сначала завершите анкету и присоединитесь к семье');
  }
  return {
    familyId: membership.family.id,
    expiringSoonDays: membership.family.expiringSoonDays,
  };
}

export function requireFamilyId(db: DatabaseSync, userId: string): string {
  return requireFamilyContext(db, userId).familyId;
}

export function requireFamilyKit(db: DatabaseSync, userId: string, kitId: string): Kit {
  const familyId = requireFamilyId(db, userId);
  const row = db
    .prepare('SELECT * FROM kits WHERE id = ? AND family_id = ?')
    .get(kitId, familyId) as KitRow | undefined;

  if (!row) {
    throw new AppError(404, 'Аптечка не найдена');
  }
  return mapKitRow(row);
}

function buildKitStatsMap(
  db: DatabaseSync,
  familyId: string,
  expiringSoonDays: number,
  kitId?: string
): Map<string, { total: number; expiringSoon: number; expired: number }> {
  const medicines = kitId
    ? (db
        .prepare('SELECT kit_id, expires_at, opened_at, pao_days FROM medicines WHERE kit_id = ?')
        .all(kitId) as unknown as Array<{
          kit_id: string;
          expires_at: string;
          opened_at: string | null;
          pao_days: number | null;
        }>)
    : (db
        .prepare(`
          SELECT m.kit_id, m.expires_at, m.opened_at, m.pao_days
          FROM medicines m
          JOIN kits k ON k.id = m.kit_id
          WHERE k.family_id = ?
        `)
        .all(familyId) as unknown as Array<{
          kit_id: string;
          expires_at: string;
          opened_at: string | null;
          pao_days: number | null;
        }>);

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
      paoDays: med.pao_days,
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

export function getFamilyKitWithStats(
  db: DatabaseSync,
  userId: string,
  kitId: string
): KitWithStats {
  const { familyId, expiringSoonDays } = requireFamilyContext(db, userId);
  const kit = requireFamilyKit(db, userId, kitId);
  const statsMap = buildKitStatsMap(db, familyId, expiringSoonDays, kitId);
  const stats = statsMap.get(kit.id) ?? { total: 0, expiringSoon: 0, expired: 0 };
  return {
    ...kit,
    totalMedicines: stats.total,
    expiringSoonCount: stats.expiringSoon,
    expiredCount: stats.expired,
  };
}

export function listFamilyKits(
  db: DatabaseSync,
  userId: string,
  _defaultExpiringSoonDays?: number
): KitWithStats[] {
  const { familyId, expiringSoonDays } = requireFamilyContext(db, userId);

  const kits = db
    .prepare('SELECT * FROM kits WHERE family_id = ? ORDER BY created_at ASC')
    .all(familyId) as unknown as KitRow[];

  const statsByKit = buildKitStatsMap(db, familyId, expiringSoonDays);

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

export function createKit(
  db: DatabaseSync,
  userId: string,
  params: { name: string; description?: string }
): Kit {
  const familyId = requireFamilyId(db, userId);
  const id = crypto.randomUUID();

  db.prepare(`
    INSERT INTO kits (id, family_id, name, description, created_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, familyId, params.name.trim(), params.description?.trim() || null, userId);

  const created = db
    .prepare('SELECT * FROM kits WHERE id = ?')
    .get(id) as unknown as KitRow;
  return mapKitRow(created);
}

export function updateKit(
  db: DatabaseSync,
  userId: string,
  kitId: string,
  params: { name?: string; description?: string | null }
): Kit {
  const existing = requireFamilyKit(db, userId, kitId);
  const nextName = params.name !== undefined ? params.name.trim() : existing.name;
  const nextDescription =
    params.description !== undefined ? params.description?.trim() || null : existing.description;

  db.prepare('UPDATE kits SET name = ?, description = ? WHERE id = ?').run(
    nextName,
    nextDescription,
    kitId
  );

  const updated = db
    .prepare('SELECT * FROM kits WHERE id = ?')
    .get(kitId) as unknown as KitRow;
  return mapKitRow(updated);
}

export function deleteKit(db: DatabaseSync, userId: string, kitId: string): void {
  requireFamilyKit(db, userId, kitId);
  db.prepare('DELETE FROM kits WHERE id = ?').run(kitId);
}

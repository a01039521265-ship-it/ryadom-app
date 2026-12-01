import type { DatabaseSync } from 'node:sqlite';
import type { NotificationItem } from '../types/domain.js';
import { searchFamilyMedicines } from './medicineService.js';

export function listNotifications(
  db: DatabaseSync,
  userId: string,
  expiringSoonDays: number
): { items: NotificationItem[]; unreadCount: number } {
  const familyMedicines = searchFamilyMedicines(db, userId, expiringSoonDays, {});
  const alerting = familyMedicines.filter(
    (med): med is typeof med & { status: 'expiring_soon' | 'expired' } =>
      med.status === 'expiring_soon' || med.status === 'expired'
  );

  const readRows = db
    .prepare('SELECT medicine_id, status_type FROM notification_reads WHERE user_id = ?')
    .all(userId) as unknown as Array<{ medicine_id: string; status_type: string }>;

  const readKeys = new Set(readRows.map((r) => `${r.medicine_id}:${r.status_type}`));

  const items: NotificationItem[] = alerting.map((med) => {
    const key = `${med.id}:${med.status}`;
    return {
      id: key,
      medicineId: med.id,
      medicineName: med.name,
      kitId: med.kitId,
      kitName: med.kitName,
      expiresAt: med.expiresAt,
      effectiveExpiresAt: med.effectiveExpiresAt,
      expiryReason: med.expiryReason,
      daysUntilExpiry: med.daysUntilExpiry,
      status: med.status,
      isRead: readKeys.has(key),
    };
  });

  const unreadCount = items.filter((item) => !item.isRead).length;
  return { items, unreadCount };
}

export function markNotificationsRead(
  db: DatabaseSync,
  userId: string,
  expiringSoonDays: number,
  targetIds?: string[]
): void {
  const { items } = listNotifications(db, userId, expiringSoonDays);
  const toMark =
    targetIds && targetIds.length > 0
      ? items.filter((item) => targetIds.includes(item.id))
      : items;

  const stmt = db.prepare(`
    INSERT OR IGNORE INTO notification_reads (user_id, medicine_id, status_type)
    VALUES (?, ?, ?)
  `);

  for (const item of toMark) {
    stmt.run(userId, item.medicineId, item.status);
  }
}

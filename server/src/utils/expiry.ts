import type { ExpiryReason, ExpiryStatus } from '../types/domain.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Преобразует дату YYYY-MM-DD в UTC-полночь, чтобы избежать сдвигов из-за часовых поясов.
 */
function toUtcMidnightMs(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function msToIsoDate(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateExpiryInfo(
  expiresAt: string,
  expiringSoonDays: number,
  todayIso: string = getTodayIsoDate(),
  options?: { openedAt?: string | null; paoDays?: number | null }
): {
  status: ExpiryStatus;
  daysUntilExpiry: number;
  effectiveExpiresAt: string;
  expiryReason: ExpiryReason;
} {
  const packageMs = toUtcMidnightMs(expiresAt);
  let effectiveMs = packageMs;
  let expiryReason: ExpiryReason = 'package';

  if (options?.openedAt && options?.paoDays && options.paoDays > 0) {
    const openedDeadlineMs =
      toUtcMidnightMs(options.openedAt) + options.paoDays * MS_PER_DAY;
    if (openedDeadlineMs < packageMs) {
      effectiveMs = openedDeadlineMs;
      expiryReason = 'opened';
    }
  }

  const diffMs = effectiveMs - toUtcMidnightMs(todayIso);
  const daysUntilExpiry = Math.round(diffMs / MS_PER_DAY);
  const effectiveExpiresAt = msToIsoDate(effectiveMs);

  if (daysUntilExpiry < 0) {
    return { status: 'expired', daysUntilExpiry, effectiveExpiresAt, expiryReason };
  }
  if (daysUntilExpiry <= expiringSoonDays) {
    return { status: 'expiring_soon', daysUntilExpiry, effectiveExpiresAt, expiryReason };
  }
  return { status: 'ok', daysUntilExpiry, effectiveExpiresAt, expiryReason };
}

import type { ExpiryStatus } from '../types/domain';

export function formatRuDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}.${month}.${year}`;
}

export function formatExpiryLabel(
  status: ExpiryStatus,
  daysUntilExpiry: number
): string {
  if (status === 'expired') {
    const ago = Math.abs(daysUntilExpiry);
    if (ago === 0) return 'Истёк сегодня';
    return `Просрочен ${ago} дн. назад`;
  }
  if (status === 'expiring_soon') {
    if (daysUntilExpiry === 0) return 'Истекает сегодня';
    if (daysUntilExpiry === 1) return 'Остался 1 день';
    return `Осталось ${daysUntilExpiry} дн.`;
  }
  return 'Срок в норме';
}

export function pluralizeMedicines(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} препарат`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} препарата`;
  }
  return `${count} препаратов`;
}

export function lastDayOfMonthIso(year: number, month1To12: number): string {
  const lastDay = new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

export const RU_MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function getInitials(fullName?: string | null, email?: string | null): string {
  const source = (fullName || email || 'Р').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateExpiryInfo } from '../src/utils/expiry.js';

test('calculateExpiryInfo classifies expired, expiring_soon, and ok boundaries', () => {
  const today = '2026-06-10';
  const threshold = 30;

  assert.deepEqual(calculateExpiryInfo('2026-06-09', threshold, today), {
    status: 'expired',
    daysUntilExpiry: -1,
    effectiveExpiresAt: '2026-06-09',
    expiryReason: 'package',
  });

  assert.deepEqual(calculateExpiryInfo('2026-06-10', threshold, today), {
    status: 'expiring_soon',
    daysUntilExpiry: 0,
    effectiveExpiresAt: '2026-06-10',
    expiryReason: 'package',
  });

  assert.deepEqual(calculateExpiryInfo('2026-07-10', threshold, today), {
    status: 'expiring_soon',
    daysUntilExpiry: 30,
    effectiveExpiresAt: '2026-07-10',
    expiryReason: 'package',
  });

  assert.deepEqual(calculateExpiryInfo('2026-07-11', threshold, today), {
    status: 'ok',
    daysUntilExpiry: 31,
    effectiveExpiresAt: '2026-07-11',
    expiryReason: 'package',
  });
});

test('calculateExpiryInfo uses openedAt + paoDays when earlier than package expiry', () => {
  const today = '2026-06-10';

  // Упаковка до 2028 года, но вскрыто 2026-06-01 со сроком 30 дней -> до 2026-07-01 (осталось 21 дн.)
  assert.deepEqual(
    calculateExpiryInfo('2028-01-01', 30, today, {
      openedAt: '2026-06-01',
      paoDays: 30,
    }),
    {
      status: 'expiring_soon',
      daysUntilExpiry: 21,
      effectiveExpiresAt: '2026-07-01',
      expiryReason: 'opened',
    }
  );

  // Если упаковка истекает раньше PAO, побеждает дата упаковки
  assert.deepEqual(
    calculateExpiryInfo('2026-06-20', 30, today, {
      openedAt: '2026-06-01',
      paoDays: 60,
    }),
    {
      status: 'expiring_soon',
      daysUntilExpiry: 10,
      effectiveExpiresAt: '2026-06-20',
      expiryReason: 'package',
    }
  );
});

import type { ExpiryStatus } from '../types/domain';
import { formatExpiryLabel } from '../utils/format';

export function ExpiryBadge({
  status,
  daysUntilExpiry,
}: {
  status: ExpiryStatus;
  daysUntilExpiry: number;
}) {
  const cls =
    status === 'expired'
      ? 'badge badge-expired'
      : status === 'expiring_soon'
        ? 'badge badge-soon'
        : 'badge badge-ok';

  return (
    <span className={cls}>
      <span className="badge-dot" aria-hidden="true" />
      <span>{formatExpiryLabel(status, daysUntilExpiry)}</span>
    </span>
  );
}

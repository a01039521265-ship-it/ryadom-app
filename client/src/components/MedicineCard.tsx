import { Link } from 'react-router-dom';
import { CATEGORY_LABELS } from '../data/medicineTemplates';
import type { MedicineWithStatus } from '../types/domain';
import { formatRuDate } from '../utils/format';
import { ExpiryBadge } from './ExpiryBadge';

interface MedicineCardProps {
  medicine: MedicineWithStatus;
  showKitName?: boolean;
  onEdit?: (medicine: MedicineWithStatus) => void;
  onDelete?: (medicine: MedicineWithStatus) => void;
  onMarkOpened?: (medicine: MedicineWithStatus) => void;
  onAddToShopping?: (medicine: MedicineWithStatus) => void;
}

export function MedicineCard({
  medicine,
  showKitName = false,
  onEdit,
  onDelete,
  onMarkOpened,
  onAddToShopping,
}: MedicineCardProps) {
  return (
    <article className="card stack-xs">
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{medicine.name}</h3>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
            {medicine.expiryReason === 'opened'
              ? `После вскрытия до ${formatRuDate(medicine.effectiveExpiresAt)}`
              : `Годен до ${formatRuDate(medicine.expiresAt)}`}
            {medicine.quantity ? ` · ${medicine.quantity}` : ''}
          </div>
        </div>
        <ExpiryBadge status={medicine.status} daysUntilExpiry={medicine.daysUntilExpiry} />
      </div>

      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span className="badge badge-neutral">
          {CATEGORY_LABELS[medicine.category] || CATEGORY_LABELS.other}
        </span>
        {showKitName && (
          <Link
            to={`/kits/${medicine.kitId}`}
            style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}
          >
            Аптечка: {medicine.kitName} →
          </Link>
        )}
      </div>

      {medicine.paoDays && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {medicine.openedAt
            ? `Вскрыто ${formatRuDate(medicine.openedAt)} · срок после вскрытия ${medicine.paoDays} дн. (упаковка до ${formatRuDate(medicine.expiresAt)})`
            : `Срок после вскрытия: ${medicine.paoDays} дн.`}
        </div>
      )}

      {medicine.note && (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
          {medicine.note}
        </p>
      )}

      {(onEdit || onDelete || onMarkOpened || onAddToShopping || medicine.addedByName) && (
        <div
          className="row-between"
          style={{
            marginTop: 4,
            paddingTop: 8,
            borderTop: '1px solid var(--border-soft)',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
            {medicine.addedByName ? `Добавил(а): ${medicine.addedByName}` : ''}
          </span>
          <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
            {onMarkOpened && medicine.paoDays && !medicine.openedAt && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 13, color: 'var(--accent)' }}
                onClick={() => onMarkOpened(medicine)}
              >
                Вскрыли сегодня
              </button>
            )}
            {onAddToShopping && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 13 }}
                onClick={() => onAddToShopping(medicine)}
              >
                В покупки
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 13 }}
                onClick={() => onEdit(medicine)}
              >
                Изменить
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: 13, color: 'var(--status-expired-text)' }}
                onClick={() => onDelete(medicine)}
              >
                Удалить
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

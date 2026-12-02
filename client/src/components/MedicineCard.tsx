import { Link } from 'react-router-dom';
import { CATEGORY_LABELS } from '../data/medicineTemplates';
import type { MedicineWithStatus } from '../types/domain';
import { formatRuDate } from '../utils/format';
import { ExpiryBadge } from './ExpiryBadge';
import { EditIcon, ShoppingPlusIcon, TrashIcon } from './Icons';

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
    <article className="card stack-xs" style={{ justifyContent: 'space-between' }}>
      <div className="stack-xs">
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>
              {medicine.name}
            </h3>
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
              {medicine.kitName} →
            </Link>
          )}
        </div>

        {medicine.paoDays && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {medicine.openedAt
              ? `Вскрыто ${formatRuDate(medicine.openedAt)} · ${medicine.paoDays} дн. (упаковка до ${formatRuDate(medicine.expiresAt)})`
              : `После вскрытия: ${medicine.paoDays} дн.`}
          </div>
        )}

        {medicine.note && (
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
            {medicine.note}
          </p>
        )}
      </div>

      {(onEdit || onDelete || onMarkOpened || onAddToShopping || medicine.addedByName) && (
        <div
          className="row-between"
          style={{
            marginTop: 6,
            paddingTop: 10,
            borderTop: '1px solid var(--border-hairline)',
            gap: 8,
          }}
        >
          <div className="row" style={{ gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
            {onMarkOpened && medicine.paoDays && !medicine.openedAt && (
              <button
                type="button"
                className="btn-pill-soft"
                onClick={() => onMarkOpened(medicine)}
              >
                Вскрыли сегодня
              </button>
            )}
            {medicine.addedByName && (
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--text-subtle)',
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {medicine.addedByName}
              </span>
            )}
          </div>

          <div className="row" style={{ gap: 2, flexShrink: 0 }}>
            {onAddToShopping && (
              <button
                type="button"
                className="btn-icon"
                title="В список покупок"
                aria-label="В список покупок"
                onClick={() => onAddToShopping(medicine)}
              >
                <ShoppingPlusIcon />
              </button>
            )}
            {onEdit && (
              <button
                type="button"
                className="btn-icon"
                title="Изменить"
                aria-label="Изменить"
                onClick={() => onEdit(medicine)}
              >
                <EditIcon />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="btn-icon btn-icon--danger"
                title="Удалить"
                aria-label="Удалить"
                onClick={() => onDelete(medicine)}
              >
                <TrashIcon />
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

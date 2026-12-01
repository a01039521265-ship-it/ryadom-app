import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { ExpiryBadge } from '../components/ExpiryBadge';
import { CheckCircleIcon, ShoppingPlusIcon } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { NotificationItem } from '../types/domain';
import { formatRuDate } from '../utils/format';

export function NotificationsPage() {
  const { family, refreshCounts, syncVersion } = useAuth();
  const { showToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [permissionState, setPermissionState] = useState<NotificationPermission | 'unsupported'>(
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.listNotifications();
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить уведомления');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, syncVersion]);

  const handleMarkRead = async (ids?: string[]) => {
    try {
      const res = await api.markNotificationsRead(ids);
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      await refreshCounts();
      if (!ids) {
        showToast('Все уведомления отмечены прочитанными');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось обновить статус');
    }
  };

  const handleAddToShopping = async (item: NotificationItem) => {
    try {
      await api.createShoppingItem({ medicineId: item.medicineId });
      showToast(`«${item.medicineName}» добавлен в список покупок`);
      await refreshCounts();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Не удалось добавить в покупки',
        'error'
      );
    }
  };

  const handleEnableBrowserNotifications = async () => {
    if (!('Notification' in window)) return;
    const permission = await Notification.requestPermission();
    setPermissionState(permission);
    if (permission === 'granted') {
      showToast('Уведомления в браузере включены');
      if (items.length > 0) {
        const urgent = items[0];
        new Notification('Семейная аптечка «Рядом»', {
          body: `${urgent.medicineName} (${urgent.kitName}) — проверьте срок годности (до ${formatRuDate(urgent.effectiveExpiresAt)})`,
        });
      }
    }
  };

  const thresholdDays = family?.expiringSoonDays ?? 30;

  return (
    <div className="stack-md">
      <div className="mint-hero">
        <div className="row-between">
          <div>
            <h1 className="page-title">Сроки годности</h1>
            <p className="page-subtitle">
              {unreadCount > 0
                ? `Непрочитанных предупреждений: ${unreadCount}`
                : 'Все текущие уведомления просмотрены'}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 36, fontSize: 13, padding: '6px 12px' }}
              onClick={() => void handleMarkRead()}
            >
              Прочитать все
            </button>
          )}
        </div>
      </div>

      {permissionState !== 'unsupported' && permissionState !== 'granted' && (
        <div className="card row-between" style={{ gap: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Можно включить системные уведомления браузера, чтобы не пропустить истекающие сроки.
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ flexShrink: 0, fontSize: 13 }}
            onClick={() => void handleEnableBrowserNotifications()}
          >
            Включить
          </button>
        </div>
      )}

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Проверяем сроки годности...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CheckCircleIcon />}
          title="Всё в порядке"
          description={`В ближайшие ${thresholdDays} дн. ни у одного препарата из семейных аптечек не заканчивается срок годности.`}
        />
      ) : (
        <div className="cards-grid">
          {items.map((item) => (
            <article
              key={item.id}
              className="card stack-sm"
              style={{
                borderColor: item.isRead ? 'var(--border-hairline)' : 'rgba(196, 104, 65, 0.35)',
                background: item.isRead ? 'var(--bg-card)' : '#FFFCFA',
                justifyContent: 'space-between',
              }}
            >
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
                    {item.medicineName}
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                    Аптечка «{item.kitName}» ·{' '}
                    {item.expiryReason === 'opened'
                      ? `после вскрытия до ${formatRuDate(item.effectiveExpiresAt)}`
                      : `годен до ${formatRuDate(item.effectiveExpiresAt)}`}
                  </p>
                </div>
                <ExpiryBadge status={item.status} daysUntilExpiry={item.daysUntilExpiry} />
              </div>

              <div
                className="row-between"
                style={{
                  paddingTop: 8,
                  borderTop: '1px solid var(--border-hairline)',
                  gap: 6,
                }}
              >
                <Link
                  to={`/kits/${item.kitId}`}
                  style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}
                >
                  Открыть аптечку →
                </Link>
                <div className="row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="btn-icon"
                    title="В список покупок"
                    aria-label="В список покупок"
                    onClick={() => void handleAddToShopping(item)}
                  >
                    <ShoppingPlusIcon />
                  </button>
                  {!item.isRead ? (
                    <button
                      type="button"
                      className="btn-pill-soft"
                      onClick={() => void handleMarkRead([item.id])}
                    >
                      Прочитано
                    </button>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-subtle)', padding: '0 4px' }}>
                      Прочитано
                    </span>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

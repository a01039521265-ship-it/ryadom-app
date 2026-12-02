import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { ChevronRightIcon, KitIcon, PlusIcon, SearchIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { KitWithStats } from '../types/domain';
import { getInitials, pluralizeMedicines } from '../utils/format';

export function KitsPage() {
  const { user, family, pendingShoppingCount, unreadNotifications, refreshCounts, syncVersion } =
    useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [kits, setKits] = useState<KitWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickQuery, setQuickQuery] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadKits = useCallback(async () => {
    try {
      const res = await api.listKits();
      setKits(res.kits);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить аптечки');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKits();
    void refreshCounts();
  }, [loadKits, refreshCounts, syncVersion]);

  const totalMedicines = kits.reduce((sum, k) => sum + k.totalMedicines, 0);
  const totalAlerts = kits.reduce(
    (sum, k) => sum + k.expiredCount + k.expiringSoonCount,
    0
  );

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = quickQuery.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const handleCreateKit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await api.createKit({
        name: newName,
        description: newDescription || undefined,
      });
      setNewName('');
      setNewDescription('');
      setIsCreateOpen(false);
      showToast('Аптечка создана');
      await loadKits();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Не удалось создать аптечку');
    } finally {
      setCreating(false);
    }
  };

  const initials = getInitials(user?.fullName, user?.email);

  return (
    <div className="stack-md">
      <header className="page-header">
        <div>
          <h1 className="page-title">Аптечки</h1>
          <p className="page-subtitle">{family?.name || 'Семейный учёт'}</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!loading && kits.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 40, padding: '8px 14px' }}
              onClick={() => setIsCreateOpen(true)}
            >
              <PlusIcon />
              <span>Создать</span>
            </button>
          )}
          <Link
            to="/family"
            className="avatar-circle"
            title={user?.fullName || 'Профиль и семья'}
            aria-label="Профиль и семья"
          >
            {initials}
          </Link>
        </div>
      </header>

      <div className="summary-strip">
        <Link to="/search" className="summary-tile summary-tile--mint">
          <span className="summary-value">{totalMedicines}</span>
          <span className="summary-label">Препаратов</span>
        </Link>
        <Link
          to="/notifications"
          className={`summary-tile ${totalAlerts > 0 ? 'summary-tile--dark' : ''}`}
        >
          <span className="summary-value">{totalAlerts}</span>
          <span className="summary-label">Сроки</span>
        </Link>
        <Link to="/shopping" className="summary-tile">
          <span className="summary-value">{pendingShoppingCount}</span>
          <span className="summary-label">Купить</span>
        </Link>
      </div>

      <form onSubmit={handleQuickSearch} style={{ position: 'relative' }}>
        <input
          type="search"
          className="input"
          value={quickQuery}
          onChange={(e) => setQuickQuery(e.target.value)}
          placeholder="Быстрый поиск препарата или симптома..."
          style={{ paddingLeft: 42 }}
        />
        <span
          style={{
            position: 'absolute',
            left: 14,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-subtle)',
            pointerEvents: 'none',
            display: 'flex',
          }}
        >
          <SearchIcon width={18} height={18} />
        </span>
      </form>

      {unreadNotifications > 0 && (
        <Link to="/notifications" className="alert-warm row-between">
          <div className="stack-xs" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>
              Проверьте сроки годности ({unreadNotifications})
            </span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Есть непрочитанные предупреждения о сроках
            </span>
          </div>
          <ChevronRightIcon />
        </Link>
      )}

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Загружаем аптечки...
        </div>
      ) : kits.length === 0 ? (
        <EmptyState
          icon={<KitIcon width={28} height={28} />}
          title="Пока нет ни одной аптечки"
          description="Создайте первую аптечку, например «Домашняя» или «В дорогу», и добавьте лекарства."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsCreateOpen(true)}
            >
              <PlusIcon />
              <span>Создать аптечку</span>
            </button>
          }
        />
      ) : (
        <div className="cards-grid">
          {kits.map((kit, idx) => {
            const tileClass =
              kit.expiredCount > 0
                ? 'icon-tile icon-tile--warn'
                : idx === 0
                  ? 'icon-tile icon-tile--dark'
                  : 'icon-tile';
            return (
              <Link key={kit.id} to={`/kits/${kit.id}`} className="card card-interactive row-between">
                <div className="row" style={{ gap: 12, minWidth: 0 }}>
                  <div className={tileClass} aria-hidden="true">
                    <KitIcon />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>
                      {kit.name}
                    </h2>
                    {kit.description && (
                      <p
                        style={{
                          margin: '2px 0 0',
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {kit.description}
                      </p>
                    )}
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      <span className="badge badge-neutral">
                        {pluralizeMedicines(kit.totalMedicines)}
                      </span>
                      {kit.expiredCount > 0 && (
                        <span className="badge badge-expired">
                          <span className="badge-dot" />
                          Просрочено: {kit.expiredCount}
                        </span>
                      )}
                      {kit.expiringSoonCount > 0 && (
                        <span className="badge badge-soon">
                          <span className="badge-dot" />
                          Скоро: {kit.expiringSoonCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <ChevronRightIcon style={{ color: 'var(--text-subtle)', flexShrink: 0 }} />
              </Link>
            );
          })}
        </div>
      )}

      {isCreateOpen && (
        <Modal title="Новая аптечка" onClose={() => setIsCreateOpen(false)}>
          <form className="stack-md" onSubmit={handleCreateKit}>
            {createError && <div className="alert-error">{createError}</div>}

            <label className="field">
              <span className="field-label">Название</span>
              <input
                type="text"
                className="input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Например, Детская или В дорогу"
                required
                autoFocus
              />
            </label>

            <label className="field">
              <span className="field-label">Где хранится (необязательно)</span>
              <input
                type="text"
                className="input"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Например, Комод в спальне"
              />
            </label>

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsCreateOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={creating}>
                {creating ? 'Создаём...' : 'Создать аптечку'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

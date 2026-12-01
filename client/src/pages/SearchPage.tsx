import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { SearchIcon } from '../components/Icons';
import { MedicineCard } from '../components/MedicineCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CATEGORY_OPTIONS } from '../data/medicineTemplates';
import type { ExpiryStatus, MedicineCategory, MedicineWithStatus } from '../types/domain';

const STATUS_FILTERS: Array<{ value: '' | ExpiryStatus; label: string }> = [
  { value: '', label: 'Все сроки' },
  { value: 'expiring_soon', label: 'Скоро истекают' },
  { value: 'expired', label: 'Просрочены' },
  { value: 'ok', label: 'В норме' },
];

export function SearchPage() {
  const { syncVersion, refreshCounts } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'' | ExpiryStatus>('');
  const [categoryFilter, setCategoryFilter] = useState<'' | MedicineCategory>('');
  const [medicines, setMedicines] = useState<MedicineWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadResults = useCallback(
    async (q: string, status: '' | ExpiryStatus, category: '' | MedicineCategory) => {
      setLoading(true);
      try {
        const res = await api.searchMedicines({ q, status, category });
        setMedicines(res.medicines);
        setError('');
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Не удалось выполнить поиск');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadResults(query, statusFilter, categoryFilter);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [query, statusFilter, categoryFilter, syncVersion, loadResults]);

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (value.trim()) {
      setSearchParams({ q: value.trim() }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleAddToShopping = async (med: MedicineWithStatus) => {
    try {
      await api.createShoppingItem({ medicineId: med.id });
      showToast(`«${med.name}» добавлен в список покупок`);
      await refreshCounts();
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Не удалось добавить в покупки',
        'error'
      );
    }
  };

  return (
    <div className="stack-md">
      <header className="page-header">
        <div>
          <h1 className="page-title">Поиск лекарств</h1>
          <p className="page-subtitle">По названию, симптому и категории</p>
        </div>
      </header>

      <div style={{ position: 'relative' }}>
        <input
          type="search"
          className="input"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Название, назначение или аптечка..."
          style={{ paddingLeft: 40 }}
        />
        <span
          style={{
            position: 'absolute',
            left: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-subtle)',
            pointerEvents: 'none',
            display: 'flex',
          }}
        >
          <SearchIcon width={18} height={18} />
        </span>
      </div>

      <div className="stack-xs">
        <div className="chips-row" role="tablist" aria-label="Фильтр по сроку годности">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              className={`chip ${statusFilter === filter.value ? 'active' : ''}`}
              onClick={() => setStatusFilter(filter.value)}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <div className="chips-row" role="tablist" aria-label="Фильтр по категории">
          <button
            type="button"
            className={`chip ${categoryFilter === '' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('')}
          >
            Все категории
          </button>
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.value}
              type="button"
              className={`chip ${categoryFilter === cat.value ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat.value)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Ищем по аптечкам...
        </div>
      ) : medicines.length === 0 ? (
        <EmptyState
          icon={<SearchIcon width={26} height={26} />}
          title="Ничего не найдено"
          description="Попробуйте изменить запрос или сбросить фильтры категории и срока годности."
        />
      ) : (
        <div className="cards-grid">
          {medicines.map((med) => (
            <MedicineCard
              key={med.id}
              medicine={med}
              showKitName
              onAddToShopping={(item) => void handleAddToShopping(item)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

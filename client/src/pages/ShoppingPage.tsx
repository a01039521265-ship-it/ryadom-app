import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { EmptyState } from '../components/EmptyState';
import { PlusIcon, ShoppingBagIcon, TrashIcon } from '../components/Icons';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  MEDICINE_TEMPLATES,
  type MedicineTemplate,
} from '../data/medicineTemplates';
import type { KitWithStats, MedicineCategory, ShoppingItem } from '../types/domain';

export function ShoppingPage() {
  const { syncVersion, refreshCounts } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [kits, setKits] = useState<KitWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Модалка добавления покупки вручную
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MedicineCategory>('other');
  const [quantity, setQuantity] = useState('');
  const [targetKitId, setTargetKitId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Модалка подтверждения покупки и обновления срока годности
  const [completingItem, setCompletingItem] = useState<ShoppingItem | null>(null);
  const [newExpiresAt, setNewExpiresAt] = useState('');
  const [completeKitId, setCompleteKitId] = useState('');
  const [completing, setCompleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [shopRes, kitsRes] = await Promise.all([
        api.listShoppingItems(),
        api.listKits(),
      ]);
      setItems(shopRes.items);
      setKits(kitsRes.kits);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить список покупок');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, syncVersion]);

  const templateSuggestions = useMemo(() => {
    const needle = name.trim().toLowerCase();
    if (needle.length < 2) return [];
    return MEDICINE_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(needle) &&
        t.name.toLowerCase() !== needle
    ).slice(0, 4);
  }, [name]);

  const applyTemplate = (tpl: MedicineTemplate) => {
    setName(tpl.name);
    setCategory(tpl.category);
    if (!note.trim()) {
      setNote(tpl.defaultNote);
    }
  };

  const openAddModal = () => {
    setName('');
    setCategory('other');
    setQuantity('');
    setTargetKitId(kits[0]?.id ?? '');
    setNote('');
    setAddOpen(true);
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createShoppingItem({
        name,
        category,
        quantity: quantity || undefined,
        targetKitId: targetKitId || undefined,
        note: note || undefined,
      });
      setAddOpen(false);
      showToast('Добавлено в список покупок');
      await Promise.all([loadData(), refreshCounts()]);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Не удалось добавить позицию',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openCompleteModal = (item: ShoppingItem) => {
    if (item.isBought) {
      void api
        .completeShoppingItem(item.id, { isBought: false })
        .then(async () => {
          await Promise.all([loadData(), refreshCounts()]);
        });
      return;
    }

    const defaultDate = new Date();
    defaultDate.setFullYear(defaultDate.getFullYear() + 2);
    setCompletingItem(item);
    setNewExpiresAt(defaultDate.toISOString().slice(0, 10));
    setCompleteKitId(item.targetKitId || kits[0]?.id || '');
  };

  const handleCompleteSubmit = async (e: FormEvent, withMedicineUpdate: boolean) => {
    e.preventDefault();
    if (!completingItem) return;
    setCompleting(true);
    try {
      const res = await api.completeShoppingItem(completingItem.id, {
        isBought: true,
        expiresAt: withMedicineUpdate && newExpiresAt ? newExpiresAt : undefined,
        kitId: withMedicineUpdate && completeKitId ? completeKitId : undefined,
      });
      setCompletingItem(null);
      showToast(
        res.medicineUpdated
          ? 'Куплено и обновлено в аптечке'
          : 'Отмечено как купленное'
      );
      await Promise.all([loadData(), refreshCounts()]);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Не удалось завершить покупку',
        'error'
      );
    } finally {
      setCompleting(false);
    }
  };

  const handleDelete = async (item: ShoppingItem) => {
    await api.deleteShoppingItem(item.id);
    showToast('Позиция удалена');
    await Promise.all([loadData(), refreshCounts()]);
  };

  const handleClearBought = async () => {
    await api.clearBoughtShoppingItems();
    showToast('Купленные позиции очищены');
    await Promise.all([loadData(), refreshCounts()]);
  };

  const pendingItems = items.filter((item) => !item.isBought);
  const boughtItems = items.filter((item) => item.isBought);

  return (
    <div className="stack-md">
      <div className="mint-hero">
        <div className="row-between">
          <div>
            <h1 className="page-title">Купить в аптеке</h1>
            <p className="page-subtitle">Общий список покупок семьи</p>
          </div>
          {!loading && items.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 38, padding: '8px 14px' }}
              onClick={openAddModal}
            >
              <PlusIcon />
              <span>Добавить</span>
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Загружаем список покупок...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShoppingBagIcon width={26} height={26} />}
          title="Список покупок пуст"
          description="Сюда можно отправлять закончившиеся или просроченные лекарства из аптечек и уведомлений."
          action={
            <button type="button" className="btn btn-primary" onClick={openAddModal}>
              <PlusIcon />
              <span>Добавить в покупки</span>
            </button>
          }
        />
      ) : (
        <div className="stack-md">
          {pendingItems.length > 0 && (
            <section className="stack-xs">
              <h2 className="section-title">Нужно купить ({pendingItems.length})</h2>
              <div className="cards-grid">
                {pendingItems.map((item) => (
                  <article
                    key={item.id}
                    className="card stack-xs"
                    style={{ justifyContent: 'space-between' }}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <div className="row" style={{ gap: 12, alignItems: 'flex-start', minWidth: 0 }}>
                        <div className="icon-tile" aria-hidden="true">
                          <ShoppingBagIcon width={18} height={18} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
                            {item.name}
                          </h3>
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                            {CATEGORY_LABELS[item.category] || CATEGORY_LABELS.other}
                            {item.quantity ? ` · ${item.quantity}` : ''}
                            {item.targetKitName ? ` · в «${item.targetKitName}»` : ''}
                          </div>
                          {item.note && (
                            <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                              {item.note}
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 34, fontSize: 13, padding: '6px 12px', flexShrink: 0 }}
                        onClick={() => openCompleteModal(item)}
                      >
                        Куплено
                      </button>
                    </div>

                    <div
                      className="row-between"
                      style={{
                        marginTop: 6,
                        paddingTop: 8,
                        borderTop: '1px solid var(--border-hairline)',
                      }}
                    >
                      <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                        {item.addedByName || ''}
                      </span>
                      <button
                        type="button"
                        className="btn-icon btn-icon--danger"
                        title="Удалить"
                        aria-label="Удалить"
                        onClick={() => void handleDelete(item)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {boughtItems.length > 0 && (
            <section className="stack-xs">
              <div className="row-between">
                <h2 className="section-title" style={{ marginBottom: 4 }}>
                  Уже куплено ({boughtItems.length})
                </h2>
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: 12 }}
                  onClick={() => void handleClearBought()}
                >
                  Очистить
                </button>
              </div>
              <div className="stack-xs">
                {boughtItems.map((item) => (
                  <article
                    key={item.id}
                    className="card row-between"
                    style={{ opacity: 0.72, padding: 12 }}
                  >
                    <div>
                      <div style={{ textDecoration: 'line-through', fontWeight: 500 }}>
                        {item.name}
                      </div>
                      {item.targetKitName && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          В аптечку «{item.targetKitName}»
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ fontSize: 12 }}
                      onClick={() => openCompleteModal(item)}
                    >
                      Вернуть
                    </button>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {addOpen && (
        <Modal title="Добавить в список покупок" onClose={() => setAddOpen(false)}>
          <form className="stack-md" onSubmit={handleAddItem}>
            <div className="field">
              <span className="field-label">Название</span>
              <input
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например, Пластырь или Ибупрофен"
                required
                autoFocus
              />
              {templateSuggestions.length > 0 && (
                <div className="chips-row" style={{ flexWrap: 'wrap', marginTop: 4 }}>
                  {templateSuggestions.map((tpl) => (
                    <button
                      key={tpl.name}
                      type="button"
                      className="chip"
                      onClick={() => applyTemplate(tpl)}
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label className="field">
              <span className="field-label">Категория</span>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as MedicineCategory)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {kits.length > 0 && (
              <label className="field">
                <span className="field-label">Для какой аптечки</span>
                <select
                  className="select"
                  value={targetKitId}
                  onChange={(e) => setTargetKitId(e.target.value)}
                >
                  <option value="">Без привязки к аптечке</option>
                  {kits.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field">
              <span className="field-label">Количество (необязательно)</span>
              <input
                type="text"
                className="input"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Например, 1 уп."
              />
            </label>

            <label className="field">
              <span className="field-label">Комментарий (необязательно)</span>
              <input
                type="text"
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Например, детский сироп без сахара"
              />
            </label>

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAddOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Добавляем...' : 'Добавить'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {completingItem && (
        <Modal
          title={`Куплено: ${completingItem.name}`}
          onClose={() => setCompletingItem(null)}
        >
          <form
            className="stack-md"
            onSubmit={(e) => void handleCompleteSubmit(e, true)}
          >
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
              Укажите срок годности новой упаковки, чтобы сразу обновить или добавить препарат в аптечку.
            </p>

            <label className="field">
              <span className="field-label">Срок годности новой упаковки</span>
              <input
                type="date"
                className="input"
                value={newExpiresAt}
                onChange={(e) => setNewExpiresAt(e.target.value)}
                required
              />
            </label>

            {kits.length > 0 && (
              <label className="field">
                <span className="field-label">Положить в аптечку</span>
                <select
                  className="select"
                  value={completeKitId}
                  onChange={(e) => setCompleteKitId(e.target.value)}
                >
                  {kits.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="stack-xs">
              <button type="submit" className="btn btn-primary btn-full" disabled={completing}>
                {completing ? 'Сохраняем...' : 'Отметить купленным и обновить аптечку'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-full"
                disabled={completing}
                onClick={(e) => void handleCompleteSubmit(e, false)}
              >
                Просто отметить купленным
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

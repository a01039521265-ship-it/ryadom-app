import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';
import { EmptyState } from '../components/EmptyState';
import { ChevronLeftIcon, KitIcon, PlusIcon } from '../components/Icons';
import { MedicineCard } from '../components/MedicineCard';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  MEDICINE_TEMPLATES,
  PAO_OPTIONS,
  type MedicineTemplate,
} from '../data/medicineTemplates';
import type { KitWithStats, MedicineCategory, MedicineWithStatus } from '../types/domain';
import { lastDayOfMonthIso, RU_MONTHS } from '../utils/format';

export function KitDetailPage() {
  const { kitId } = useParams<{ kitId: string }>();
  const navigate = useNavigate();
  const { refreshCounts, syncVersion } = useAuth();
  const { showToast } = useToast();

  const [kit, setKit] = useState<KitWithStats | null>(null);
  const [allKits, setAllKits] = useState<KitWithStats[]>([]);
  const [medicines, setMedicines] = useState<MedicineWithStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Модалка добавления/редактирования препарата
  const [medModalOpen, setMedModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<MedicineWithStatus | null>(null);
  const [medName, setMedName] = useState('');
  const [medCategory, setMedCategory] = useState<MedicineCategory>('other');
  const [expiryMode, setExpiryMode] = useState<'exact' | 'month'>('exact');
  const [medExpiresAt, setMedExpiresAt] = useState('');
  const [expiryMonth, setExpiryMonth] = useState(new Date().getMonth() + 1);
  const [expiryYear, setExpiryYear] = useState(new Date().getFullYear() + 1);
  const [medPaoDays, setMedPaoDays] = useState('');
  const [medOpenedAt, setMedOpenedAt] = useState('');
  const [medKitId, setMedKitId] = useState('');
  const [medQuantity, setMedQuantity] = useState('');
  const [medNote, setMedNote] = useState('');
  const [medSubmitting, setMedSubmitting] = useState(false);
  const [medError, setMedError] = useState('');

  // Модалка редактирования аптечки
  const [kitModalOpen, setKitModalOpen] = useState(false);
  const [kitName, setKitName] = useState('');
  const [kitDesc, setKitDesc] = useState('');

  // Подтверждение удаления
  const [medToDelete, setMedToDelete] = useState<MedicineWithStatus | null>(null);
  const [confirmDeleteKit, setConfirmDeleteKit] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadKitData = useCallback(async () => {
    if (!kitId) return;
    try {
      const [kitRes, medsRes, kitsRes] = await Promise.all([
        api.getKit(kitId),
        api.listKitMedicines(kitId),
        api.listKits(),
      ]);
      setKit(kitRes.kit);
      setMedicines(medsRes.medicines);
      setAllKits(kitsRes.kits);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить аптечку');
    } finally {
      setLoading(false);
    }
  }, [kitId]);

  useEffect(() => {
    void loadKitData();
  }, [loadKitData, syncVersion]);

  const templateSuggestions = useMemo(() => {
    if (editingMed) return [];
    const needle = medName.trim().toLowerCase();
    if (needle.length < 2) return [];
    return MEDICINE_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(needle) &&
        t.name.toLowerCase() !== needle
    ).slice(0, 4);
  }, [medName, editingMed]);

  const applyTemplate = (tpl: MedicineTemplate) => {
    setMedName(tpl.name);
    setMedCategory(tpl.category);
    if (!medNote.trim()) {
      setMedNote(tpl.defaultNote);
    }
    if (tpl.defaultPaoDays) {
      setMedPaoDays(String(tpl.defaultPaoDays));
    }
  };

  const openAddMedicine = () => {
    const now = new Date();
    setEditingMed(null);
    setMedName('');
    setMedCategory('other');
    setExpiryMode('exact');
    setMedExpiresAt('');
    setExpiryMonth(now.getMonth() + 1);
    setExpiryYear(now.getFullYear() + 1);
    setMedPaoDays('');
    setMedOpenedAt('');
    setMedKitId(kitId ?? '');
    setMedQuantity('');
    setMedNote('');
    setMedError('');
    setMedModalOpen(true);
  };

  const openEditMedicine = (med: MedicineWithStatus) => {
    const [y, m] = med.expiresAt.split('-').map(Number);
    setEditingMed(med);
    setMedName(med.name);
    setMedCategory(med.category || 'other');
    setExpiryMode('exact');
    setMedExpiresAt(med.expiresAt);
    if (y && m) {
      setExpiryYear(y);
      setExpiryMonth(m);
    }
    setMedPaoDays(med.paoDays ? String(med.paoDays) : '');
    setMedOpenedAt(med.openedAt ?? '');
    setMedKitId(med.kitId);
    setMedQuantity(med.quantity ?? '');
    setMedNote(med.note ?? '');
    setMedError('');
    setMedModalOpen(true);
  };

  const handleSaveMedicine = async (e: FormEvent) => {
    e.preventDefault();
    if (!kitId) return;
    setMedError('');
    setMedSubmitting(true);

    const resolvedExpiresAt =
      expiryMode === 'month'
        ? lastDayOfMonthIso(expiryYear, expiryMonth)
        : medExpiresAt;
    const parsedPao = medPaoDays ? Number(medPaoDays) : null;
    const resolvedOpenedAt = parsedPao && medOpenedAt ? medOpenedAt : null;

    try {
      if (editingMed) {
        const moved = medKitId && medKitId !== editingMed.kitId;
        await api.updateMedicine(editingMed.id, {
          name: medName,
          category: medCategory,
          expiresAt: resolvedExpiresAt,
          paoDays: parsedPao,
          openedAt: resolvedOpenedAt,
          quantity: medQuantity || null,
          note: medNote || null,
          kitId: moved ? medKitId : undefined,
        });
        showToast(moved ? 'Препарат перенесён в другую аптечку' : 'Препарат обновлён');
      } else {
        await api.createMedicine(kitId, {
          name: medName,
          category: medCategory,
          expiresAt: resolvedExpiresAt,
          paoDays: parsedPao,
          openedAt: resolvedOpenedAt,
          quantity: medQuantity || undefined,
          note: medNote || undefined,
        });
        showToast('Препарат добавлен');
      }
      setMedModalOpen(false);
      await Promise.all([loadKitData(), refreshCounts()]);
    } catch (err) {
      setMedError(err instanceof ApiError ? err.message : 'Не удалось сохранить препарат');
    } finally {
      setMedSubmitting(false);
    }
  };

  const handleMarkOpened = async (med: MedicineWithStatus) => {
    try {
      await api.markMedicineOpenedToday(med.id);
      showToast(`Отмечено вскрытие для «${med.name}»`);
      await Promise.all([loadKitData(), refreshCounts()]);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Не удалось отметить вскрытие',
        'error'
      );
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

  const handleConfirmDeleteMedicine = async () => {
    if (!medToDelete) return;
    setDeleting(true);
    try {
      await api.deleteMedicine(medToDelete.id);
      setMedToDelete(null);
      showToast('Препарат удалён');
      await Promise.all([loadKitData(), refreshCounts()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось удалить препарат');
    } finally {
      setDeleting(false);
    }
  };

  const openEditKit = () => {
    if (!kit) return;
    setKitName(kit.name);
    setKitDesc(kit.description ?? '');
    setKitModalOpen(true);
  };

  const handleUpdateKit = async (e: FormEvent) => {
    e.preventDefault();
    if (!kitId) return;
    await api.updateKit(kitId, {
      name: kitName,
      description: kitDesc || null,
    });
    setKitModalOpen(false);
    showToast('Настройки аптечки сохранены');
    await loadKitData();
  };

  const handleConfirmDeleteKit = async () => {
    if (!kitId) return;
    setDeleting(true);
    try {
      await api.deleteKit(kitId);
      setConfirmDeleteKit(false);
      setKitModalOpen(false);
      showToast('Аптечка удалена');
      await refreshCounts();
      navigate('/');
    } finally {
      setDeleting(false);
    }
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 12 }, (_, idx) => currentYear - 1 + idx);

  return (
    <div className="stack-md">
      <div className="row-between" style={{ paddingTop: 16 }}>
        <Link to="/" className="btn btn-ghost" style={{ paddingLeft: 4 }}>
          <ChevronLeftIcon />
          <span>Все аптечки</span>
        </Link>

        {kit && (
          <button type="button" className="btn btn-ghost" onClick={openEditKit}>
            Настроить
          </button>
        )}
      </div>

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Загружаем состав аптечки...
        </div>
      ) : error ? (
        <div className="alert-error">{error}</div>
      ) : kit ? (
        <>
          <div className="row-between" style={{ alignItems: 'flex-start' }}>
            <div>
              <h1 className="page-title">{kit.name}</h1>
              {kit.description && <p className="page-subtitle">{kit.description}</p>}
            </div>
            {medicines.length > 0 && (
              <button type="button" className="btn btn-primary" onClick={openAddMedicine}>
                <PlusIcon />
                <span>Препарат</span>
              </button>
            )}
          </div>

          {medicines.length === 0 ? (
            <EmptyState
              icon={<KitIcon width={28} height={28} />}
              title="В этой аптечке пока пусто"
              description="Добавьте первый препарат с указанием срока годности — семья сразу его увидит."
              action={
                <button type="button" className="btn btn-primary" onClick={openAddMedicine}>
                  <PlusIcon />
                  <span>Добавить препарат</span>
                </button>
              }
            />
          ) : (
            <div className="cards-grid">
              {medicines.map((med) => (
                <MedicineCard
                  key={med.id}
                  medicine={med}
                  onEdit={openEditMedicine}
                  onDelete={(item) => setMedToDelete(item)}
                  onMarkOpened={(item) => void handleMarkOpened(item)}
                  onAddToShopping={(item) => void handleAddToShopping(item)}
                />
              ))}
            </div>
          )}
        </>
      ) : null}

      {medModalOpen && (
        <Modal
          title={editingMed ? 'Редактировать препарат' : 'Новый препарат'}
          onClose={() => setMedModalOpen(false)}
        >
          <form className="stack-md" onSubmit={handleSaveMedicine}>
            {medError && <div className="alert-error">{medError}</div>}

            <div className="field">
              <span className="field-label">Название препарата</span>
              <input
                type="text"
                className="input"
                value={medName}
                onChange={(e) => setMedName(e.target.value)}
                placeholder="Например, Нурофен 200 мг"
                required
                autoFocus
              />

              {templateSuggestions.length > 0 && (
                <div className="stack-xs" style={{ marginTop: 4 }}>
                  <span className="field-hint">Быстрая подсказка:</span>
                  <div className="chips-row" style={{ flexWrap: 'wrap' }}>
                    {templateSuggestions.map((tpl) => (
                      <button
                        key={tpl.name}
                        type="button"
                        className="chip"
                        onClick={() => applyTemplate(tpl)}
                      >
                        {tpl.name} · {CATEGORY_LABELS[tpl.category]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <label className="field">
              <span className="field-label">Категория / назначение</span>
              <select
                className="select"
                value={medCategory}
                onChange={(e) => setMedCategory(e.target.value as MedicineCategory)}
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {editingMed && allKits.length > 1 && (
              <label className="field">
                <span className="field-label">Аптечка</span>
                <select
                  className="select"
                  value={medKitId}
                  onChange={(e) => setMedKitId(e.target.value)}
                >
                  {allKits.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="field">
              <span className="field-label">Срок годности на упаковке</span>
              <div className="segmented">
                <button
                  type="button"
                  className={`segmented-btn ${expiryMode === 'exact' ? 'active' : ''}`}
                  onClick={() => setExpiryMode('exact')}
                >
                  Точная дата
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${expiryMode === 'month' ? 'active' : ''}`}
                  onClick={() => setExpiryMode('month')}
                >
                  Месяц и год
                </button>
              </div>

              {expiryMode === 'exact' ? (
                <input
                  type="date"
                  className="input"
                  value={medExpiresAt}
                  onChange={(e) => setMedExpiresAt(e.target.value)}
                  required
                />
              ) : (
                <div className="row">
                  <select
                    className="select"
                    value={expiryMonth}
                    onChange={(e) => setExpiryMonth(Number(e.target.value))}
                    aria-label="Месяц окончания срока годности"
                  >
                    {RU_MONTHS.map((label, idx) => (
                      <option key={label} value={idx + 1}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="select"
                    value={expiryYear}
                    onChange={(e) => setExpiryYear(Number(e.target.value))}
                    aria-label="Год окончания срока годности"
                  >
                    {yearOptions.map((year) => (
                      <option key={year} value={year}>
                        {year}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {expiryMode === 'month' && (
                <span className="field-hint">
                  Будет сохранён последний день месяца: {lastDayOfMonthIso(expiryYear, expiryMonth)}
                </span>
              )}
            </div>

            <label className="field">
              <span className="field-label">Срок после вскрытия (для капель, сиропов, мазей)</span>
              <select
                className="select"
                value={medPaoDays}
                onChange={(e) => setMedPaoDays(e.target.value)}
              >
                {PAO_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {medPaoDays && (
              <label className="field">
                <span className="field-label">Дата вскрытия (если уже открывали)</span>
                <input
                  type="date"
                  className="input"
                  value={medOpenedAt}
                  onChange={(e) => setMedOpenedAt(e.target.value)}
                  max={new Date().toISOString().slice(0, 10)}
                />
              </label>
            )}

            <label className="field">
              <span className="field-label">Количество (необязательно)</span>
              <input
                type="text"
                className="input"
                value={medQuantity}
                onChange={(e) => setMedQuantity(e.target.value)}
                placeholder="Например, 12 таб. или 1 флакон"
              />
            </label>

            <label className="field">
              <span className="field-label">Заметка (необязательно)</span>
              <textarea
                className="textarea"
                value={medNote}
                onChange={(e) => setMedNote(e.target.value)}
                placeholder="От чего помогает или как принимать"
              />
            </label>

            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setMedModalOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={medSubmitting}>
                {medSubmitting ? 'Сохраняем...' : 'Сохранить'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {kitModalOpen && kit && (
        <Modal title="Настройки аптечки" onClose={() => setKitModalOpen(false)}>
          <form className="stack-md" onSubmit={handleUpdateKit}>
            <label className="field">
              <span className="field-label">Название</span>
              <input
                type="text"
                className="input"
                value={kitName}
                onChange={(e) => setKitName(e.target.value)}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Описание / место хранения</span>
              <input
                type="text"
                className="input"
                value={kitDesc}
                onChange={(e) => setKitDesc(e.target.value)}
              />
            </label>

            <div className="row-between" style={{ paddingTop: 6 }}>
              <button
                type="button"
                className="btn btn-danger-soft"
                onClick={() => setConfirmDeleteKit(true)}
              >
                Удалить аптечку
              </button>
              <button type="submit" className="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </Modal>
      )}

      {medToDelete && (
        <ConfirmModal
          title="Удалить препарат?"
          description={`«${medToDelete.name}» будет удалён из аптечки у всех участников семьи.`}
          confirmLabel="Удалить"
          danger
          busy={deleting}
          onConfirm={handleConfirmDeleteMedicine}
          onClose={() => setMedToDelete(null)}
        />
      )}

      {confirmDeleteKit && kit && (
        <ConfirmModal
          title="Удалить аптечку?"
          description={`Аптечка «${kit.name}» и все препараты в ней будут удалены безвозвратно.`}
          confirmLabel="Удалить аптечку"
          danger
          busy={deleting}
          onConfirm={handleConfirmDeleteKit}
          onClose={() => setConfirmDeleteKit(false)}
        />
      )}
    </div>
  );
}

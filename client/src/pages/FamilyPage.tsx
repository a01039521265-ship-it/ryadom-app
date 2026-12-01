import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { ConfirmModal } from '../components/ConfirmModal';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Family, FamilyMember, FamilyRole } from '../types/domain';
import { formatRuDate } from '../utils/format';

const THRESHOLD_OPTIONS = [7, 14, 30, 60];

export function FamilyPage() {
  const { user, logout, setSession, refreshSession, syncVersion } = useAuth();
  const { showToast } = useToast();

  const [family, setFamily] = useState<Family | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Редактирование профиля
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [profileBirthDate, setProfileBirthDate] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Настройки семьи (для владельца)
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [familyNameInput, setFamilyNameInput] = useState('');
  const [thresholdInput, setThresholdInput] = useState(30);
  const [familySaving, setFamilySaving] = useState(false);

  // Подтверждения действий
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<FamilyMember | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadFamily = useCallback(async () => {
    try {
      const res = await api.getFamily();
      setFamily(res.family);
      setRole(res.role);
      setMembers(res.members);
      setError('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить данные семьи');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFamily();
  }, [loadFamily, syncVersion]);

  const handleCopyCode = async () => {
    if (!family) return;
    await navigator.clipboard.writeText(family.inviteCode);
    showToast(`Код ${family.inviteCode} скопирован`);
  };

  const handleShareLink = async () => {
    if (!family) return;
    const inviteUrl = `${window.location.origin}/invite/${family.inviteCode}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Приглашение в семью «${family.name}»`,
          text: `Присоединяйся к нашей семейной аптечке в «Рядом» (код ${family.inviteCode})`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Если пользователь отменил share sheet, копируем ссылку в буфер
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    showToast('Ссылка-приглашение скопирована');
  };

  const handleRegenerate = async () => {
    setActionBusy(true);
    try {
      const res = await api.regenerateInviteCode();
      setFamily(res.family);
      setConfirmRegenerate(false);
      showToast('Код приглашения обновлён');
      await refreshSession();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось обновить код');
    } finally {
      setActionBusy(false);
    }
  };

  const openProfileModal = () => {
    if (!user) return;
    setProfileName(user.fullName ?? '');
    setProfileBirthDate(user.birthDate ?? '');
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      const session = await api.updateProfile({
        fullName: profileName,
        birthDate: profileBirthDate,
      });
      setSession(session);
      setProfileOpen(false);
      showToast('Анкета обновлена');
      await loadFamily();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось обновить анкету');
    } finally {
      setProfileSaving(false);
    }
  };

  const openFamilySettings = () => {
    if (!family) return;
    setFamilyNameInput(family.name);
    setThresholdInput(family.expiringSoonDays);
    setFamilyModalOpen(true);
  };

  const handleSaveFamilySettings = async (e: FormEvent) => {
    e.preventDefault();
    setFamilySaving(true);
    try {
      const res = await api.updateFamily({
        name: familyNameInput,
        expiringSoonDays: thresholdInput,
      });
      setFamily(res.family);
      setFamilyModalOpen(false);
      showToast('Настройки семьи сохранены');
      await refreshSession();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось обновить настройки семьи');
    } finally {
      setFamilySaving(false);
    }
  };

  const handleLeaveFamily = async () => {
    setActionBusy(true);
    try {
      const session = await api.leaveFamily();
      setConfirmLeave(false);
      showToast('Вы вышли из семьи');
      setSession(session);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось выйти из семьи');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!memberToRemove) return;
    setActionBusy(true);
    try {
      await api.removeFamilyMember(memberToRemove.userId);
      setMemberToRemove(null);
      showToast('Участник удалён из семьи');
      await loadFamily();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось удалить участника');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="stack-md">
      <header className="page-header">
        <div>
          <h1 className="page-title">Семья и профиль</h1>
          <p className="page-subtitle">Совместный доступ к домашним аптечкам</p>
        </div>
      </header>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          Загружаем данные семьи...
        </div>
      ) : (
        <>
          {family && (
            <section className="card stack-md">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                    СЕМЬЯ
                  </span>
                  <h2 style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 700 }}>
                    {family.name}
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                    Уведомления за {family.expiringSoonDays} дн. до окончания срока
                  </p>
                </div>

                {role === 'owner' && (
                  <button type="button" className="btn btn-ghost" onClick={openFamilySettings}>
                    Настроить
                  </button>
                )}
              </div>

              <div
                className="stack-sm"
                style={{
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                }}
              >
                <div className="row-between">
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Код приглашения для близких
                    </div>
                    <div
                      style={{
                        fontSize: 20,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        marginTop: 2,
                      }}
                    >
                      {family.inviteCode}
                    </div>
                  </div>
                  <button type="button" className="btn btn-secondary" onClick={handleCopyCode}>
                    Скопировать
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={handleShareLink}
                >
                  Поделиться ссылкой-приглашением
                </button>
              </div>

              {role === 'owner' && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: 13 }}
                    onClick={() => setConfirmRegenerate(true)}
                  >
                    Сгенерировать новый код
                  </button>
                </div>
              )}
            </section>
          )}

          <section className="stack-xs">
            <h2 className="section-title">Участники ({members.length})</h2>
            <div className="cards-grid">
              {members.map((member) => (
                <div key={member.id} className="card row-between" style={{ padding: 14 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>
                      {member.fullName}
                      {member.userId === user?.id ? ' (вы)' : ''}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {member.email} · {member.authProvider === 'apple' ? 'Apple' : 'Google'}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <span className="badge badge-neutral">
                      {member.role === 'owner' ? 'Создатель' : 'Участник'}
                    </span>
                    {role === 'owner' && member.userId !== user?.id && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ fontSize: 12, color: 'var(--status-expired-text)' }}
                        onClick={() => setMemberToRemove(member)}
                      >
                        Убрать
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {user && (
        <section className="stack-xs">
          <div className="row-between">
            <h2 className="section-title" style={{ marginBottom: 4 }}>
              Моя анкета
            </h2>
            <button type="button" className="btn btn-ghost" onClick={openProfileModal}>
              Редактировать
            </button>
          </div>
          <div className="card stack-sm">
            <div className="row-between">
              <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>ФИО</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{user.fullName}</span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>Дата рождения</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>
                {user.birthDate ? formatRuDate(user.birthDate) : '—'}
              </span>
            </div>
            <div className="row-between">
              <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>Аккаунт</span>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{user.email}</span>
            </div>

            <div className="stack-xs" style={{ marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={() => setConfirmLeave(true)}
              >
                Выйти из семьи / сменить семью
              </button>
              <button
                type="button"
                className="btn btn-danger-soft btn-full"
                onClick={() => void logout()}
              >
                Выйти из аккаунта
              </button>
            </div>
          </div>
        </section>
      )}

      {profileOpen && (
        <Modal title="Редактировать анкету" onClose={() => setProfileOpen(false)}>
          <form className="stack-md" onSubmit={handleSaveProfile}>
            <label className="field">
              <span className="field-label">ФИО</span>
              <input
                type="text"
                className="input"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                required
                minLength={2}
              />
            </label>
            <label className="field">
              <span className="field-label">Дата рождения</span>
              <input
                type="date"
                className="input"
                value={profileBirthDate}
                onChange={(e) => setProfileBirthDate(e.target.value)}
                max={new Date().toISOString().slice(0, 10)}
                required
              />
            </label>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setProfileOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                {profileSaving ? 'Сохраняем...' : 'Сохранить'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {familyModalOpen && (
        <Modal title="Настройки семьи" onClose={() => setFamilyModalOpen(false)}>
          <form className="stack-md" onSubmit={handleSaveFamilySettings}>
            <label className="field">
              <span className="field-label">Название семьи</span>
              <input
                type="text"
                className="input"
                value={familyNameInput}
                onChange={(e) => setFamilyNameInput(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Предупреждать об истечении срока</span>
              <select
                className="select"
                value={thresholdInput}
                onChange={(e) => setThresholdInput(Number(e.target.value))}
              >
                {THRESHOLD_OPTIONS.map((days) => (
                  <option key={days} value={days}>
                    За {days} дней
                  </option>
                ))}
              </select>
            </label>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setFamilyModalOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-primary" disabled={familySaving}>
                {familySaving ? 'Сохраняем...' : 'Сохранить'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmRegenerate && (
        <ConfirmModal
          title="Обновить код приглашения?"
          description="Старый код и ссылки по нему перестанут действовать для новых участников."
          confirmLabel="Обновить код"
          busy={actionBusy}
          onConfirm={handleRegenerate}
          onClose={() => setConfirmRegenerate(false)}
        />
      )}

      {confirmLeave && (
        <ConfirmModal
          title="Выйти из семьи?"
          description={
            members.length <= 1
              ? 'Вы единственный участник: при выходе эта семья и все её аптечки будут удалены, а вы сможете создать новую или присоединиться по коду.'
              : 'Вы вернётесь на экран выбора семьи, где сможете создать новую или ввести другой код приглашения.'
          }
          confirmLabel="Выйти из семьи"
          danger
          busy={actionBusy}
          onConfirm={handleLeaveFamily}
          onClose={() => setConfirmLeave(false)}
        />
      )}

      {memberToRemove && (
        <ConfirmModal
          title="Убрать участника?"
          description={`${memberToRemove.fullName} потеряет доступ к аптечкам вашей семьи.`}
          confirmLabel="Убрать"
          danger
          busy={actionBusy}
          onConfirm={handleRemoveMember}
          onClose={() => setMemberToRemove(null)}
        />
      )}
    </div>
  );
}

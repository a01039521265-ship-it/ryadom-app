import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { BrandMark } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { clearPendingInviteCode, getPendingInviteCode } from '../utils/invite';

export function OnboardingPage() {
  const { user, setSession, refreshNotificationCount, logout } = useAuth();
  const initialInvite = getPendingInviteCode() ?? '';

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [birthDate, setBirthDate] = useState(user?.birthDate ?? '');
  const [mode, setMode] = useState<'create' | 'join'>(initialInvite ? 'join' : 'create');
  const [familyName, setFamilyName] = useState('Наша семья');
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const session = await api.completeOnboarding({
        fullName,
        birthDate,
        inviteCode: mode === 'join' ? inviteCode : undefined,
        familyName: mode === 'create' ? familyName : undefined,
      });
      clearPendingInviteCode();
      setSession(session);
      await refreshNotificationCount();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить анкету');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-shell--auth">
      <div className="auth-grid">
        <div className="row-between">
          <div className="row" style={{ gap: 12 }}>
            <BrandMark size={44} />
            <div>
              <h1 className="page-title" style={{ fontSize: 24 }}>
                Давайте познакомимся
              </h1>
              <p className="page-subtitle">Заполните анкету и выберите семью</p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
            Выйти
          </button>
        </div>

        <form className="card stack-md" style={{ padding: 24 }} onSubmit={handleSubmit}>
          {error && <div className="alert-error">{error}</div>}

          <label className="field">
            <span className="field-label">ФИО</span>
            <input
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Например, Смирнова Анна Петровна"
              required
              minLength={2}
            />
          </label>

          <label className="field">
            <span className="field-label">Дата рождения</span>
            <input
              type="date"
              className="input"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              max={new Date().toISOString().slice(0, 10)}
              required
            />
          </label>

          <div className="field">
            <span className="field-label">Семейная аптечка</span>
            <div className="segmented">
              <button
                type="button"
                className={`segmented-btn ${mode === 'create' ? 'active' : ''}`}
                onClick={() => setMode('create')}
              >
                Создать семью
              </button>
              <button
                type="button"
                className={`segmented-btn ${mode === 'join' ? 'active' : ''}`}
                onClick={() => setMode('join')}
              >
                Есть код
              </button>
            </div>
          </div>

          {mode === 'create' ? (
            <label className="field">
              <span className="field-label">Название семьи</span>
              <input
                type="text"
                className="input"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="Например, Семья Смирновых"
                required
              />
              <span className="field-hint">
                После создания вы получите код приглашения, чтобы добавить близких.
              </span>
            </label>
          ) : (
            <label className="field">
              <span className="field-label">Код приглашения</span>
              <input
                type="text"
                className="input"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Например, RYD-2026"
                required
              />
              <span className="field-hint">
                Попросите код у члена семьи или введите <strong>RYD-2026</strong> для тестовой семьи.
              </span>
            </label>
          )}

          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Сохраняем...' : 'Перейти к аптечкам'}
          </button>
        </form>
      </div>
    </div>
  );
}

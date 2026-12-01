import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { AppleLogo, BrandMark, GoogleLogo } from '../components/Icons';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import type { AuthProvider } from '../types/domain';
import { getPendingInviteCode } from '../utils/invite';

const DEMO_PRESETS: Array<{ label: string; email: string; hint: string }> = [
  {
    label: 'Елена Иванова (демо-семья)',
    email: 'elena.demo@ryadom.local',
    hint: 'Уже есть семья и примеры аптечек (код RYD-2026)',
  },
  {
    label: 'Анна (новый аккаунт)',
    email: 'anna.new@ryadom.local',
    hint: 'Пройдёт анкету ФИО и создаст или присоединится к семье',
  },
  {
    label: 'Максим (новый аккаунт)',
    email: 'maxim.new@ryadom.local',
    hint: 'Удобно для проверки входа второго члена семьи',
  },
];

const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: 'Вы отменили вход через Google.',
  oauth_state: 'Сессия входа через Google устарела. Попробуйте войти ещё раз.',
  oauth_token: 'Не удалось подтвердить авторизацию в Google.',
  oauth_profile: 'Не удалось получить email из профиля Google.',
};

export function LoginPage() {
  const { setSession, refreshNotificationCount } = useAuth();
  const [searchParams] = useSearchParams();
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [demoModeAvailable, setDemoModeAvailable] = useState(true);
  const [modalProvider, setModalProvider] = useState<AuthProvider | null>(null);
  const [email, setEmail] = useState('anna.new@ryadom.local');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const oauthErrorCode = searchParams.get('error');
  const oauthErrorMessage = oauthErrorCode
    ? OAUTH_ERRORS[oauthErrorCode] || 'Не удалось выполнить вход. Попробуйте ещё раз.'
    : '';
  const pendingInvite = getPendingInviteCode();

  useEffect(() => {
    api
      .getAuthProviders()
      .then((res) => {
        setGoogleOAuthEnabled(res.googleOAuthEnabled);
        setDemoModeAvailable(res.demoModeAvailable);
      })
      .catch(() => {});
  }, []);

  const handleProviderClick = (provider: AuthProvider) => {
    setError('');
    if (provider === 'google' && googleOAuthEnabled) {
      window.location.href = '/api/auth/google';
      return;
    }
    if (!demoModeAvailable) {
      setError('Этот способ входа сейчас не настроен на сервере.');
      return;
    }
    setModalProvider(provider);
  };

  const handleDemoSubmit = async (targetEmail: string) => {
    if (!modalProvider) return;
    setError('');
    setSubmitting(true);
    try {
      const session = await api.loginDemoOAuth({
        provider: modalProvider,
        email: targetEmail,
      });
      setSession(session);
      if (session.user.onboardingCompleted && session.family) {
        await refreshNotificationCount();
      }
      setModalProvider(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось выполнить вход');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-shell--auth">
      <div className="auth-grid">
        <div className="auth-hero">
          <div className="row" style={{ gap: 14 }}>
            <BrandMark size={48} />
            <div>
              <h1 className="page-title" style={{ fontSize: 30 }}>
                Рядом
              </h1>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Семейная аптечка
              </div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 17, color: 'var(--text-main)', maxWidth: 400 }}>
            Спокойный порядок в домашних лекарствах для всей семьи: от поиска нужной таблетки до контроля сроков после вскрытия.
          </p>

          <div className="auth-highlights">
            <div className="auth-highlight-item">
              <span className="auth-highlight-dot" />
              <span>Общий доступ по приглашению с любого устройства</span>
            </div>
            <div className="auth-highlight-item">
              <span className="auth-highlight-dot" />
              <span>Напоминания о сроках годности и дате вскрытия</span>
            </div>
            <div className="auth-highlight-item">
              <span className="auth-highlight-dot" />
              <span>Единый список того, что пора докупить в аптеке</span>
            </div>
          </div>
        </div>

        <div className="stack-md">
          {pendingInvite && (
            <div className="alert-warm" style={{ fontSize: 14 }}>
              Вы переходите по приглашению в семью (код <strong>{pendingInvite}</strong>). Войдите,
              чтобы заполнить анкету и присоединиться.
            </div>
          )}

          <div className="card stack-md" style={{ padding: 24 }}>
            <div className="stack-xs">
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>Вход в приложение</h2>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
                Выберите способ авторизации, чтобы открыть семейную аптечку
              </p>
            </div>

            {oauthErrorMessage && <div className="alert-error">{oauthErrorMessage}</div>}
            {!modalProvider && error && <div className="alert-error">{error}</div>}

            <div className="stack-sm">
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={() => handleProviderClick('apple')}
                style={{ background: '#1D1B18', color: '#FFFFFF', borderColor: '#1D1B18' }}
              >
                <AppleLogo />
                <span>Войти через Apple</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={() => handleProviderClick('google')}
              >
                <GoogleLogo />
                <span>Войти через Google</span>
              </button>
            </div>

            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-subtle)', textAlign: 'center' }}>
              {googleOAuthEnabled
                ? 'Вход через Google работает по OAuth 2.0. Для Apple доступен демо-режим.'
                : 'Локальный режим проверки: вход через Apple и Google эмулируется на сервере.'}
            </p>
          </div>
        </div>
      </div>

      {modalProvider && (
        <Modal
          title={
            modalProvider === 'apple'
              ? 'Вход через Apple (демо-режим)'
              : 'Вход через Google (демо-режим)'
          }
          onClose={() => setModalProvider(null)}
        >
          <div className="stack-md">
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
              Выберите готовый профиль или введите любой email — на сервере создастся реальная сессия.
            </p>

            {error && <div className="alert-error">{error}</div>}

            <div className="stack-xs">
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.email}
                  type="button"
                  className="card card-interactive stack-xs"
                  style={{ textAlign: 'left', padding: 12 }}
                  disabled={submitting}
                  onClick={() => handleDemoSubmit(preset.email)}
                >
                  <span style={{ fontWeight: 600, fontSize: 14 }}>{preset.label}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{preset.hint}</span>
                </button>
              ))}
            </div>

            <form
              className="stack-sm"
              style={{ paddingTop: 12, borderTop: '1px solid var(--border-hairline)' }}
              onSubmit={(e) => {
                e.preventDefault();
                void handleDemoSubmit(email);
              }}
            >
              <label className="field">
                <span className="field-label">Или свой email</span>
                <input
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </label>
              <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
                {submitting ? 'Выполняем вход...' : 'Продолжить'}
              </button>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}

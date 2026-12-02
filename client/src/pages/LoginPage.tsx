import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { AppleLogo, BrandMark, EyeIcon, EyeOffIcon, GoogleLogo } from '../components/Icons';
import { useAuth } from '../context/AuthContext';
import { getPendingInviteCode } from '../utils/invite';
import { suggestEmailCorrection, validateLoginInput } from '../utils/validation';

const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: 'Вы отменили вход через Google.',
  oauth_state: 'Сессия входа через Google устарела. Попробуйте войти ещё раз.',
  oauth_token: 'Не удалось подтвердить авторизацию в Google.',
  oauth_profile: 'Не удалось получить email из профиля Google.',
};

type AuthMode = 'login' | 'register';

export function LoginPage() {
  const { setSession, refreshNotificationCount } = useAuth();
  const [searchParams] = useSearchParams();
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [login, setLogin] = useState('');
  const [loginTouched, setLoginTouched] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const oauthErrorCode = searchParams.get('error');
  const oauthErrorMessage = oauthErrorCode
    ? OAUTH_ERRORS[oauthErrorCode] || 'Не удалось выполнить вход. Попробуйте ещё раз.'
    : '';
  const pendingInvite = getPendingInviteCode();
  const inlineLoginError = loginTouched ? validateLoginInput(login) : null;
  const emailSuggestion = mode === 'register' ? suggestEmailCorrection(login) : null;

  useEffect(() => {
    api
      .getAuthProviders()
      .then((res) => {
        setGoogleOAuthEnabled(res.googleOAuthEnabled);
      })
      .catch(() => {});
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLoginTouched(false);
    setError('');
    setInfoNotice('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
    setLoginTouched(true);

    const loginValidationError = validateLoginInput(login);
    if (loginValidationError) {
      return;
    }
    const trimmedLogin = login.trim();

    if (mode === 'register') {
      if (password.length < 6) {
        setError('Пароль должен содержать минимум 6 символов.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Пароли не совпадают.');
        return;
      }
    } else if (!password) {
      setError('Введите пароль.');
      return;
    }

    setSubmitting(true);
    try {
      const session =
        mode === 'register'
          ? await api.register({ login: trimmedLogin, password })
          : await api.login({ login: trimmedLogin, password });
      setSession(session);
      if (session.user.onboardingCompleted && session.family) {
        await refreshNotificationCount();
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : mode === 'register'
            ? 'Не удалось зарегистрироваться'
            : 'Не удалось выполнить вход'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = () => {
    setError('');
    setInfoNotice('');
    if (googleOAuthEnabled) {
      window.location.href = '/api/auth/google';
      return;
    }
    setInfoNotice(
      'Вход через Google не настроен на сервере — войдите или зарегистрируйтесь по логину и паролю.'
    );
  };

  const handleAppleClick = () => {
    setError('');
    setInfoNotice(
      'Вход через Apple ID пока не подключён — используйте форму логина и пароля выше или Google.'
    );
  };

  return (
    <div className="app-shell--auth">
      <div className="auth-grid">
        <div className="auth-hero">
          <BrandMark size={72} />
          <h1 className="page-title" style={{ fontSize: 30, marginTop: 4 }}>
            Рядом
          </h1>
          <p className="page-subtitle" style={{ fontSize: 15, maxWidth: 340, margin: 0 }}>
            Семейная аптечка: лекарства под рукой и сроки годности под контролем
          </p>
        </div>

        <div className="stack-md">
          {pendingInvite && (
            <div className="alert-warm" style={{ fontSize: 14 }}>
              Вы переходите по приглашению в семью (код <strong>{pendingInvite}</strong>). Войдите
              или зарегистрируйтесь, чтобы заполнить анкету и присоединиться.
            </div>
          )}

          <div className="card stack-md" style={{ padding: 24 }}>
            <div className="segmented" role="tablist" aria-label="Вход или регистрация">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={`segmented-btn ${mode === 'login' ? 'active' : ''}`}
                onClick={() => switchMode('login')}
              >
                Вход
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`segmented-btn ${mode === 'register' ? 'active' : ''}`}
                onClick={() => switchMode('register')}
              >
                Регистрация
              </button>
            </div>

            {oauthErrorMessage && <div className="alert-error">{oauthErrorMessage}</div>}
            {error && <div className="alert-error">{error}</div>}
            {infoNotice && (
              <div className="alert-warm" style={{ fontSize: 13 }}>
                {infoNotice}
              </div>
            )}

            <form className="stack-sm" noValidate onSubmit={(e) => void handleSubmit(e)}>
              <div className="field">
                <label className="field" htmlFor="auth-login-input">
                  <span className="field-label">Логин или email</span>
                  <input
                    id="auth-login-input"
                    type="text"
                    className="input"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    onBlur={() => setLoginTouched(true)}
                    placeholder="Например: maksim или name@mail.ru"
                    autoComplete="username"
                    aria-invalid={Boolean(inlineLoginError)}
                    style={
                      inlineLoginError
                        ? { borderColor: 'var(--status-expired-text)' }
                        : undefined
                    }
                    required
                  />
                </label>

                {inlineLoginError && (
                  <span
                    role="alert"
                    style={{ fontSize: 12, color: 'var(--status-expired-text)', fontWeight: 500 }}
                  >
                    {inlineLoginError}
                  </span>
                )}

                {emailSuggestion && (
                  <div
                    className="row-between"
                    style={{
                      gap: 8,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--mint-soft)',
                      fontSize: 12,
                    }}
                  >
                    <span style={{ color: 'var(--text-main)' }}>
                      Возможно, вы имели в виду <strong>{emailSuggestion}</strong>?
                    </span>
                    <button
                      type="button"
                      className="btn-pill-soft"
                      style={{
                        background: '#FFFFFF',
                        color: 'var(--accent)',
                        padding: '4px 10px',
                        minHeight: 28,
                      }}
                      onClick={() => {
                        setLogin(emailSuggestion);
                        setLoginTouched(true);
                        setError('');
                      }}
                    >
                      Исправить
                    </button>
                  </div>
                )}
              </div>

              <label className="field">
                <span className="field-label">Пароль</span>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Минимум 6 символов' : 'Введите пароль'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    style={{ paddingRight: 44 }}
                    required
                  />
                  <button
                    type="button"
                    className="btn-icon"
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    style={{
                      position: 'absolute',
                      right: 6,
                      top: '50%',
                      transform: 'translateY(-50%)',
                    }}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </label>

              {mode === 'register' && (
                <label className="field">
                  <span className="field-label">Повторите пароль</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Введите пароль ещё раз"
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={submitting}
                style={{ marginTop: 4 }}
              >
                {submitting
                  ? mode === 'register'
                    ? 'Создаём аккаунт...'
                    : 'Выполняем вход...'
                  : mode === 'register'
                    ? 'Зарегистрироваться'
                    : 'Войти'}
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                color: 'var(--text-subtle)',
                fontSize: 12,
              }}
            >
              <span style={{ flex: 1, height: 1, background: 'var(--border-hairline)' }} />
              <span>или</span>
              <span style={{ flex: 1, height: 1, background: 'var(--border-hairline)' }} />
            </div>

            <div className="stack-sm">
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={handleAppleClick}
                style={{
                  background: '#1A2824',
                  color: '#FFFFFF',
                  borderColor: '#1A2824',
                  justifyContent: 'space-between',
                  paddingInline: 16,
                }}
              >
                <span style={{ width: 42 }} aria-hidden="true" />
                <span className="row" style={{ gap: 8 }}>
                  <AppleLogo />
                  <span>Войти через Apple</span>
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(255, 255, 255, 0.16)',
                    color: 'rgba(255, 255, 255, 0.88)',
                  }}
                >
                  Скоро
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={handleGoogleClick}
              >
                <GoogleLogo />
                <span>Войти через Google</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

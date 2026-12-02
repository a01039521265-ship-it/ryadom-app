import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { KitDetailPage } from '../pages/KitDetailPage';
import { KitsPage } from '../pages/KitsPage';
import { LoginPage } from '../pages/LoginPage';
import { OnboardingPage } from '../pages/OnboardingPage';
import { SearchPage } from '../pages/SearchPage';
import { ShoppingPage } from '../pages/ShoppingPage';
import { lastDayOfMonthIso } from '../utils/format';
import { savePendingInviteCode } from '../utils/invite';

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    api: {
      ...actual.api,
      getAuthProviders: vi.fn(),
      register: vi.fn(),
      login: vi.fn(),
      getMe: vi.fn(),
      searchMedicines: vi.fn(),
      listNotifications: vi.fn(),
      listShoppingItems: vi.fn(),
      listKits: vi.fn(),
      getKit: vi.fn(),
      listKitMedicines: vi.fn(),
      markMedicineOpenedToday: vi.fn(),
      completeShoppingItem: vi.fn(),
    },
  };
});

describe('Frontend key flows and helpers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getAuthProviders).mockResolvedValue({
      googleOAuthEnabled: false,
      appleOAuthEnabled: false,
    });
    vi.mocked(api.getMe).mockRejectedValue(new Error('Unauthorized'));
    vi.mocked(api.listNotifications).mockResolvedValue({ items: [], unreadCount: 0 });
    vi.mocked(api.listShoppingItems).mockResolvedValue({ items: [], pendingCount: 0 });
    vi.mocked(api.listKits).mockResolvedValue({ kits: [] });
  });

  it('lastDayOfMonthIso computes exact end of month including leap February', () => {
    expect(lastDayOfMonthIso(2026, 2)).toBe('2026-02-28');
    expect(lastDayOfMonthIso(2028, 2)).toBe('2028-02-29');
    expect(lastDayOfMonthIso(2027, 10)).toBe('2027-10-31');
  });

  it('LoginPage displays OAuth error and pending invite notice', async () => {
    savePendingInviteCode('RYD-4321');

    render(
      <MemoryRouter initialEntries={['/login?error=oauth_state']}>
        <ToastProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/Сессия входа через Google устарела/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/RYD-4321/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Войти через Apple/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Регистрация' }));
    const loginInput = screen.getByPlaceholderText(/maksim/i);
    fireEvent.change(loginInput, { target: { value: 'ivan@mail.r' } });
    fireEvent.blur(loginInput);

    expect(await screen.findByText(/Укажите корректный email/i)).toBeInTheDocument();
    expect(screen.getByText(/ivan@mail\.ru/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Исправить' }));
    expect(loginInput).toHaveValue('ivan@mail.ru');

    fireEvent.change(loginInput, { target: { value: 'ivan@gmial.com' } });
    expect(await screen.findByText(/ivan@gmail\.com/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Исправить' }));
    expect(loginInput).toHaveValue('ivan@gmail.com');

    fireEvent.change(screen.getByPlaceholderText(/Минимум 6 символов/i), {
      target: { value: 'password123' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Введите пароль ещё раз/i), {
      target: { value: 'password123' },
    });

    vi.mocked(api.register).mockResolvedValue({
      user: {
        id: 'u-reg',
        email: 'ivan@gmail.com',
        authProvider: 'local',
        providerSubject: 'ivan@gmail.com',
        fullName: null,
        birthDate: null,
        onboardingCompleted: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
      family: null,
      role: null,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }));
    await waitFor(() => {
      expect(api.register).toHaveBeenCalledWith({
        login: 'ivan@gmail.com',
        password: 'password123',
      });
    });
  });

  it('OnboardingPage pre-fills invite code saved from /invite/:code link', async () => {
    savePendingInviteCode('RYD-2026');
    vi.mocked(api.getMe).mockResolvedValue({
      user: {
        id: 'u1',
        email: 'anna@example.com',
        authProvider: 'google',
        providerSubject: 'anna@example.com',
        fullName: null,
        birthDate: null,
        onboardingCompleted: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
      family: null,
      role: null,
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <OnboardingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const inviteInput = await screen.findByPlaceholderText(/RYD-2026/i);
    expect(inviteInput).toHaveValue('RYD-2026');
  });

  it('SearchPage triggers status and category filter requests', async () => {
    vi.mocked(api.searchMedicines).mockResolvedValue({
      medicines: [
        {
          id: 'm1',
          kitId: 'k1',
          kitName: 'Домашняя аптечка',
          name: 'Ибупрофен',
          category: 'pain_fever',
          expiresAt: '2027-05-01',
          openedAt: null,
          paoDays: null,
          quantity: '10 таб.',
          note: null,
          createdBy: 'u1',
          addedByName: 'Анна',
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2026-01-01T00:00:00Z',
          status: 'ok',
          daysUntilExpiry: 120,
          effectiveExpiresAt: '2027-05-01',
          expiryReason: 'package',
        },
      ],
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <SearchPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Ибупрофен')).toBeInTheDocument();
    expect(screen.getByText(/Домашняя аптечка/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Просрочены' }));
    fireEvent.click(screen.getByRole('button', { name: 'Аллергия' }));
    await waitFor(() => {
      expect(api.searchMedicines).toHaveBeenLastCalledWith({
        q: '',
        status: 'expired',
        category: 'allergy',
      });
    });
  });

  it('KitDetailPage shows template suggestion and triggers opened-today PAO button', async () => {
    vi.mocked(api.getKit).mockResolvedValue({
      kit: {
        id: 'k1',
        familyId: 'f1',
        name: 'Домашняя аптечка',
        description: null,
        createdBy: 'u1',
        createdAt: '2026-01-01T00:00:00Z',
        totalMedicines: 1,
        expiringSoonCount: 0,
        expiredCount: 0,
      },
    });
    const dropsMed = {
      id: 'm2',
      kitId: 'k1',
      kitName: 'Домашняя аптечка',
      name: 'Ксилометазолин капли',
      category: 'cold' as const,
      expiresAt: '2028-01-01',
      openedAt: null,
      paoDays: 30,
      quantity: '1 флакон',
      note: null,
      createdBy: 'u1',
      addedByName: 'Анна',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      status: 'ok' as const,
      daysUntilExpiry: 400,
      effectiveExpiresAt: '2028-01-01',
      expiryReason: 'package' as const,
    };
    vi.mocked(api.listKitMedicines).mockResolvedValue({ medicines: [dropsMed] });
    vi.mocked(api.markMedicineOpenedToday).mockResolvedValue({
      medicine: { ...dropsMed, openedAt: '2026-12-01' },
    });

    render(
      <MemoryRouter initialEntries={['/kits/k1']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/kits/:kitId" element={<KitDetailPage />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const openedBtn = await screen.findByRole('button', { name: 'Вскрыли сегодня' });
    expect(screen.getByText('Анна')).toBeInTheDocument();
    fireEvent.click(openedBtn);
    await waitFor(() => {
      expect(api.markMedicineOpenedToday).toHaveBeenCalledWith('m2');
    });

    // Открываем модалку нового препарата и проверяем подсказки шаблонов
    fireEvent.click(screen.getByRole('button', { name: /Препарат/i }));
    const nameInput = screen.getByPlaceholderText(/Нурофен/i);
    fireEvent.change(nameInput, { target: { value: 'Ну' } });
    expect(
      await screen.findByRole('button', { name: /Нурофен 200 мг/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Нурофен сироп детский/i })
    ).toBeInTheDocument();

    fireEvent.change(nameInput, { target: { value: 'Ибупр' } });
    expect(
      await screen.findByRole('button', { name: /Ибупрофен 400 мг/i })
    ).toBeInTheDocument();
  });

  it('ShoppingPage renders pending items and completes purchase', async () => {
    vi.mocked(api.listShoppingItems).mockResolvedValue({
      items: [
        {
          id: 's1',
          familyId: 'f1',
          medicineId: 'm3',
          targetKitId: 'k1',
          targetKitName: 'Домашняя аптечка',
          name: 'Пантенол',
          category: 'first_aid',
          quantity: '1 тюбик',
          note: 'Нужно заменить',
          isBought: false,
          createdBy: 'u1',
          addedByName: 'Анна',
          createdAt: '2026-01-01T00:00:00Z',
        },
      ],
      pendingCount: 1,
    });
    vi.mocked(api.completeShoppingItem).mockResolvedValue({
      item: {
        id: 's1',
        familyId: 'f1',
        medicineId: 'm3',
        targetKitId: 'k1',
        targetKitName: 'Домашняя аптечка',
        name: 'Пантенол',
        category: 'first_aid',
        quantity: '1 тюбик',
        note: 'Нужно заменить',
        isBought: true,
        createdBy: 'u1',
        addedByName: 'Анна',
        createdAt: '2026-01-01T00:00:00Z',
      },
      medicineUpdated: true,
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <ShoppingPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Пантенол')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Куплено' }));

    const confirmBtn = await screen.findByRole('button', {
      name: /Отметить купленным и обновить аптечку/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.completeShoppingItem).toHaveBeenCalledWith('s1', {
        isBought: true,
        expiresAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        kitId: 'k1',
      });
    });
  });

  it('KitsPage hides expiry alert banner when all warnings are marked read', async () => {
    vi.mocked(api.listKits).mockResolvedValue({
      kits: [
        {
          id: 'k1',
          familyId: 'f1',
          name: 'Домашняя аптечка',
          description: null,
          createdBy: 'u1',
          createdAt: '2026-01-01T00:00:00Z',
          totalMedicines: 5,
          expiringSoonCount: 1,
          expiredCount: 1,
        },
      ],
    });
    vi.mocked(api.listNotifications).mockResolvedValue({ items: [], unreadCount: 0 });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AuthProvider>
            <KitsPage />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Домашняя аптечка')).toBeInTheDocument();
    expect(screen.queryByText(/Проверьте сроки годности/i)).not.toBeInTheDocument();
  });
});

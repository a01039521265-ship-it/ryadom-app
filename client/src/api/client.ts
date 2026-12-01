import type {
  ExpiryStatus,
  Family,
  FamilyMember,
  FamilyRole,
  KitWithStats,
  MedicineCategory,
  MedicineWithStatus,
  NotificationItem,
  SessionResponse,
  ShoppingItem,
} from '../types/domain';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new ApiError(res.status, body.error || 'Ошибка запроса к серверу');
  }
  return body as T;
}

export const api = {
  getAuthProviders: () =>
    request<{
      googleOAuthEnabled: boolean;
      appleOAuthEnabled: boolean;
    }>('/auth/providers'),

  register: (payload: { login: string; password: string }) =>
    request<SessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { login: string; password: string }) =>
    request<SessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    request<{ ok: boolean }>('/auth/logout', {
      method: 'POST',
    }),

  getMe: () => request<SessionResponse>('/me'),

  updateProfile: (payload: { fullName: string; birthDate: string }) =>
    request<SessionResponse>('/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  completeOnboarding: (payload: {
    fullName: string;
    birthDate: string;
    inviteCode?: string;
    familyName?: string;
  }) =>
    request<SessionResponse>('/onboarding', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFamily: () =>
    request<{ family: Family; role: FamilyRole; members: FamilyMember[] }>('/family'),

  updateFamily: (payload: { name?: string; expiringSoonDays?: number }) =>
    request<{ family: Family }>('/family', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  regenerateInviteCode: () =>
    request<{ family: Family }>('/family/regenerate-code', { method: 'POST' }),

  leaveFamily: () =>
    request<SessionResponse>('/family/leave', { method: 'POST' }),

  removeFamilyMember: (userId: string) =>
    request<{ ok: boolean }>(`/family/members/${userId}`, { method: 'DELETE' }),

  listKits: () => request<{ kits: KitWithStats[] }>('/kits'),

  getKit: (kitId: string) => request<{ kit: KitWithStats }>(`/kits/${kitId}`),

  createKit: (payload: { name: string; description?: string }) =>
    request<{ kit: KitWithStats }>('/kits', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateKit: (kitId: string, payload: { name?: string; description?: string | null }) =>
    request<{ kit: KitWithStats }>(`/kits/${kitId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteKit: (kitId: string) =>
    request<{ ok: boolean }>(`/kits/${kitId}`, { method: 'DELETE' }),

  listKitMedicines: (kitId: string) =>
    request<{ medicines: MedicineWithStatus[] }>(`/kits/${kitId}/medicines`),

  searchMedicines: (params: {
    q?: string;
    status?: ExpiryStatus | '';
    category?: MedicineCategory | '';
  }) => {
    const search = new URLSearchParams();
    if (params.q?.trim()) search.set('q', params.q.trim());
    if (params.status) search.set('status', params.status);
    if (params.category) search.set('category', params.category);
    const qs = search.toString();
    return request<{ medicines: MedicineWithStatus[] }>(`/medicines${qs ? `?${qs}` : ''}`);
  },

  createMedicine: (
    kitId: string,
    payload: {
      name: string;
      category?: MedicineCategory;
      expiresAt: string;
      openedAt?: string | null;
      paoDays?: number | null;
      quantity?: string;
      note?: string;
    }
  ) =>
    request<{ medicine: MedicineWithStatus }>(`/kits/${kitId}/medicines`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMedicine: (
    medicineId: string,
    payload: {
      name?: string;
      category?: MedicineCategory;
      expiresAt?: string;
      openedAt?: string | null;
      paoDays?: number | null;
      quantity?: string | null;
      note?: string | null;
      kitId?: string;
    }
  ) =>
    request<{ medicine: MedicineWithStatus }>(`/medicines/${medicineId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  markMedicineOpenedToday: (medicineId: string, paoDays?: number) =>
    request<{ medicine: MedicineWithStatus }>(`/medicines/${medicineId}/open`, {
      method: 'POST',
      body: JSON.stringify(paoDays ? { paoDays } : {}),
    }),

  deleteMedicine: (medicineId: string) =>
    request<{ ok: boolean }>(`/medicines/${medicineId}`, { method: 'DELETE' }),

  listNotifications: () =>
    request<{ items: NotificationItem[]; unreadCount: number }>('/notifications'),

  markNotificationsRead: (ids?: string[]) =>
    request<{ items: NotificationItem[]; unreadCount: number }>('/notifications/read', {
      method: 'POST',
      body: JSON.stringify(ids ? { ids } : {}),
    }),

  listShoppingItems: () =>
    request<{ items: ShoppingItem[]; pendingCount: number }>('/shopping'),

  createShoppingItem: (payload: {
    name?: string;
    category?: MedicineCategory;
    quantity?: string;
    note?: string;
    medicineId?: string;
    targetKitId?: string;
  }) =>
    request<{ item: ShoppingItem }>('/shopping', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeShoppingItem: (
    itemId: string,
    payload: { isBought?: boolean; expiresAt?: string; kitId?: string }
  ) =>
    request<{ item: ShoppingItem; medicineUpdated: boolean }>(
      `/shopping/${itemId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  clearBoughtShoppingItems: () =>
    request<{ ok: boolean }>('/shopping/bought', { method: 'DELETE' }),

  deleteShoppingItem: (itemId: string) =>
    request<{ ok: boolean }>(`/shopping/${itemId}`, { method: 'DELETE' }),
};

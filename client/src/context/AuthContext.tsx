import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from '../api/client';
import type { Family, FamilyRole, SessionResponse, User } from '../types/domain';

interface AuthContextValue {
  loading: boolean;
  user: User | null;
  family: Family | null;
  role: FamilyRole | null;
  unreadNotifications: number;
  pendingShoppingCount: number;
  syncVersion: number;
  setSession: (session: SessionResponse | null) => void;
  refreshSession: () => Promise<void>;
  refreshCounts: () => Promise<void>;
  refreshNotificationCount: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [role, setRole] = useState<FamilyRole | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [pendingShoppingCount, setPendingShoppingCount] = useState(0);
  const [syncVersion, setSyncVersion] = useState(0);

  const setSession = useCallback((session: SessionResponse | null) => {
    setUser(session?.user ?? null);
    setFamily(session?.family ?? null);
    setRole(session?.role ?? null);
    if (!session) {
      setUnreadNotifications(0);
      setPendingShoppingCount(0);
    }
  }, []);

  const refreshCounts = useCallback(async () => {
    try {
      const [notifRes, shopRes] = await Promise.all([
        api.listNotifications(),
        api.listShoppingItems(),
      ]);
      setUnreadNotifications(notifRes.unreadCount);
      setPendingShoppingCount(shopRes.pendingCount);
    } catch {
      // Игнорируем фоновые ошибки сети, чтобы не мешать пользователю
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const session = await api.getMe();
      setSession(session);
      if (session.user.onboardingCompleted && session.family) {
        await refreshCounts();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSession(null);
      }
    } finally {
      setLoading(false);
    }
  }, [setSession, refreshCounts]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Мгновенная синхронизация между членами семьи через Server-Sent Events (SSE)
  useEffect(() => {
    if (!user?.onboardingCompleted || !family) {
      return;
    }

    let eventSource: EventSource | null = null;
    if (typeof window !== 'undefined' && 'EventSource' in window) {
      eventSource = new EventSource('/api/events', { withCredentials: true });
      eventSource.addEventListener('family_update', (evt) => {
        setSyncVersion((v) => v + 1);
        void refreshCounts();
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as { type?: string };
          if (parsed.type === 'family_changed') {
            void refreshSession();
          }
        } catch {
          // Игнорируем некорректный payload
        }
      });
    }

    const onFocus = () => {
      setSyncVersion((v) => v + 1);
      void refreshCounts();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      eventSource?.close();
      window.removeEventListener('focus', onFocus);
    };
  }, [user?.onboardingCompleted, family, refreshCounts, refreshSession]);

  const logout = useCallback(async () => {
    await api.logout();
    setSession(null);
  }, [setSession]);

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        family,
        role,
        unreadNotifications,
        pendingShoppingCount,
        syncVersion,
        setSession,
        refreshSession,
        refreshCounts,
        refreshNotificationCount: refreshCounts,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

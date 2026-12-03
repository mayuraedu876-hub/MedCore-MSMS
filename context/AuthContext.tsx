import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setApiAuth, setOnUnauthorized } from '../lib/api';
import { Permission, SessionPayload, StaffRole, StoreBranch } from '../shared/types';

interface AuthContextValue {
  session: SessionPayload | null;
  pendingRxCount: number;
  darkMode: boolean;
  toggleDarkMode: () => void;
  setPendingRxCount: (count: number) => void;
  refreshPendingRxCount: () => Promise<void>;
  loginWithPassword: (email: string, password: string) => Promise<SessionPayload>;
  loginWithRole: (role: StaffRole) => Promise<SessionPayload>;
  switchStore: (storeId: string) => void;
  updateActiveStore: (store: StoreBranch) => void;
  logout: () => Promise<void>;
  hasPermission: (perm: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [pendingRxCount, setPendingRxCount] = useState<number>(2);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const logout = useCallback(async () => {
    try {
      if (session?.token) {
        await apiRequest('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // Ignore network errors on sign out
    } finally {
      setApiAuth(null, null);
      setSession(null);
    }
  }, [session?.token]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setSession(null);
    });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const refreshPendingRxCount = useCallback(async () => {
    if (!session) return;
    try {
      const data = await apiRequest<{ prescriptions: Array<{ status: string }> }>('/api/prescriptions');
      setPendingRxCount(data.prescriptions.filter((p) => p.status === 'Pending').length);
    } catch {
      // Keep previous count if role lacks access or transient error
    }
  }, [session]);

  useEffect(() => {
    if (session) {
      refreshPendingRxCount();
    }
  }, [session, refreshPendingRxCount]);

  // Session inactivity timeout enforcement (FR-AUTH-04)
  useEffect(() => {
    if (!session) return;
    const timeoutMs = (session.store.sessionTimeoutMinutes || 15) * 60_000;
    let timer = window.setTimeout(() => {
      setApiAuth(null, null);
      setSession(null);
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setApiAuth(null, null);
        setSession(null);
      }, timeoutMs);
    };

    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [session]);

  const loginWithPassword = useCallback(async (email: string, password: string) => {
    const payload = await apiRequest<SessionPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setApiAuth(payload.token, payload.store.id);
    setSession(payload);
    return payload;
  }, []);

  const loginWithRole = useCallback(async (role: StaffRole) => {
    const payload = await apiRequest<SessionPayload>('/api/auth/role-session', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setApiAuth(payload.token, payload.store.id);
    setSession(payload);
    return payload;
  }, []);

  const switchStore = useCallback(
    (storeId: string) => {
      if (!session) return;
      const nextStore = session.availableStores.find((s) => s.id === storeId);
      if (!nextStore) return;
      setApiAuth(session.token, nextStore.id);
      setSession({ ...session, store: nextStore });
    },
    [session]
  );

  const updateActiveStore = useCallback((store: StoreBranch) => {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        store,
        availableStores: prev.availableStores.map((s) => (s.id === store.id ? store : s)),
      };
    });
  }, []);

  const hasPermission = useCallback(
    (perm: Permission) => {
      return session?.permissions.includes(perm) ?? false;
    },
    [session]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        pendingRxCount,
        darkMode,
        toggleDarkMode,
        setPendingRxCount,
        refreshPendingRxCount,
        loginWithPassword,
        loginWithRole,
        switchStore,
        updateActiveStore,
        logout,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

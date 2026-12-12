'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import type { Me } from './types';

interface AuthState {
  user: Me | null;
  loading: boolean;
  refresh: () => Promise<Me | null>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
}

const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  refresh: async () => null,
  logout: async () => {},
  can: () => false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    try {
      const me = await api<Me>('/api/v1/auth/me');
      // Guard against HTML/empty proxies that used to yield a truthy `{}` and
      // crash the shell on `user.permissions.includes(...)`.
      if (!me?.id || !Array.isArray(me.permissions)) {
        setUser(null);
        return null;
      }
      setUser(me);
      return me;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  };

  useEffect(() => {
    void refresh();
    // Simplify: no interval here; the notification bell refreshes separately.
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      refresh,
      logout,
      can: (permission: string) => {
        if (!user) return false;
        if (user.isSuperAdmin) return true;
        return user.permissions?.includes(permission) ?? false;
      },
    }),
    [user, loading],
  );

  // Reflect large-text + language preferences on the <html> element.
  useEffect(() => {
    if (user?.uiLargeText) document.documentElement.classList.add('large-text');
    else document.documentElement.classList.remove('large-text');
  }, [user?.uiLargeText]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Returns true when the user holds any of the given permissions. */
export function useCan(permissions: string | string[]): boolean {
  const { can } = useAuth();
  return useMemo(() => {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    return list.some((p) => can(p));
  }, [can, permissions]);
}
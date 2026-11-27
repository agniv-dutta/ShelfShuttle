import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiRequest, clearAuth, loginRequest, saveAuth } from '../api/client';
import type { User } from '../api/types';
import { AuthContext, type AuthContextValue } from './AuthContextStore';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const stored = sessionStorage.getItem('shelfshuttle.user');
      return stored ? (JSON.parse(stored) as User) : null;
    } catch {
      return null;
    }
  });

  const logout = useCallback(() => {
    clearAuth();
    setUser(null);
  }, []);

  useEffect(() => {
    if (!sessionStorage.getItem('shelfshuttle.access')) return;
    void apiRequest<User>('/api/auth/me/').then((current) => {
      setUser(current);
      sessionStorage.setItem('shelfshuttle.user', JSON.stringify(current));
    }).catch(logout);
  }, [logout]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await loginRequest(username, password);
    saveAuth(result);
    setUser(result.user);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    login,
    logout,
    hasRole: (...roles) => Boolean(user && roles.includes(user.role)),
  }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

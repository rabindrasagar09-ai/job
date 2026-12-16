'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { AuthContextDto } from '@job-portal/shared';
import { apiRequest } from '@/lib/api-client';

interface AuthProviderState {
  auth: AuthContextDto | null;
  loading: boolean;
  refreshAuth: () => Promise<AuthContextDto | null>;
  setAuth: (ctx: AuthContextDto | null) => void;
  switchCompany: (companyId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthProviderState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuth] = useState<AuthContextDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshAuth = useCallback(async (): Promise<AuthContextDto | null> => {
    try {
      const res = await apiRequest<AuthContextDto>('/auth/me', {
        method: 'GET',
      });
      setAuth(res.data);
      if (res.data.activeCompanyId) {
        window.localStorage.setItem(
          'jp_active_company_id',
          res.data.activeCompanyId,
        );
      }
      return res.data;
    } catch {
      setAuth(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const switchCompany = useCallback(
    async (companyId: string) => {
      await apiRequest('/auth/switch-company', {
        method: 'POST',
        body: { companyId },
      });
      window.localStorage.setItem('jp_active_company_id', companyId);
      await refreshAuth();
    },
    [refreshAuth],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      window.localStorage.removeItem('jp_active_company_id');
      setAuth(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ auth, loading, refreshAuth, setAuth, switchCompany, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthProviderState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

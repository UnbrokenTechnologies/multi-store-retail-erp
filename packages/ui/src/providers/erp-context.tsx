'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppCode, AuthenticatedContext } from '@retail-erp/types';
import { apiFetch } from '../lib/api-client';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning' | 'error';
}

export interface WorkspaceSelection {
  tenantId: string | null;
  companyId: string | null;
  locationId: string | null;
}

interface ErpContextValue {
  user: AuthenticatedContext | null;
  loading: boolean;
  error: string | null;
  darkMode: boolean;
  toggleDarkMode: () => void;
  selection: WorkspaceSelection;
  setSelection: (next: Partial<WorkspaceSelection>) => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  currentApp: AppCode;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export function ErpProvider({
  children,
  currentApp,
}: {
  children: React.ReactNode;
  currentApp: AppCode;
}) {
  const [user, setUser] = useState<AuthenticatedContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [selection, setSelectionState] = useState<WorkspaceSelection>({
    tenantId: null,
    companyId: null,
    locationId: null,
  });

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setSelection = useCallback((next: Partial<WorkspaceSelection>) => {
    if (typeof window !== 'undefined' && next.tenantId !== undefined) {
      if (next.tenantId) {
        window.sessionStorage.setItem('erp_selected_tenant_id', next.tenantId);
      } else {
        window.sessionStorage.removeItem('erp_selected_tenant_id');
      }
    }
    setSelectionState((prev) => ({ ...prev, ...next }));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
      }
      return next;
    });
  }, []);

  const refreshProfile = useCallback(async () => {
    const token =
      typeof window !== 'undefined' ? window.sessionStorage.getItem('erp_access_token') : null;
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const profile = await apiFetch<AuthenticatedContext>('/auth/me');
      setUser(profile);
      setError(null);
      setSelectionState((prev) => ({
        tenantId: prev.tenantId ?? profile.tenantId,
        companyId: prev.companyId ?? profile.companyIds[0] ?? null,
        locationId: prev.locationId ?? profile.locationIds[0] ?? null,
      }));
    } catch (err) {
      setUser(null);
      setError(err instanceof Error ? err.message : 'Authentication failed');
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('erp_access_token');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetch<{ accessToken: string; refreshToken?: string }>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('erp_access_token', res.accessToken);
        if (res.refreshToken) {
          window.sessionStorage.setItem('erp_refresh_token', res.refreshToken);
        }
      }
      await refreshProfile();
      pushToast({ title: 'Signed in', description: `Welcome back (${email})`, variant: 'success' });
    },
    [pushToast, refreshProfile],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless of network state
    } finally {
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('erp_access_token');
        window.sessionStorage.removeItem('erp_refresh_token');
      }
      setUser(null);
      setSelectionState({ tenantId: null, companyId: null, locationId: null });
    }
  }, []);

  return (
    <ErpContext.Provider
      value={{
        user,
        loading,
        error,
        darkMode,
        toggleDarkMode,
        selection,
        setSelection,
        login,
        logout,
        refreshProfile,
        toasts,
        pushToast,
        dismissToast,
        currentApp,
      }}
    >
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-lg text-sm flex items-start justify-between gap-3"
          >
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">{t.title}</div>
              {t.description && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ErpContext.Provider>
  );
}

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used inside ErpProvider');
  return ctx;
}

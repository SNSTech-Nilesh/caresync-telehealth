'use client';

import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';

export interface AuthUser {
  id: string;
  phoneNumber: string;
  name: string;
  role: 'DOCTOR' | 'PATIENT' | 'RECEPTIONIST' | 'CHEMIST' | 'LAB';
  username?: string;
  doctorId?: string;
}

const AUTH_STORAGE_KEY = 'caresync_user';

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function setStoredUser(user: AuthUser | null) {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    // Dispatch custom event to notify all listeners across tabs/components
    window.dispatchEvent(new Event('caresync_auth_changed'));
  } catch (_) {}
}

/** Opens the patient sign-in dialog on the public site. */
export function openAuthDialog(detail: { mode?: 'LOGIN' | 'SIGNUP'; notice?: string } = {}) {
  window.dispatchEvent(new CustomEvent('caresync_open_auth', { detail }));
}

let signOuts = 0;
const onSignOut = (changed: () => void) => {
  window.addEventListener('caresync_signed_out', changed);
  return () => window.removeEventListener('caresync_signed_out', changed);
};
/** How often someone has signed out in this tab. Use it as a key to start a form afresh for the next person. */
export const useSignOuts = () => useSyncExternalStore(onSignOut, () => signOuts, () => 0);

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(() => {
    const current = getStoredUser();
    setUser(current);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs state with an external source (browser storage, fetch, or media/DOM API); setState here is intentional
    refreshUser();

    const handleAuthChange = () => {
      refreshUser();
    };

    window.addEventListener('caresync_auth_changed', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);

    return () => {
      window.removeEventListener('caresync_auth_changed', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, [refreshUser]);

  const login = (newUser: AuthUser) => {
    setStoredUser(newUser);
    setUser(newUser);
  };

  const logout = () => {
    signOuts += 1;
    window.dispatchEvent(new Event('caresync_signed_out'));
    setStoredUser(null);
    setUser(null);
    void fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    // Firebase is large, so it loads only when it is needed.
    void import('@/lib/auth/phone-code').then((m) => m.signOutFirebase()).catch(() => {});
  };

  return {
    user,
    loading,
    login,
    logout,
    refreshUser,
    isDoctor: user?.role === 'DOCTOR',
    isPatient: user?.role === 'PATIENT',
  };
}

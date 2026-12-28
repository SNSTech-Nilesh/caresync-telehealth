'use client';

import { useState, useEffect, useCallback } from 'react';
import { signOutFirebase } from '@/lib/auth/phone-code';

export interface AuthUser {
  id: string;
  phoneNumber: string;
  name: string;
  role: 'DOCTOR' | 'PATIENT';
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

export function openAuthModal(
  mode: 'LOGIN' | 'SIGNUP' = 'LOGIN',
  role: 'PATIENT' | 'DOCTOR' = 'PATIENT',
  extra?: { reason?: string; prefillName?: string; prefillPhone?: string }
) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('caresync_open_auth', {
      detail: { mode, role, ...extra },
    })
  );
}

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
    setStoredUser(null);
    setUser(null);
    void signOutFirebase();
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

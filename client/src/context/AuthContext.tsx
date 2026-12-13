import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';

export type UserRole = 'SUPER_ADMIN' | 'PROCUREMENT_OFFICER' | 'EVALUATION_OFFICER' | 'VENDOR';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  department?: string;
  designation?: string;
  role: UserRole;
  roleDisplayName: string;
  permissions: string[];
  vendor?: {
    id: string;
    companyName: string;
    gstNumber: string;
    panNumber: string;
    state: string;
    verificationStatus: string;
    annualTurnoverCr: number;
    yearsOfExperience: number;
  } | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerVendor: (payload: Record<string, unknown>) => Promise<AuthUser>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch<AuthUser>('/api/auth/me');
      setUser(me);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    const resp = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(resp.token);
    setUser(resp.user);
    return resp.user;
  };

  const registerVendor = async (payload: Record<string, unknown>) => {
    const resp = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(resp.token);
    setUser(resp.user);
    return resp.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
  };

  const hasRole = (...roles: UserRole[]) => Boolean(user && roles.includes(user.role));

  return (
    <AuthContext.Provider value={{ user, loading, login, registerVendor, logout, refreshUser, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

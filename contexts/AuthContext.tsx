import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export interface AuthUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/** 服务端错误码 → 给用户看的话。优先用服务端自带的 message（是我们自己的接口），最后才用兜底文案 */
function authErrorMessage(e: { error?: string; message?: string }, fallback: string): string {
  switch (e.error) {
    case 'INVALID_CREDENTIALS':
      return '邮箱或密码错误';
    case 'EMAIL_TAKEN':
      return '该邮箱已被注册';
    case 'WEAK_PASSWORD':
      return e.message || '密码至少 10 位';
    case 'INVALID_EMAIL':
      return '请输入有效的邮箱地址';
    case 'MISSING_FIELDS':
      return '请填写邮箱和密码';
    case 'RATE_LIMITED':
      return '操作过于频繁，请稍后再试';
    default:
      return e.message || fallback;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  // 挂载时恢复登录态（依赖 HttpOnly Cookie，由 /me 读取）
  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.id) setUser({ id: d.id, email: d.email, role: d.role });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(authErrorMessage(e, '登录失败，请重试'));
    }
    const d = await res.json();
    setUser({ id: d.id, email: d.email, role: d.role });
  }, []);

  const register = useCallback(async (email: string, password: string) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const e = await res.json().catch(() => ({}));
      throw new Error(authErrorMessage(e, '注册失败，请重试'));
    }
    const d = await res.json();
    setUser({ id: d.id, email: d.email, role: d.role });
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return ctx;
}

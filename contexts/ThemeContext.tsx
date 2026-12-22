import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
type ResolvedTheme = 'light' | 'dark';

interface ThemeContextType {
  /** 用户的选择：跟随系统 / 浅色 / 深色 */
  mode: ThemeMode;
  /** 实际生效的主题（system 已解析成 light 或 dark） */
  theme: ResolvedTheme;
  setMode: (mode: ThemeMode) => void;
  /** 单击循环 跟随系统 → 浅色 → 深色（与落地页 .theme-btn 同一顺序） */
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** 全站统一存储键（落地页 public/landing.html、index.html 防闪脚本读的是同一个） */
export const THEME_KEY = 'yushu-theme';
const LEGACY_KEYS = ['theme', 'yushu-landing-theme'];
export const THEME_ORDER: ThemeMode[] = ['system', 'light', 'dark'];

function readStoredMode(): ThemeMode {
  try {
    for (const key of [THEME_KEY, ...LEGACY_KEYS]) {
      const v = localStorage.getItem(key);
      if (v === 'system' || v === 'light' || v === 'dark') return v;
    }
  } catch {
    /* 隐私模式读不到 localStorage 就按跟随系统 */
  }
  return 'system';
}

function systemPrefersDark(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** 把解析后的主题写到 <html>：data-theme 给 tokens.css / 落地页用，.dark 给 Tailwind dark: 变体用 */
export function applyResolvedTheme(theme: ResolvedTheme): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0c1118' : '#faf6ee');
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(readStoredMode);
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark);

  const theme: ResolvedTheme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;

  // 跟随系统时，系统切换深浅色要实时跟
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemDark(!!mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    const legacy = mq as unknown as { addListener: (fn: () => void) => void; removeListener: (fn: () => void) => void };
    legacy.addListener(sync);
    return () => legacy.removeListener(sync);
  }, []);

  useEffect(() => {
    applyResolvedTheme(theme);
  }, [theme]);

  // 其他标签页改了主题时同步
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_KEY) setModeState(readStoredMode());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persist = (next: ThemeMode) => {
    try {
      localStorage.setItem(THEME_KEY, next);
      // 清掉旧键，避免下次又被旧值覆盖
      LEGACY_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
      /* 存不下也不影响本次 */
    }
  };

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    persist(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next = THEME_ORDER[(THEME_ORDER.indexOf(prev) + 1) % THEME_ORDER.length];
      persist(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mode, theme, setMode, toggleTheme }), [mode, theme, setMode, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

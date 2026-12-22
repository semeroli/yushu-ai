import React, { useState, useEffect, useRef } from 'react';
import { Menu, X, Sun, Moon, Monitor, User as UserIcon, LogOut, ShieldCheck } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { cn } from '../lib/utils';
import { useTheme, type ThemeMode } from '../contexts/ThemeContext';
import { MotionDiv } from '../lib/motion';
import { useAuth } from '../contexts/AuthContext';

interface NavbarProps {
  onAuthClick: () => void;
  onHome: () => void;
}

const MODE_LABEL: Record<ThemeMode, string> = { system: '跟随系统', light: '浅色', dark: '深色' };
const MODE_NEXT: Record<ThemeMode, ThemeMode> = { system: 'light', light: 'dark', dark: 'system' };

export const Navbar: React.FC<NavbarProps> = ({ onAuthClick, onHome }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { mode, theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // 2026-12-15：原「方案定价 → #pricing」全站没有对应区块（也没有在线购买/定价页），
  // 点了不动；先去掉，等真有定价页再加回来。
  const navItems = [
    { label: '功能特性', href: '#features' },
    { label: '助手体验', href: '#experience' },
    { label: '博客', href: '/blog' },
  ];

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
  };

  // 主题按钮：单击循环 跟随系统 → 浅色 → 深色（与落地页 .theme-btn 一致）
  const themeTip = `主题：${MODE_LABEL[mode]} · 点击切换为${MODE_LABEL[MODE_NEXT[mode]]}`;
  const themeIcon =
    mode === 'system' ? <Monitor className="w-5 h-5" /> : theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />;

  return (
    <nav className={cn(
      "fixed top-0 left-0 right-0 z-[100] transition-all duration-300 px-4 sm:px-6",
      isScrolled
        ? "bg-paper/85 backdrop-blur-md border-b border-line py-2.5"
        : "bg-transparent py-3.5"
    )}>
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        {/* 品牌：朱砂印「语」+ 宋体字标（与落地页 .brand / .seal 同一套） */}
        <button
          type="button"
          onClick={onHome}
          aria-label="语枢 AI 首页"
          className="flex items-center gap-2.5 group shrink-0 rounded-lg min-h-[44px]"
        >
          <span className="seal-mark group-hover:-rotate-6 transition-transform">语</span>
          <span className="text-xl font-bold tracking-tight text-ink serif-zh leading-none">
            语枢 <span className="text-emerald-600">AI</span>
          </span>
        </button>

        <div className="hidden md:flex items-center gap-7">
          {navItems.map((item) => (
            <a key={item.label} href={item.href} className="inline-flex items-center min-h-[44px] px-1 text-sm font-medium text-ink-2 hover:text-ink transition-colors">
              {item.label}
            </a>
          ))}

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full border border-line bg-surface text-ink-2 hover:text-ink hover:border-emerald-600 transition-colors"
            title={themeTip}
            aria-label={themeTip}
          >
            {themeIcon}
          </button>

          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                className="flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-full bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 text-sm font-medium hover:bg-emerald-600/15 transition-colors max-w-[200px]"
              >
                <UserIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">{user.email}</span>
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <MotionDiv
                    role="menu"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="absolute right-0 top-full mt-2 w-48 bg-surface border border-line rounded-xl shadow-lg overflow-hidden z-50"
                  >
                    {user.role === 'admin' && (
                      <a
                        role="menuitem"
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-3 text-sm text-ink hover:bg-emerald-600/10"
                      >
                        <ShieldCheck className="w-4 h-4 text-emerald-600" /> 管理后台
                      </a>
                    )}
                    <button
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                      <LogOut className="w-4 h-4" /> 退出登录
                    </button>
                  </MotionDiv>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              onClick={onAuthClick}
              className="inline-flex items-center min-h-[44px] px-5 bg-emerald-600 text-white text-sm font-semibold rounded-full hover:bg-emerald-700 transition-all active:scale-95"
            >
              立即登录
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center justify-center w-11 h-11 rounded-full text-ink-2 hover:bg-ink/5 transition-colors"
            title={themeTip}
            aria-label={themeTip}
          >
            {themeIcon}
          </button>
          <button
            type="button"
            aria-label={isMobileMenuOpen ? '关闭导航菜单' : '打开导航菜单'}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-nav"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full text-ink-2 hover:bg-ink/5 transition-colors"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          >
            {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isMobileMenuOpen && (
          <MotionDiv
            id="mobile-nav"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="absolute top-full left-0 right-0 bg-surface/95 backdrop-blur-xl border-b border-line flex flex-col p-6 gap-2 md:hidden overflow-hidden"
          >
            {navItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="py-3 text-base font-medium text-ink-2 hover:text-ink border-b border-line"
                onClick={() => setIsMobileMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
            {user ? (
              <>
                {user.role === 'admin' && (
                  <a href="/admin" className="py-3 text-base font-medium text-emerald-700 dark:text-emerald-300" onClick={() => setIsMobileMenuOpen(false)}>
                    管理后台
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }}
                  className="w-full mt-2 py-3 bg-red-500/10 text-red-600 dark:text-red-400 font-semibold rounded-lg"
                >
                  退出登录（{user.email}）
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => { setIsMobileMenuOpen(false); onAuthClick(); }}
                className="w-full mt-2 py-3 bg-emerald-600 text-white font-semibold rounded-lg hover:bg-emerald-700 transition-colors"
              >
                立即登录
              </button>
            )}
          </MotionDiv>
        )}
      </AnimatePresence>
    </nav>
  );
};

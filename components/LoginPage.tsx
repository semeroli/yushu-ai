import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Lock, Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { navigate } from '../lib/router';

/**
 * 独立全屏登录页（/login）——「济南城市元素 · 真实景观缩影」版。
 *
 * 视觉：左侧济南微缩景观底图（大明湖 / 超然楼 / 千佛山 / 绿地中心），右侧奶油色磨砂卡片。
 * 布局尺寸全部按卡片宽度 --lg-w 的比例换算（设计稿 2048×1152，卡片宽 694），
 * 这样从 1280 到 4K 行高比例都不跑版；窄屏切为居中单列。
 *
 * 功能：邮箱登录 / 注册两态（沿用 AuthContext 与 /api/auth/*），
 * 注册密码 10 位门槛与密码错误提示口径与服务端一致（WEAK_PASSWORD 等）。
 */

type Mode = 'login' | 'register';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function param(name: string): string {
  try {
    return new URLSearchParams(window.location.search).get(name) || '';
  } catch {
    return '';
  }
}

/** 登录成功后回哪里：只认站内相对路径，挡掉 ?next=//evil.com 这类开放重定向 */
function safeNext(): string {
  const raw = param('next');
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/login')) return '/app';
  return raw;
}

export const LoginPage: React.FC = () => {
  const { user, loading, login, register } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (param('tab') === 'register' ? 'register' : 'login'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = useMemo(safeNext, []);

  // 已登录（或刚登录成功）就不再停在登录页
  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [loading, user, next]);

  // 这一页是独立的浅色场景、不跟随站内深色主题：进页把页面底色压成暖白，避免过渡闪黑
  useEffect(() => {
    const prev = document.body.style.background;
    document.body.style.background = '#e9f1ea';
    return () => {
      document.body.style.background = prev;
    };
  }, []);

  // 浏览器前进/后退改了 ?tab= 时同步模式
  useEffect(() => {
    const sync = () => setMode(param('tab') === 'register' ? 'register' : 'login');
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError('');
    try {
      const u = new URL(window.location.href);
      if (m === 'register') u.searchParams.set('tab', 'register');
      else u.searchParams.delete('tab');
      window.history.replaceState(null, '', u.pathname + u.search);
    } catch {
      /* 地址栏同步失败不影响切换 */
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!EMAIL_RE.test(email)) {
      setError('请输入有效的邮箱地址');
      return;
    }
    if (mode === 'register') {
      // 与服务端 functions/api/auth/register.ts 保持一致：密码至少 10 位
      if (password.length < 10) {
        setError('密码至少 10 位');
        return;
      }
    } else if (!password) {
      setError('请输入密码');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lg-scene">
      <img
        className="lg-bg"
        src="/login/jinan-bg.jpg"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
      />

      <main className="lg-card">
        <div className="lg-seal" aria-hidden="true">语</div>
        <h1 className="lg-title">{mode === 'login' ? '欢迎登录' : '欢迎注册'}</h1>
        <p className="lg-sub">语枢 AI · 让每一堂语文课充满智慧</p>

        <div className="lg-rule" aria-hidden="true">
          <i />
          <b />
          <i />
        </div>

        <form className="lg-form" onSubmit={submit} noValidate>
          <label className="lg-field">
            <Mail className="lg-ico" strokeWidth={1.6} aria-hidden="true" />
            <input
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="请输入邮箱"
              aria-label="邮箱"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
            />
          </label>

          <label className="lg-field">
            <Lock className="lg-ico" strokeWidth={1.6} aria-hidden="true" />
            <input
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'login' ? '请输入密码' : '密码（至少 10 位）'}
              aria-label="密码"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          {error && (
            <p className="lg-err" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="lg-btn" disabled={busy}>
            {busy ? (
              <Loader2 className="lg-spin" aria-hidden="true" />
            ) : mode === 'login' ? (
              '登 录'
            ) : (
              '注册并登录'
            )}
          </button>
        </form>

        <p className="lg-foot">
          {mode === 'login' ? (
            <>
              还没有账号？
              <button type="button" className="lg-link" onClick={() => switchMode('register')}>
                立即注册
              </button>
            </>
          ) : (
            <>
              已有账号？
              <button type="button" className="lg-link" onClick={() => switchMode('login')}>
                返回登录
              </button>
            </>
          )}
        </p>
      </main>

      <footer className="lg-legal">
        <span>© 2026 语枢智能教育科技有限公司</span>
        <a href="/privacy" data-native>
          隐私政策
        </a>
        <a href="/terms" data-native>
          服务条款
        </a>
        <a href="/app">返回首页</a>
      </footer>
    </div>
  );
};

export default LoginPage;

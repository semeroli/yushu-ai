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

/**
 * 背景氛围元件（纯装饰，不影响布局与可读性）：
 *   · 光尘：从湖面/玉盘向上浮起的暖金光点，集中在左半幅，不压到右侧卡片上
 *   · 花瓣：几片荷花花瓣自左上缓缓飘落（呼应底图里的荷花）
 * 坐标用百分比随视口自适应，视觉上始终落在左侧景观区。
 */
const MOTES = [
  { x: '6%', y: '72%', s: 7, dur: '12s', d: '-2s', rise: '86px', dx: '12px' },
  { x: '12%', y: '58%', s: 5, dur: '9.5s', d: '-6s', rise: '64px', dx: '-8px' },
  { x: '18%', y: '80%', s: 8.5, dur: '14s', d: '-9s', rise: '96px', dx: '16px' },
  { x: '24%', y: '64%', s: 5, dur: '10.5s', d: '-1s', rise: '70px', dx: '-10px' },
  { x: '30%', y: '78%', s: 6.5, dur: '13s', d: '-7s', rise: '84px', dx: '9px' },
  { x: '36%', y: '60%', s: 4.5, dur: '9s', d: '-4s', rise: '58px', dx: '-6px' },
  { x: '42%', y: '74%', s: 7, dur: '12.5s', d: '-11s', rise: '80px', dx: '11px' },
  { x: '48%', y: '56%', s: 5, dur: '10s', d: '-3s', rise: '66px', dx: '-9px' },
  { x: '9%', y: '44%', s: 4.5, dur: '11.5s', d: '-8s', rise: '52px', dx: '7px' },
  { x: '22%', y: '48%', s: 5.5, dur: '13.5s', d: '-5s', rise: '60px', dx: '-12px' },
  { x: '33%', y: '40%', s: 4.5, dur: '12s', d: '-10s', rise: '50px', dx: '8px' },
  { x: '45%', y: '34%', s: 4, dur: '14s', d: '-12s', rise: '44px', dx: '-7px' },
];

/** 大颗柔光斑：比光尘慢一倍，像水汽里的散景光点 */
const ORBS = [
  { x: '14%', y: '76%', s: 18, dur: '19s', d: '-5s', rise: '120px', dx: '18px' },
  { x: '28%', y: '68%', s: 22, dur: '23s', d: '-13s', rise: '150px', dx: '-14px' },
  { x: '8%', y: '54%', s: 15, dur: '17s', d: '-9s', rise: '100px', dx: '12px' },
  { x: '40%', y: '62%', s: 20, dur: '21s', d: '-2s', rise: '130px', dx: '-16px' },
];

const PETALS = [
  { x: '5%', s: 19, dur: '23s', d: '-6s', px: '64px', pr: '320deg' },
  { x: '17%', s: 14, dur: '29s', d: '-17s', px: '-38px', pr: '-260deg' },
  { x: '29%', s: 21, dur: '26s', d: '-11s', px: '48px', pr: '280deg' },
  { x: '41%', s: 12, dur: '33s', d: '-22s', px: '-30px', pr: '-320deg' },
  { x: '11%', s: 16, dur: '28s', d: '-24s', px: '-46px', pr: '240deg' },
];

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

      {/* 动画层：柔光 / 薄雾 / 光尘 / 花瓣（纯装饰，aria-hidden；prefers-reduced-motion 下整层隐藏） */}
      <div className="lg-fx" aria-hidden="true">
        <span className="lg-aura lg-aura-a" />
        <span className="lg-aura lg-aura-b" />
        <span className="lg-mist" />
        <span className="lg-ripple" />
        <span className="lg-ripple lg-ripple-b" />
        {ORBS.map((o, i) => (
          <span
            key={`orb-${i}`}
            className="lg-orb"
            style={{ '--x': o.x, '--y': o.y, '--s': o.s, '--dur': o.dur, '--d': o.d, '--rise': o.rise, '--dx': o.dx } as React.CSSProperties}
          />
        ))}
        {MOTES.map((m, i) => (
          <span
            key={`mote-${i}`}
            className="lg-mote"
            style={{ '--x': m.x, '--y': m.y, '--s': m.s, '--dur': m.dur, '--d': m.d, '--rise': m.rise, '--dx': m.dx } as React.CSSProperties}
          />
        ))}
        {PETALS.map((p, i) => (
          <span
            key={`petal-${i}`}
            className="lg-petal"
            style={{ '--x': p.x, '--s': p.s, '--dur': p.dur, '--d': p.d, '--px': p.px, '--pr': p.pr } as React.CSSProperties}
          />
        ))}
      </div>

      <main className="lg-card" data-mode={mode}>
        <div className="lg-seal" aria-hidden="true">语</div>
        {/* key={mode}：切换登录/注册时重放一遍入场编排（输入值在 state 里，不会丢） */}
        <div className="lg-swap" key={mode}>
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
              <p className="lg-err" role="alert" key={error}>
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
        </div>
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

import React, { useEffect, useMemo, useRef, useState } from 'react';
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

/** 读地址栏查询参数（读不到返回空串） */
function param(name: string): string {
  try {
    return new URLSearchParams(window.location.search).get(name) || '';
  } catch {
    return '';
  }
}

/** 登录成功后的去向：只接受站内路径，挡掉 //evil.com 这类开放重定向，也避免回跳 /login 死循环 */
function safeNext(): string {
  try {
    const raw = new URLSearchParams(window.location.search).get('next') || '';
    if (raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login')) return raw;
  } catch {
    /* 取不到就回工作台 */
  }
  return '/app';
}

/**
 * 背景氛围元件（纯装饰，不影响布局与可读性）：
 *   · 光尘：从湖面/玉盘向上浮起的暖金光点，集中在左半幅，不压到右侧卡片上
 *   · 花瓣：几片荷花花瓣自左上缓缓飘落（呼应底图里的荷花）
 * 坐标用百分比随视口自适应，视觉上始终落在左侧景观区。
 */
const MOTES = [
  { x: '5%', y: '74%', s: 9, dur: '8.5s', d: '-1.5s', rise: '130px', dx: '16px' },
  { x: '11%', y: '60%', s: 6, dur: '7s', d: '-4s', rise: '100px', dx: '-11px' },
  { x: '17%', y: '82%', s: 10, dur: '9.5s', d: '-6.5s', rise: '145px', dx: '20px' },
  { x: '23%', y: '66%', s: 6.5, dur: '7.6s', d: '-1s', rise: '108px', dx: '-13px' },
  { x: '28%', y: '80%', s: 8.5, dur: '9s', d: '-5s', rise: '136px', dx: '12px' },
  { x: '33%', y: '62%', s: 5.5, dur: '6.6s', d: '-3s', rise: '92px', dx: '-9px' },
  { x: '38%', y: '76%', s: 9.5, dur: '8.8s', d: '-7.5s', rise: '128px', dx: '15px' },
  { x: '44%', y: '58%', s: 6, dur: '7.2s', d: '-2s', rise: '98px', dx: '-12px' },
  { x: '49%', y: '72%', s: 7.5, dur: '9.2s', d: '-8s', rise: '120px', dx: '14px' },
  { x: '8%', y: '46%', s: 5.5, dur: '8s', d: '-5.5s', rise: '84px', dx: '10px' },
  { x: '20%', y: '50%', s: 7, dur: '9.4s', d: '-3.5s', rise: '96px', dx: '-14px' },
  { x: '30%', y: '42%', s: 5.5, dur: '8.2s', d: '-7s', rise: '78px', dx: '10px' },
  { x: '41%', y: '36%', s: 5, dur: '9.8s', d: '-8.5s', rise: '70px', dx: '-9px' },
  { x: '52%', y: '64%', s: 6.5, dur: '7.8s', d: '-4.5s', rise: '104px', dx: '13px' },
  { x: '14%', y: '34%', s: 5, dur: '8.6s', d: '-6s', rise: '66px', dx: '8px' },
  { x: '36%', y: '52%', s: 6, dur: '9s', d: '-2.5s', rise: '88px', dx: '-11px' },
];

/** 大颗柔光斑：比光尘慢，像水汽里的散景光点 */
const ORBS = [
  { x: '14%', y: '78%', s: 26, dur: '13s', d: '-3s', rise: '170px', dx: '22px' },
  { x: '27%', y: '70%', s: 34, dur: '16s', d: '-9s', rise: '210px', dx: '-20px' },
  { x: '7%', y: '56%', s: 22, dur: '12s', d: '-6s', rise: '140px', dx: '16px' },
  { x: '40%', y: '64%', s: 30, dur: '15s', d: '-1.5s', rise: '190px', dx: '-22px' },
  { x: '21%', y: '50%', s: 24, dur: '14s', d: '-11s', rise: '155px', dx: '18px' },
  { x: '48%', y: '72%', s: 20, dur: '17s', d: '-5s', rise: '165px', dx: '-16px' },
];

const PETALS = [
  { x: '4%', s: 22, dur: '15s', d: '-4s', px: '78px', pr: '320deg' },
  { x: '14%', s: 16, dur: '19s', d: '-11s', px: '-52px', pr: '-260deg' },
  { x: '24%', s: 24, dur: '16s', d: '-7s', px: '64px', pr: '280deg' },
  { x: '34%', s: 15, dur: '21s', d: '-14s', px: '-44px', pr: '-320deg' },
  { x: '9%', s: 19, dur: '18s', d: '-16s', px: '-58px', pr: '240deg' },
  { x: '45%', s: 14, dur: '22s', d: '-9s', px: '50px', pr: '300deg' },
  { x: '19%', s: 17, dur: '17s', d: '-2s', px: '60px', pr: '-280deg' },
  { x: '39%', s: 13, dur: '13s', d: '-6s', px: '-40px', pr: '260deg' },
  { x: '6%', s: 18, dur: '16s', d: '-12s', px: '58px', pr: '300deg' },
  { x: '29%', s: 21, dur: '20s', d: '-3.5s', px: '-66px', pr: '-280deg' },
  { x: '42%', s: 17, dur: '14s', d: '-8.5s', px: '48px', pr: '320deg' },
  { x: '49%', s: 15, dur: '18s', d: '-1s', px: '-54px', pr: '-240deg' },
];

/** 飞鸟：几只小燕子从景观上方自左向右掠过（参考稿里的动态） */
const BIRDS = [
  { y: '9%', s: 20, dur: '34s', d: '-5s', bow: '-2.4vh' },
  { y: '15%', s: 14, dur: '43s', d: '-17s', bow: '-1.6vh' },
  { y: '6%', s: 12, dur: '49s', d: '-29s', bow: '-1.2vh' },
  { y: '21%', s: 16, dur: '38s', d: '-23s', bow: '-2vh' },
];

export const LoginPage: React.FC = () => {
  const { user, loading, login, register } = useAuth();
  const [mode, setMode] = useState<Mode>(() => (param('tab') === 'register' ? 'register' : 'login'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = useMemo(safeNext, []);
  const sceneRef = useRef<HTMLDivElement>(null);

  // 系统「减少动态效果」时默认走柔和版；用户点一次「仍要观看完整动效」就记住选择
  const [reduceMotion, setReduceMotion] = useState(false);
  const [motionFull, setMotionFull] = useState(false);
  useEffect(() => {
    let saved = '';
    try {
      saved = localStorage.getItem('lg-motion') || '';
    } catch {
      /* 隐私模式读不到 localStorage 就按默认 */
    }
    setMotionFull(saved === 'full');
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const sync = () => setReduceMotion(!!mq && mq.matches);
    sync();
    if (!mq) return;
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    // 老 Safari 只有 addListener
    (mq as unknown as { addListener: (fn: () => void) => void }).addListener(sync);
    return () => (mq as unknown as { removeListener: (fn: () => void) => void }).removeListener(sync);
  }, []);

  const enableFullMotion = () => {
    setMotionFull(true);
    try {
      localStorage.setItem('lg-motion', 'full');
    } catch {
      /* 存不下也不影响本次 */
    }
  };

  // 指针视差：背景氛围层随鼠标轻微偏移；卡片上有一团跟着光标的柔光
  const onSceneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = sceneRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    el.style.setProperty('--mx', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
    el.style.setProperty('--my', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
  };
  const resetParallax = () => {
    const el = sceneRef.current;
    if (!el) return;
    el.style.setProperty('--mx', '0');
    el.style.setProperty('--my', '0');
  };
  const onCardMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--cx', `${Math.round(e.clientX - r.left)}px`);
    el.style.setProperty('--cy', `${Math.round(e.clientY - r.top)}px`);
  };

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
    <div
      className="lg-scene"
      ref={sceneRef}
      data-motion={motionFull ? 'full' : undefined}
      onPointerMove={onSceneMove}
      onPointerLeave={resetParallax}
    >
      <img
        className="lg-bg"
        src="/login/jinan-bg.jpg"
        width={2048}
        height={1152}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
      />

      {/* 动画层：柔光 / 薄雾 / 光尘 / 花瓣（纯装饰，aria-hidden；prefers-reduced-motion 下整层隐藏） */}
      <div className="lg-fx" aria-hidden="true">
        <span className="lg-aura lg-aura-a" />
        <span className="lg-aura lg-aura-b" />
        <span className="lg-aurora lg-aurora-a" />
        <span className="lg-aurora lg-aurora-b" />
        <span className="lg-mist" />
        <span className="lg-stream" />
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
        {BIRDS.map((b, i) => (
          <span
            key={`bird-${i}`}
            className="lg-bird"
            style={{ '--y': b.y, '--s': b.s, '--dur': b.dur, '--d': b.d, '--bow': b.bow } as React.CSSProperties}
          >
            <svg viewBox="0 0 26 12" aria-hidden="true">
              <path d="M1 9 Q7 1 13 8 Q19 1 25 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
        ))}
      </div>

      <main className="lg-card" data-mode={mode} onPointerMove={onCardMove}>
        <div className="lg-spot" aria-hidden="true" />
        <div className="lg-seal" aria-hidden="true">语</div>
        {/* key={mode}：切换登录/注册时重放一遍入场编排（输入值在 state 里，不会丢） */}
        <div className="lg-swap" key={mode}>
          {/* 卡片标题是表单标题，页面 h1 留给价值主张（读屏与搜索引擎都只认一个 h1） */}
          <p className="lg-title">{mode === 'login' ? '欢迎登录' : '欢迎注册'}</p>
          <h1 className="lg-sub">语枢 AI · 让每一堂语文课充满智慧</h1>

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

        {reduceMotion && !motionFull && (
          <p className="lg-motion-hint">
            已按系统「减少动态效果」自动减弱动效
            <button type="button" className="lg-motion-btn" onClick={enableFullMotion}>
              仍要观看完整动效
            </button>
          </p>
        )}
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

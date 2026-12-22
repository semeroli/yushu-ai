import React, { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { FeatureGrid } from './components/FeatureGrid';
import { AIPortal } from './components/AIPortal';
import { Admin } from './components/Admin';
import { Blog } from './components/Blog';
import { BlogPost } from './components/BlogPost';
import { BlogAdmin } from './components/BlogAdmin';
import { LoginPage } from './components/LoginPage';
import { Footer } from './components/Footer';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ROUTE_EVENT, navigate, parsePath, upgradeLegacyHash } from './lib/router';

type View = 'home' | 'login' | 'blog' | 'post' | 'admin';

function AppContent() {
  const [view, setView] = useState<View>('home');
  const [blogSlug, setBlogSlug] = useState<string | null>(null);
  const { user, loading: authLoading } = useAuth();

  // 真路径路由：/blog 列表、/blog/<slug> 文章、/admin 后台、/app 应用首页。
  // 用真路径是为了让每篇文章有独立地址、服务端能注入标题（见 functions/blog/[[path]].ts）；
  // 老的 /app#post/xxx 会先被 upgradeLegacyHash 就地换成 /blog/xxx，分享出去的链接不失效。
  useEffect(() => {
    const apply = () => {
      upgradeLegacyHash();

      const route = parsePath(window.location.pathname);

      if (route.name === 'login') {
        setBlogSlug(null);
        setView('login');
        window.scrollTo(0, 0);
        return;
      }

      if (route.name === 'post') {
        setBlogSlug(route.slug);
        setView('post');
        return;
      }

      setBlogSlug(null);

      if (route.name === 'blog') {
        setView('blog');
        window.scrollTo(0, 0);
        return;
      }
      if (route.name === 'admin') {
        setView('admin');
        window.scrollTo(0, 0);
        return;
      }

      setView('home');
      // 首页区块锚点（#features 等）：等 React 渲染完再滚
      const hash = window.location.hash || '';
      if (hash.length > 1) {
        const id = hash.slice(1);
        window.setTimeout(() => {
          const el = document.getElementById(id);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    };

    window.addEventListener('popstate', apply);
    window.addEventListener(ROUTE_EVENT, apply);
    apply();
    return () => {
      window.removeEventListener('popstate', apply);
      window.removeEventListener(ROUTE_EVENT, apply);
    };
  }, []);

  // P1-3：/app 只给已登录用户。未登录不再把「首屏 + 功能宫格 + 锁住的对话框」整页摊开，
  // 而是整页回到首页的登录场景（/#login）；落地页那边登录成功后会直接进 /app。
  useEffect(() => {
    if (view === 'home' && !authLoading && !user) {
      window.location.replace('/#login');
    }
  }, [view, authLoading, user]);

  // 站内链接一律走 SPA 跳转：既保留“不刷新”的手感，
  // 又让 <a href="/blog/xxx"> 保持是真链接（右键复制链接、爬虫发现都还在）
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const anchor = (e.target as HTMLElement | null)?.closest?.('a');
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;

      const href = anchor.getAttribute('href');
      if (!href) return;

      // 不在 SPA 里的真实页面（静态落地页 /、合规页 /privacy /terms）标了 data-native：
      // 交给浏览器整页跳转，否则会被下面的 pathname 路由兜成 home 视图
      if (anchor.hasAttribute('data-native')) return;

      if (href.startsWith('#')) {
        e.preventDefault();
        navigate(href);
        return;
      }
      if (href.startsWith('/') && !href.startsWith('//')) {
        e.preventDefault();
        navigate(href);
      }
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  const goHome = () => {
    navigate('/app');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // 2026-12-21：登录界面已整体移到落地页页首（/ 的 #login），站内入口整页跳过去；
  // 落地页里已登录的用户会被引导直接进 /app。独立的 /login 页面仍保留可直达。
  const goLogin = () => {
    window.location.assign('/#login');
  };

  // 独立全屏登录页（2026-12-21）：不套站点导航、页脚与弹窗
  if (view === 'login') {
    return <LoginPage />;
  }

  // 未登录访问 /app：等登录态判定完就整页跳到 /#login，期间只留纸色底，不显示任何功能
  const homeGate = view === 'home' && (authLoading || !user);

  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-300 selection:bg-emerald-500/25">
      <Navbar onAuthClick={goLogin} onHome={goHome} />

      <main>
        {view === 'home' && !homeGate && (
          <>
            <Hero onStartClick={goLogin} onLearnMore={() => navigate('/blog')} />
            <FeatureGrid />
            <AIPortal onRequireAuth={goLogin} />
          </>
        )}
        {homeGate && <div className="min-h-screen" aria-hidden="true" />}

        {view === 'blog' && <Blog />}
        {view === 'post' && <BlogPost slug={blogSlug} />}
        {view === 'admin' && (
          <>
            <Admin />
            <BlogAdmin />
          </>
        )}
      </main>

      {!homeGate && <Footer />}
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;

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
import { PaymentModal } from './components/Modals';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { ROUTE_EVENT, navigate, parsePath, upgradeLegacyHash } from './lib/router';

type View = 'home' | 'login' | 'blog' | 'post' | 'admin';

function AppContent() {
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [view, setView] = useState<View>('home');
  const [blogSlug, setBlogSlug] = useState<string | null>(null);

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

  const partners = [
    { name: '智慧树教育', url: 'https://www.smartedu.cn/' },
    { name: '国家教育平台', url: 'https://jc.pep.com.cn/' },
    { name: '基础教育资源平台', url: 'https://basic.smartedu.cn/' },
    { name: '北京师范大学', url: 'http://www.bnu.edu.cn/' },
    { name: '教育资源网', url: 'https://www.cnki.net/' },
  ];

  // 独立全屏登录页（2026-12-21）：不套站点导航、页脚与弹窗
  if (view === 'login') {
    return <LoginPage />;
  }

  return (
    <div className="min-h-screen bg-paper dark:bg-[#050505] text-link dark:text-white transition-colors duration-300 selection:bg-emerald-500/30">
      <Navbar onAuthClick={goLogin} onHome={goHome} />

      <main>
        {view === 'home' && (
          <>
            <Hero onStartClick={goLogin} onLearnMore={() => navigate('/blog')} />

            <section className="py-12 border-y border-black/5 dark:border-white/5 bg-black/[0.01] dark:bg-white/[0.01]">
              <div className="max-w-7xl mx-auto px-6">
                <p className="text-center text-xs uppercase tracking-[0.2em] text-black/20 dark:text-white/20 font-bold mb-10">教学常用资源平台（外部链接，非合作或背书声明）</p>
                <div className="flex flex-wrap justify-center items-center gap-12 md:gap-20">
                  {partners.map((partner) => (
                    <a
                      key={partner.name}
                      href={partner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xl font-bold tracking-tight opacity-30 grayscale contrast-125 hover:opacity-100 hover:grayscale-0 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all duration-300 cursor-pointer"
                      title={`访问 ${partner.name} 官网`}
                    >
                      {partner.name}
                    </a>
                  ))}
                </div>
              </div>
            </section>

            <FeatureGrid />

            <AIPortal onRequireAuth={goLogin} />
          </>
        )}

        {view === 'blog' && <Blog />}
        {view === 'post' && <BlogPost slug={blogSlug} />}
        {view === 'admin' && (
          <>
            <Admin />
            <BlogAdmin />
          </>
        )}
      </main>

      <Footer />

      <PaymentModal isOpen={isPaymentOpen} onClose={() => setIsPaymentOpen(false)} />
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

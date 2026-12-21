/**
 * 站内路径导航。
 *
 * 背景：博客原来是纯 hash 路由（#blog / #post/<slug>）。井号后面的内容不发给服务器，
 * 所以每篇文章对搜索引擎都等于不存在。现在改成真路径（/blog、/blog/<slug>、/admin），
 * 服务端会给这些地址注入标题与描述；本文件负责让站内点击仍然是「不刷新页面」的 SPA 跳转。
 *
 * 老链接一律兼容：/app#post/xxx 会被就地换成 /blog/xxx（replaceState，不留下多余历史），
 * 之前分享出去的链接不会失效。
 */

/** pushState 不会触发 popstate，自己广播一个事件让 App 重新渲染 */
export const ROUTE_EVENT = 'yushu:route-change';

export interface Resolved {
  /** 目标路径（可含查询串）；为 undefined 表示只是首页内的锚点 */
  path?: string;
  /** 首页区块锚点 id，例如 features / experience */
  anchor?: string;
}

/** 把「老式 hash」或「新式路径」翻译成统一目标 */
export function resolve(target: string): Resolved | null {
  const t = (target || '').trim();
  if (!t) return null;

  if (t.startsWith('#')) {
    if (t.startsWith('#post/')) {
      // 老的文章地址：slug 在生成时已经 encodeURIComponent 过，这里原样搬到路径上
      return { path: '/blog/' + t.slice('#post/'.length) };
    }
    if (t === '#blog' || t.startsWith('#blog')) return { path: '/blog' };
    if (t === '#admin' || t.startsWith('#admin')) return { path: '/admin' };
    // 只写一个 # 的链接（页脚里还有一些占位死链）保持原来的“点了不动”
    if (t === '#') return null;
    if (t === '#top') return { path: '/app' };
    return { anchor: t.slice(1) };
  }

  return { path: t };
}

function isHomePath(pathname: string): boolean {
  return pathname === '' || pathname === '/' || pathname === '/app';
}

function scrollToId(id: string): void {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

function emit(): void {
  window.dispatchEvent(new Event(ROUTE_EVENT));
}

/**
 * 站内跳转（不刷新页面）。
 * 传 '#features' 这类锚点时：已在首页就平滑滚动，在别的页面就先回 /app 再滚。
 */
export function navigate(target: string, options: { replace?: boolean } = {}): void {
  if (typeof window === 'undefined') return;

  const resolved = resolve(target);
  if (!resolved) return;

  if (resolved.anchor) {
    const id = resolved.anchor;
    if (!isHomePath(window.location.pathname)) {
      window.history.pushState(null, '', '/app');
      emit();
      window.setTimeout(() => scrollToId(id), 80);
      return;
    }
    scrollToId(id);
    return;
  }

  const next = resolved.path as string;
  const current = window.location.pathname + window.location.search;
  const nextPath = next.split('?')[0];
  if (next === current || (nextPath === window.location.pathname && !next.includes('?'))) {
    // 已经是这个页面：只清掉可能残留的锚点，不压历史
    return;
  }

  if (options.replace) window.history.replaceState(null, '', next);
  else window.history.pushState(null, '', next);

  emit();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

export type Route =
  | { name: 'home' }
  | { name: 'login' }
  | { name: 'blog' }
  | { name: 'post'; slug: string }
  | { name: 'admin' };

/** 路径 → 视图。App 与各处共用这一套判断，避免两处写歪 */
export function parsePath(pathname: string): Route {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';

  // 独立全屏登录页（2026-12-21）：不套站点导航/页脚
  if (path === '/login') return { name: 'login' };

  if (path === '/blog') return { name: 'blog' };

  if (path.startsWith('/blog/')) {
    const raw = path.slice('/blog/'.length);
    let slug = raw;
    try {
      slug = decodeURIComponent(raw);
    } catch {
      /* 非法编码按原样试 */
    }
    return slug ? { name: 'post', slug } : { name: 'blog' };
  }

  if (path === '/admin') return { name: 'admin' };

  return { name: 'home' };
}

/**
 * 老链接就地升级：/app#post/xxx → /blog/xxx。
 * 用 replaceState 而不是 push，避免后退键多出一条“看起来一样”的记录。
 * 返回 true 表示确实改过地址。
 */
export function upgradeLegacyHash(): boolean {
  const hash = window.location.hash || '';
  if (!hash) return false;
  const resolved = resolve(hash);
  if (!resolved?.path) return false;
  window.history.replaceState(null, '', resolved.path);
  return true;
}

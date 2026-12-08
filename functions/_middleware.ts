/**
 * 全局中间件：www → 主域名 301 + 给 HTML 页面补安全响应头
 *
 * 为什么需要 www 跳转：两个域名都能打开整个站，会让搜索引擎当成两份内容互相竞争，
 * 也会让 Search Console 的资源与 sitemap 地址对不上。
 *
 * 安全（2026-12-09）：
 *   · 构造跳转目标后**必须复核 hostname**。`new URL('//evil.example', apex)` 会把
 *     `//` 开头的路径当协议相对地址，导致跳转到外部域（开放重定向）。
 *   · 给所有 HTML 响应补 HSTS / X-Frame-Options / Referrer-Policy。
 *     **故意不加 CSP**：landing.html 与 index.html 依赖 cdn.tailwindcss.com、
 *     Google Fonts 和内联 style/script，贸然加 CSP 会直接把页面弄坏。
 *     详见 SECURITY_AUDIT.md 的 L2/L3。
 *
 * 中间件对所有请求都跑，判断必须极窄；任何异常都放行走原流程，绝不把整站打挂。
 */
import type { PagesFunction } from '@cloudflare/workers-types';

const HTML_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
};

export const onRequest: PagesFunction = async (context) => {
  try {
    const url = new URL(context.request.url);
    if (url.hostname.startsWith('www.')) {
      const apex = url.hostname.slice(4);
      const target = new URL(url.pathname + url.search, `https://${apex}`);
      // 关键：路径以 // 开头时 target.hostname 会变成外部域，必须挡掉
      if (target.hostname === apex) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: target.toString(),
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }
      //  hostname 对不上：不跳转，按普通请求继续走，避免变成开放重定向
    }
  } catch (e) {
    console.error('www redirect failed:', String(e));
  }

  let res: Response;
  try {
    res = await context.next();
  } catch (e) {
    console.error('middleware next failed:', String(e));
    throw e;
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (res.body && ct.includes('text/html') && res.status !== 204 && res.status !== 304) {
    try {
      const headers = new Headers(res.headers);
      for (const [k, v] of Object.entries(HTML_HEADERS)) headers.set(k, v);
      return new Response(res.body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      });
    } catch (e) {
      console.error('middleware headers failed:', String(e));
    }
  }
  return res;
};

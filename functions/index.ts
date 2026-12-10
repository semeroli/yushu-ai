/**
 * 根路径 Function — 让 / 显示独立落地页，应用挪到 /app
 *
 * 背景：落地页是宣传门面，必须占据根地址；应用本身是 hash 路由的 SPA，
 * Pages 的 SPA 兜底（_redirects）会让 /app 直接返回 index.html，无需额外配置。
 *
 * 本 Function 只接管 "/" 与 "/index.html"，其余路径一律 context.next()，
 * 保证 /api/*、/app、/landing、静态资源全部走原有行为。
 *
 * 取落地页时用干净地址 /landing：Pages 会把 /landing.html 自动 308 掉，
 * 直接取带后缀的路径可能拿到重定向响应。
 *
 * 兜底原则：任何异常都 context.next() 退回应用，绝不让首页 500。
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import { websiteLd } from './lib/blogShell';

interface RootEnv {
  ASSETS: Fetcher;
}

export const onRequestGet: PagesFunction<RootEnv> = async (context) => {
  const url = new URL(context.request.url);
  if (url.pathname !== '/' && url.pathname !== '/index.html') {
    return context.next();
  }

  try {
    const assetUrl = new URL('/landing', url.origin).toString();
    // 只用 GET /landing 取静态内容，不复用原 request 作为 init
    // （GET 请求body为空，复用反而徒增 DOM/Workers 类型冲突）
    const res = await context.env.ASSETS.fetch(assetUrl);
    const ct = res.headers.get('content-type') || '';
    const html = await res.text();

    // 两道校验：必须是 HTML，且正文足够长（别把空壳/错误页当首页发出去）
    if (res.ok && ct.includes('text/html') && html.length > 5000) {
      // 首页补一份 WebSite 结构化数据：让 AI 搜索引擎知道"语枢 AI"是什么站。
      // 落地页是静态文件，这里用字符串注入，不引入 DB 依赖。
      const ld = JSON.stringify(websiteLd(url.origin)).replace(/</g, '\\u003c');
      const withLd = html.replace(
        '</head>',
        `  <script type="application/ld+json">${ld}</script>\n</head>`,
      );
      return new Response(withLd, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    console.error('root landing asset invalid:', res.status, ct, html.length);
  } catch (e) {
    console.error('root landing failed:', String(e));
  }

  // 兜底：宁可首页退回应用，也绝不能 500
  return context.next();
};

export const onRequest: PagesFunction<RootEnv> = async (context) => {
  if (context.request.method === 'GET' || context.request.method === 'HEAD') {
    return onRequestGet(context);
  }
  return context.next();
};

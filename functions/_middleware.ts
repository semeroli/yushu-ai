/**
 * www → 主域名 的永久跳转（301）
 *
 * 为什么需要：`www.aiyushu.de5.net` 与 `aiyushu.de5.net` 现在**都能打开完整站点**
 * （实测两个域名返回的首页逐字节相同，/blog 也一样）。对搜索引擎来说这是
 * 同一套内容挂两个域名，会分散权重、也会让 Search Console 里两个资源互相打架
 * （典型症状：选了 www 资源，查 sitemap 里那些不带 www 的地址，提示"此网址不在该资源中"）。
 *
 * 处理方式：只在 hostname 以 www. 开头时 301 到去掉 www 的同路径地址。
 * 主域名、/api/*、静态资源一概不碰 —— 中间件对所有请求都跑，所以判断必须极窄。
 *
 * 兜底：任何异常都放行走原流程，绝不能让一个跳转逻辑把整站打挂。
 */
import type { PagesFunction } from '@cloudflare/workers-types';

export const onRequest: PagesFunction = async (context) => {
  try {
    const url = new URL(context.request.url);
    if (url.hostname.startsWith('www.')) {
      const target = new URL(url.pathname + url.search, `https://${url.hostname.slice(4)}`);
      return new Response(null, {
        status: 301,
        headers: {
          Location: target.toString(),
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
  } catch (e) {
    console.error('www redirect failed:', String(e));
  }
  return context.next();
};

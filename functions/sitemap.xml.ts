/**
 * /sitemap.xml —— 动态站点地图
 *
 * 为什么不用静态文件：原来 public/sitemap.xml 里写的是 https://yushuai.de5.net/
 * （少了 ai-，是个根本不存在的域名），而且只列了首页一条 —— 提交给谷歌等于白交。
 * 改成从数据库现取：域名永远取自当前请求，新发布的文章自动出现，不用再手工维护。
 *
 * 注意只列真实地址：/blog/<slug>。带 # 的老地址对搜索引擎不是一个独立页面。
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import type { ShellEnv } from './lib/blogShell';

interface SitemapRow {
  slug: string;
  published_at: number | null;
  updated_at: number | null;
}

function dayOf(ts: number | null | undefined): string | null {
  if (!ts || !Number.isFinite(ts)) return null;
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const onRequest: PagesFunction<ShellEnv> = async (context) => {
  const method = context.request.method;
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET' } });
  }

  const origin = new URL(context.request.url).origin;

  let rows: SitemapRow[] = [];
  try {
    const res = await context.env.DB.prepare(
      `SELECT slug, published_at, updated_at FROM posts
       WHERE status = 'published'
       ORDER BY published_at DESC, updated_at DESC
       LIMIT 5000`,
    ).all<SitemapRow>();
    rows = res.results ?? [];
  } catch (e) {
    // 查库失败也要给出一份可用的最小地图，不能让搜索引擎拿到 500
    console.error('sitemap query failed:', String(e));
  }

  const urls: string[] = [
    `<url><loc>${xmlEscape(origin + '/')}</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${xmlEscape(origin + '/blog')}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`,
  ];

  for (const row of rows) {
    const lastmod = dayOf(row.published_at) ?? dayOf(row.updated_at);
    urls.push(
      `<url><loc>${xmlEscape(`${origin}/blog/${encodeURIComponent(row.slug)}`)}</loc>` +
        (lastmod ? `<lastmod>${lastmod}</lastmod>` : '') +
        `<changefreq>monthly</changefreq><priority>0.8</priority></url>`,
    );
  }

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.join('\n') +
    '\n</urlset>\n';

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
};

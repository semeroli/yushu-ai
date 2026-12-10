/**
 * /blog —— 博客列表页的服务端渲染。
 *
 * 为什么逻辑放在 lib 里、而不是单独一个 functions/blog.ts：
 *   `functions/blog.ts` 与 `functions/blog/[[path]].ts` 都声称自己管 `/blog`
 *   （后者是可选通配，空路径也命中）。线上实测 `/blog` 落到了文章页那份，
 *   被当成「空 slug」返回 404 —— 列表页对搜索引擎直接是死链。
 *   所以现在只保留一个入口 `functions/blog/[[path]].ts`：slug 为空就渲染列表。
 *
 * 任何异常都不让页面 500：外壳取不到返回 null（调用方退回 SPA 兜底），
 * 查库失败就发一个没有文章清单、但标题描述正确的列表页。
 */
import type { ShellEnv } from './blogShell';
import {
  SITE_NAME,
  breadcrumbLd,
  escapeHtml,
  htmlResponse,
  injectMeta,
  loadShell,
  websiteLd,
} from './blogShell';

export const LIST_TITLE = '博客 · 教学札记';
export const LIST_DESC =
  '语文教学的思考、案例与资源分享：古诗文鉴赏、教案设计、作文批改与阅读理解。';

interface ListRow {
  slug: string;
  title: string;
  excerpt: string | null;
}

async function listPosts(env: ShellEnv): Promise<ListRow[]> {
  try {
    // LIMIT 500：原先是 200，文章涨到 233 篇后，noscript 里的文章清单
    // 静默少了 33 条（不跑 JS 的抓取器看不到这些链接）。500 足够未来两年增长，
    // 真到上限时 sitemap 仍是全量的，不会漏收录。
    const res = await env.DB.prepare(
      `SELECT slug, title, excerpt FROM posts
       WHERE status = 'published'
       ORDER BY published_at DESC, updated_at DESC
       LIMIT 500`,
    ).all<ListRow>();
    return res.results ?? [];
  } catch (e) {
    // 查库失败不阻断页面：外壳照发，只是少一段 noscript 列表
    console.error('blog list query failed:', String(e));
    return [];
  }
}

/** 渲染列表页；外壳都取不到时返回 null，由调用方 next() 交给 SPA 兜底 */
export async function renderListPage(env: ShellEnv, origin: string): Promise<Response | null> {
  const shell = await loadShell(env, origin);
  if (!shell) return null;

  const posts = await listPosts(env);

  const noscript =
    `<h1>${escapeHtml(LIST_TITLE)}</h1>` +
    `<p>${escapeHtml(LIST_DESC)}</p>` +
    (posts.length
      ? `<ul>${posts
          .map(
            (p) =>
              `<li><a href="/blog/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></li>`,
          )
          .join('')}</ul>`
      : '');

  const html = injectMeta(
    shell,
    {
      title: `${LIST_TITLE} | ${SITE_NAME}`,
      description: LIST_DESC,
      url: origin + '/blog',
      type: 'website',
      jsonLd: [
        websiteLd(origin),
        breadcrumbLd([
          { name: SITE_NAME, url: origin + '/' },
          { name: LIST_TITLE, url: origin + '/blog' },
        ]),
      ],
      noscript,
    },
    origin,
  );

  return htmlResponse(html);
}

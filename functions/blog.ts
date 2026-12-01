/**
 * /blog —— 博客列表页（服务端注入元信息）
 *
 * 同一份 React 外壳，但服务器先把 <title>/描述/og 写好，并在 <noscript> 里
 * 列出全部文章链接：不执行 JS 的抓取器也能读到内容并发现每篇文章的地址。
 *
 * 任何异常都退回 context.next()（由 _redirects 交给 SPA），绝不让列表页 500。
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import {
  ShellEnv,
  SITE_NAME,
  escapeHtml,
  htmlResponse,
  injectMeta,
  loadShell,
} from './lib/blogShell';

const LIST_TITLE = '博客 · 教学札记';
const LIST_DESC = '语文教学的思考、案例与资源分享：古诗文鉴赏、教案设计、作文批改与阅读理解。';

interface ListRow {
  slug: string;
  title: string;
  excerpt: string | null;
}

async function listPosts(env: ShellEnv): Promise<ListRow[]> {
  try {
    const res = await env.DB.prepare(
      `SELECT slug, title, excerpt FROM posts
       WHERE status = 'published'
       ORDER BY published_at DESC, updated_at DESC
       LIMIT 200`,
    ).all<ListRow>();
    return res.results ?? [];
  } catch (e) {
    // 查库失败不阻断页面：外壳照发，只是少一段 noscript 列表
    console.error('blog list query failed:', String(e));
    return [];
  }
}

export const onRequestGet: PagesFunction<ShellEnv> = async (context) => {
  const url = new URL(context.request.url);
  const origin = url.origin;

  const shell = await loadShell(context.env, origin);
  if (!shell) return context.next();

  const posts = await listPosts(context.env);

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
      noscript,
    },
    origin,
  );

  return htmlResponse(html);
};

export const onRequest: PagesFunction<ShellEnv> = async (context) => {
  const method = context.request.method;
  if (method === 'GET' || method === 'HEAD') return onRequestGet(context);
  return context.next();
};

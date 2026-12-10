/**
 * /blog 与 /blog/<slug> —— 博客的**唯一**服务端入口
 *
 * 为什么要有这个函数：原来是 /app#post/<slug>，井号后面不发给服务器，
 * 谷歌只能看到 /app 一个空壳。现在每篇文章有独立地址，HTML 里直接带
 * 标题、描述、og 与一段正文摘要，不执行 JS 也能读到。
 *
 * 入口只有一个：slug 为空 → 列表页（逻辑在 lib/blogList.ts）；
 * 有 slug → 文章页。**别**再新建 functions/blog.ts，那个路径会与本文件的
 * 可选通配 [[path]] 抢 `/blog`，线上实测会把列表页打成 404。
 *
 * 四种结局，状态码各不相同：
 *   · slug 为空 / 找到文章 → 200 + 完整元信息
 *   · 文章不存在/草稿      → 404 + noindex（如实说；不能装成 200，那是 soft 404）
 *   · 数据库报错          → 200 + 通用信息（失败要「开放」，不能把已收录的文章一次性打成 404）
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import { renderListPage } from '../lib/blogList';
import {
  FALLBACK_IMAGE,
  SITE_DESC,
  SITE_NAME,
  ShellEnv,
  breadcrumbLd,
  escapeHtml,
  htmlResponse,
  htmlToText,
  injectMeta,
  loadShell,
} from '../lib/blogShell';

interface PostRow {
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  content_html: string;
  published_at: number | null;
  updated_at: number;
}

const NOT_FOUND_TITLE = '找不到这篇文章';

async function getPost(env: ShellEnv, slug: string): Promise<PostRow | null> {
  const row = await env.DB.prepare(
    `SELECT slug, title, excerpt, cover_image, content_html, published_at, updated_at
     FROM posts WHERE slug = ? AND status = 'published'`,
  )
    .bind(slug)
    .first<PostRow>();
  return row ?? null;
}

function isoOf(ts: number | null | undefined): string | null {
  if (!ts || !Number.isFinite(ts)) return null;
  const d = new Date(Number(ts));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const onRequest: PagesFunction<ShellEnv> = async (context) => {
  const method = context.request.method;
  if (method !== 'GET' && method !== 'HEAD') return context.next();

  const url = new URL(context.request.url);
  const origin = url.origin;

  const raw = context.params?.path;
  const joined = Array.isArray(raw) ? raw.join('/') : String(raw ?? '');
  let slug = joined;
  try {
    slug = decodeURIComponent(joined);
  } catch {
    /* 非法编码就按原样查，查不到自然是 404 */
  }
  slug = slug.trim();

  const pageUrl = `${origin}/blog/${encodeURIComponent(slug)}`;

  // ① 没有 slug：这里就是列表页（/blog 与 /blog/ 都落在本分支）。
  //    renderListPage 会自己取外壳，所以放在 loadShell 之前，避免取两次 index.html。
  if (!slug) {
    const listPage = await renderListPage(context.env, origin);
    return listPage ?? context.next();
  }

  const shell = await loadShell(context.env, origin);
  if (!shell) return context.next();


  let row: PostRow | null = null;
  let dbError: unknown = null;
  try {
    row = await getPost(context.env, slug);
  } catch (e) {
    dbError = e;
    console.error('blog post query failed:', String(e));
  }

  // ② 查库出错：给通用的、可被收录的信息，状态码保持 200
  if (dbError) {
    const html = injectMeta(
      shell,
      {
        title: `博客 · 教学札记 | ${SITE_NAME}`,
        description: SITE_DESC,
        url: pageUrl,
        noscript: `<h1>博客 · 教学札记</h1><p>${escapeHtml(SITE_DESC)}</p><p><a href="/blog">去看全部文章</a></p>`,
      },
      origin,
    );
    return htmlResponse(html);
  }

  // ③ 真的没有这篇（含草稿）：404 + noindex
  if (!row) {
    const html = injectMeta(
      shell,
      {
        title: `${NOT_FOUND_TITLE} | ${SITE_NAME}`,
        description: '这篇文章可能还没有发布，或者链接复制得不完整。',
        url: pageUrl,
        robots: 'noindex,follow',
        noscript: `<h1>${NOT_FOUND_TITLE}</h1><p>它可能还没有发布，或者链接复制得不完整。</p><p><a href="/blog">去看全部文章</a></p>`,
      },
      origin,
    );
    return htmlResponse(html, 404);
  }

  // ④ 正常文章
  const text = htmlToText(row.content_html, 600);
  const description = (row.excerpt || '').trim() || htmlToText(row.content_html, 160) || SITE_DESC;
  const publishedIso = isoOf(row.published_at) ?? isoOf(row.updated_at);
  const updatedIso = isoOf(row.updated_at) ?? publishedIso;

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: row.title,
    description,
    mainEntityOfPage: pageUrl,
    // 作者只写站点名：不在结构化数据里暴露老师的邮箱
    author: { '@type': 'Organization', name: SITE_NAME },
    publisher: { '@type': 'Organization', name: SITE_NAME },
    ...(publishedIso ? { datePublished: publishedIso } : {}),
    ...(updatedIso ? { dateModified: updatedIso } : {}),
    ...(row.cover_image
      ? {
          image: /^https?:\/\//i.test(row.cover_image)
            ? row.cover_image
            : new URL(row.cover_image, origin).toString(),
        }
      : { image: new URL(FALLBACK_IMAGE, origin).toString() }),
  };

  const html = injectMeta(
    shell,
    {
      title: `${row.title} | ${SITE_NAME}`,
      description,
      url: pageUrl,
      image: row.cover_image,
      type: 'article',
      // BlogPosting 之外再挂一条面包屑：首页 › 博客 › 本文
      jsonLd: [
        jsonLd,
        breadcrumbLd([
          { name: SITE_NAME, url: origin + '/' },
          { name: '博客', url: origin + '/blog' },
          { name: row.title, url: pageUrl },
        ]),
      ],
      noscript:
        `<h1>${escapeHtml(row.title)}</h1>` +
        (description ? `<p>${escapeHtml(description)}</p>` : '') +
        (text ? `<p>${escapeHtml(text)}</p>` : '') +
        `<p><a href="${escapeHtml(pageUrl)}">在${escapeHtml(SITE_NAME)}阅读全文</a> · <a href="/blog">全部文章</a></p>`,
    },
    origin,
  );

  return htmlResponse(html);
};

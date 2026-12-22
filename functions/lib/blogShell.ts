/**
 * /blog 与 /blog/<slug> 共用的「外壳 + 元信息」工具。
 *
 * 为什么要服务端注入：
 *   博客原本是纯前端渲染，文章地址还是 /app#post/xxx —— 井号后面的内容不会发给服务器，
 *   谷歌只能看到 /app 一个空壳，96 篇文章一篇都进不了索引。
 *   现在每篇文章有自己的地址，服务器直接把 <title> / 描述 / og 写进 HTML：
 *   不执行 JS 也能读到；<noscript> 里再放一段正文摘要与文章链接，给不跑 JS 的抓取器兜底。
 *
 * 三条硬规则：
 *   1. 一律 HTML 转义 —— 标题、摘要、正文都是老师在后台填的不可信输入。
 *   2. 文章不存在 → 真 404 + noindex。**不能**把 404 装成 200（soft 404 会被降权）。
 *   3. 数据库报错 → 200 + 通用信息。失败要「开放」：一次查库抖动不该把已被收录的文章
 *      全盖上 404 一次性踢出索引。
 */
import type { D1Database, Fetcher } from '@cloudflare/workers-types';

export interface ShellEnv {
  ASSETS: Fetcher;
  DB: D1Database;
}

/** 站点固定信息：标题后缀、默认描述与默认分享图 */
export const SITE_NAME = '语枢 AI';
export const SITE_TAGLINE = '让每一堂语文课充满智慧';
export const SITE_DESC =
  '语枢 AI 是面向语文教师的 AI 教学助手，提供古诗文鉴赏、教案生成、作文批改与阅读理解四大能力。';
/** 站点默认分享图：1200×630 PNG（public/og-cover.png），无封面的文章与列表页共用 */
export const FALLBACK_IMAGE = '/og-cover.png';
export const FALLBACK_IMAGE_W = 1200;
export const FALLBACK_IMAGE_H = 630;

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 把文章 HTML 压成纯文本：去脚本/样式/标签，解常见实体，压缩空白 */
export function htmlToText(html: string, max = 320): string {
  const text = String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/[，。；、,\s]+\S*$/, '') + '…';
}

/**
 * 取 SPA 外壳（含 React 产物）。
 *
 * 只 fetch /index.html：那是 Vite 的真实产物；走 /app 会经过 _redirects 重写，
 * 多绕一层且拿到的仍是同一份内容。
 */
export async function loadShell(env: ShellEnv, origin: string): Promise<string | null> {
  try {
    const res = await env.ASSETS.fetch(new URL('/index.html', origin).toString());
    if (!res.ok) return null;
    const html = await res.text();
    if (html.length < 1000 || !html.includes('<div id="root"')) return null;
    return html;
  } catch (e) {
    console.error('loadShell failed:', String(e));
    return null;
  }
}

export interface PageMeta {
  title: string;
  description: string;
  /** 规范地址（绝对 URL），用于 canonical 与 og:url */
  url: string;
  image?: string | null;
  /** 例如 'noindex,follow'；正常页面不传 */
  robots?: string | null;
  type?: 'website' | 'article';
  /** 给不执行 JS 的抓取器看的纯 HTML 片段（必须已转义/只含结构标签） */
  noscript?: string;
  /**
   * 结构化数据（JSON-LD），自动做 `<` 转义。
   * 支持数组：一页可以同时声明 BlogPosting + BreadcrumbList（后者帮 AI 搜索引擎
   * 理清"这篇文章在站内哪一层"，ChatGPT / 豆包这类抓取器读得懂）。
   */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

/**
 * 把元信息注入外壳。缺什么补什么，不依赖模板里原来的占位顺序。
 */
export function injectMeta(shell: string, meta: PageMeta, origin: string): string {
  const title = escapeHtml(meta.title);
  const desc = escapeHtml(meta.description.trim() || SITE_DESC);
  const image = meta.image
    ? /^https?:\/\//i.test(meta.image)
      ? meta.image
      : new URL(meta.image, origin).toString()
    : new URL(FALLBACK_IMAGE, origin).toString();

  let out = shell;

  // 标题：外壳里固定有一处 <title>
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);

  // 描述：固定有一处 <meta name="description">
  const descTag = `<meta name="description" content="${desc}" />`;
  if (/<meta\s+name="description"[^>]*>/i.test(out)) {
    out = out.replace(/<meta\s+name="description"[^>]*>/i, descTag);
  } else {
    out = out.replace('</head>', `  ${descTag}\n</head>`);
  }

  const usingFallback = !meta.image;
  const head: string[] = [
    `<link rel="canonical" href="${escapeHtml(meta.url)}" />`,
    `<meta property="og:type" content="${meta.type === 'article' ? 'article' : 'website'}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:locale" content="zh_CN" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    // 只有默认封面图知道确定尺寸（1200×630）；文章自定义封面尺寸未知，不瞎写宽高
    ...(usingFallback
      ? [
          `<meta property="og:image:width" content="${FALLBACK_IMAGE_W}" />`,
          `<meta property="og:image:height" content="${FALLBACK_IMAGE_H}" />`,
          `<meta property="og:image:alt" content="${escapeHtml(SITE_NAME)} · ${escapeHtml(SITE_TAGLINE)}" />`,
        ]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
  ];
  if (meta.robots) head.push(`<meta name="robots" content="${escapeHtml(meta.robots)}" />`);

  if (meta.jsonLd) {
    // JSON-LD 里的 `<` 必须转义，否则 </script> 能提前闭合标签
    const blocks = Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd];
    for (const block of blocks) {
      const json = JSON.stringify(block).replace(/</g, '\\u003c');
      head.push(`<script type="application/ld+json">${json}</script>`);
    }
  }

  out = out.replace('</head>', `  ${head.join('\n  ')}\n</head>`);

  if (meta.noscript) {
    out = out.replace(/(<body[^>]*>)/i, `$1\n<noscript>${meta.noscript}</noscript>`);
  }

  return out;
}

/** 统一的 HTML 响应头：不缓存 HTML，保证发文后立刻能被抓到新内容 */
export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/**
 * 面包屑结构化数据：首页 › 博客 › 文章。
 *
 * 为什么值得加：谷歌用它替换搜索结果里的 URL 小字（显示成层级路径），
 * 点击率会好一点；AI 搜索引擎也靠它判断"这一页在站内的位置"，
 * 比一堆孤立的文章页更好归类。层级必须与页面真实路径一致，不能编。
 */
export function breadcrumbLd(
  items: { name: string; url: string }[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

/**
 * 站点级结构化数据（WebSite）。
 *
 * 只声明"这个站是谁、讲什么语言"，**不加 SearchAction**：
 * 语枢没有站内搜索框，声明一个指向不存在搜索的 action 属于误导，
 * 谷歌会当作无效数据忽略，反而浪费一次抓取预算。
 */
export function websiteLd(origin: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: ['语枢', '语枢AI'],
    url: origin + '/',
    description: SITE_DESC,
    inLanguage: 'zh-CN',
    publisher: { '@type': 'Organization', name: SITE_NAME, url: origin + '/' },
  };
}

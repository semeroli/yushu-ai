/**
 * 博客公开接口
 * GET /api/posts            → 已发布文章列表（摘要字段，不含正文）
 * GET /api/posts?slug=xxx   → 单篇已发布文章（含完整正文 HTML）
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import { AuthEnv, json } from '../lib/auth';

interface PostsEnv extends AuthEnv {
  BUCKET?: R2Bucket;
}

export const onRequestGet: PagesFunction<PostsEnv> = async ({ request, env }) => {
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');

  try {
    if (slug) {
      const row = await env.DB.prepare(
        `SELECT id, slug, title, excerpt, cover_image, content_html, author_email, published_at, updated_at
         FROM posts WHERE slug = ? AND status = ?`
      )
        .bind(slug, 'published')
        .first();
      if (!row) return json({ error: 'NOT_FOUND' }, 404);
      return json(row, 200);
    }

    // 分页（可选）：不传 limit 时维持原行为——返回全部，不会破坏已有调用方。
    // limit 上限 100：防止 limit=99999 把整个库一次性拉走。
    const limitRaw = parseInt(url.searchParams.get('limit') || '', 10);
    const offsetRaw = parseInt(url.searchParams.get('offset') || '', 10);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100) : 0;
    const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;

    const baseSql = `SELECT id, slug, title, excerpt, cover_image, published_at, updated_at
       FROM posts WHERE status = ? ORDER BY published_at DESC, updated_at DESC`;

    const res = limit
      ? await env.DB.prepare(baseSql + ' LIMIT ? OFFSET ?').bind('published', limit, offset).all()
      : await env.DB.prepare(baseSql).bind('published').all();

    if (!limit) return json(res.results || [], 200);

    // 前端要算总页数。总数放在响应头，body 仍是数组——老调用方读法不变。
    const countRow = await env.DB.prepare('SELECT COUNT(*) AS c FROM posts WHERE status = ?')
      .bind('published')
      .first<{ c: number }>();

    return json(res.results || [], 200, {
      'X-Total-Count': String(countRow?.c ?? 0),
      'Access-Control-Expose-Headers': 'X-Total-Count',
    });
  } catch (e) {
    // 详情只写日志：生产环境不把数据库错误信息回给客户端
    console.error('posts GET error:', e);
    return json({ error: 'DB_ERROR' }, 500);
  }
};

export const onRequest: PagesFunction<PostsEnv> = async (ctx) => {
  if (ctx.request.method === 'GET') return onRequestGet(ctx);
  return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
};

/**
 * 博客公开接口
 * GET /api/posts                       → 已发布文章列表（摘要字段，不含正文）
 * GET /api/posts?limit=&offset=        → 分页，总数走 X-Total-Count 响应头
 * GET /api/posts?cat=&q=               → 按「年级/册次」与关键词筛选（可与分页叠加）
 * GET /api/posts?slug=xxx              → 单篇已发布文章（含完整正文 HTML）
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import { AuthEnv, json } from '../lib/auth';

interface PostsEnv extends AuthEnv {
  BUCKET?: R2Bucket;
}

/**
 * 年级/册次筛选：按标题前缀归类（与博客列表的筛选按钮一一对应）。
 * 新增册次时改这里即可；未识别的标题归到「其他」（名篇 / 习作类）。
 */
export const POST_CATS: { key: string; label: string; like: string }[] = [
  { key: '七上', label: '七上', like: '七上语文%' },
  { key: '七下', label: '七下', like: '七下语文%' },
  { key: '八上', label: '八上', like: '八上语文%' },
  { key: '八下', label: '八下', like: '八下语文%' },
  { key: '九上', label: '九上', like: '九上语文%' },
  { key: '九下', label: '九下', like: '九下语文%' },
  { key: '必修上', label: '必修上', like: '高中语文必修上%' },
  { key: '必修下', label: '必修下', like: '高中语文必修下%' },
];
export const OTHER_CAT = { key: '其他', label: '名篇 · 习作' };

/** 转义 LIKE 通配符，用户输入里的 % _ \ 都按普通字符匹配 */
function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (m) => '\\' + m);
}

export const onRequestGet: PagesFunction<PostsEnv> = async ({ request, env }) => {
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');

  try {
    if (slug) {
      // 2026-12-15：公开接口不再回传 author_email（审计 L4：避免把管理员邮箱暴露给任何访客）
      const row = await env.DB.prepare(
        `SELECT id, slug, title, excerpt, cover_image, content_html, published_at, updated_at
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

    // 筛选：cat（年级/册次）+ q（标题或摘要包含关键词）
    const catKey = (url.searchParams.get('cat') || '').trim();
    const qRaw = (url.searchParams.get('q') || '').trim().slice(0, 60);

    const filters: string[] = [];
    const filterParams: string[] = [];
    if (catKey) {
      const hit = POST_CATS.find((c) => c.key === catKey);
      if (hit) {
        filters.push('title LIKE ?');
        filterParams.push(hit.like);
      } else if (catKey === OTHER_CAT.key) {
        // 不属于任何册次前缀的文章（名篇解读 / 习作批改等）
        filters.push('NOT (' + POST_CATS.map(() => 'title LIKE ?').join(' OR ') + ')');
        filterParams.push(...POST_CATS.map((c) => c.like));
      }
    }
    if (qRaw) {
      filters.push("(title LIKE ? ESCAPE '\\' OR excerpt LIKE ? ESCAPE '\\')");
      const like = '%' + escapeLike(qRaw) + '%';
      filterParams.push(like, like);
    }

    const whereSql = ['status = ?', ...filters].join(' AND ');
    const baseSql = `SELECT id, slug, title, excerpt, cover_image, published_at, updated_at
       FROM posts WHERE ${whereSql} ORDER BY published_at DESC, updated_at DESC`;

    // 三种情况分开写：
    //   limit 有值        → 常规分页
    //   只有 offset 有值  → SQLite 用 LIMIT -1 表示「不限条数」，只跳过前 offset 条
    //   两个都没有        → 原样全量（保持老调用方行为）
    let res;
    if (limit) {
      res = await env.DB.prepare(baseSql + ' LIMIT ? OFFSET ?')
        .bind('published', ...filterParams, limit, offset)
        .all();
    } else if (offset) {
      res = await env.DB.prepare(baseSql + ' LIMIT -1 OFFSET ?')
        .bind('published', ...filterParams, offset)
        .all();
    } else {
      res = await env.DB.prepare(baseSql).bind('published', ...filterParams).all();
    }

    if (!limit && !offset) return json(res.results || [], 200);

    // 前端要算总页数。总数放在响应头，body 仍是数组——老调用方读法不变。
    // 总数必须跟筛选条件一致，否则筛完以后页码还是全站页数。
    const countRow = await env.DB.prepare(`SELECT COUNT(*) AS c FROM posts WHERE ${whereSql}`)
      .bind('published', ...filterParams)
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

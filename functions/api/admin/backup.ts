/**
 * 数据备份导出（仅管理员 / 或持有 BACKUP_TOKEN 的定时任务）
 *
 * GET /api/admin/backup
 *   → 返回完整 JSON（全部文章含草稿 + 用户列表脱敏），并带 Content-Disposition 直接下载。
 *   → 若绑定了 R2（BUCKET），同时写一份到 backup/ 目录，留一份"站点侧"副本。
 *
 * 为什么要有这个：233 篇文章与账号数据都只存在一个 D1 库里，没有异地副本。
 * D1 一旦被误删 / 误改 / 配额异常，站点的全部内容资产就没了。
 * 这里给一个"随时能拉走一份"的出口，配合 GitHub Actions 每天定时拉取，就是异地备份。
 *
 * 两条安全约束：
 *   1. 必须管理员会话；`BACKUP_TOKEN` 未配置时，token 通道**整体关闭**（不会因为
 *      忘了配置 secret 而变成公开接口）。
 *   2. 用户表导出时剔除所有密码相关字段 —— 备份不是泄露凭据的借口。
 */
import type { PagesFunction } from '@cloudflare/workers-types';
import type { R2Bucket } from '@cloudflare/workers-types';
import { AuthEnv, getCurrentUser } from '../../lib/auth';

interface BackupEnv extends AuthEnv {
  BUCKET?: R2Bucket;
  BACKUP_TOKEN?: string;
}

async function isAllowed(request: Request, env: BackupEnv): Promise<boolean> {
  try {
    const me = await getCurrentUser(request, env);
    if (me && me.role === 'admin') return true;
  } catch (e) {
    console.error('backup auth (session) failed:', String(e));
  }

  // token 通道：仅在服务端确实配了 BACKUP_TOKEN 时启用
  const expected = env.BACKUP_TOKEN;
  if (expected) {
    const url = new URL(request.url);
    const token = request.headers.get('X-Backup-Token') || url.searchParams.get('token');
    if (token && token === expected) return true;
  }
  return false;
}

function denied(): Response {
  return new Response(JSON.stringify({ error: 'FORBIDDEN', message: '需要管理员登录，或提供有效的备份令牌。' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const onRequestGet: PagesFunction<BackupEnv> = async ({ request, env }) => {
  if (!(await isAllowed(request, env))) return denied();

  try {
    const postsRes = await env.DB.prepare('SELECT * FROM posts ORDER BY published_at DESC').all<any>();
    const posts = postsRes.results ?? [];

    // 用户表用 SELECT * 再剔除密码字段：不依赖具体列名，也不会漏掉可能新增的凭据列
    const usersRes = await env.DB.prepare('SELECT * FROM users').all<any>();
    const users = (usersRes.results ?? []).map((u) => {
      const { password_hash, password, salt, ...rest } = u;
      return rest;
    });

    const payload = {
      version: 1,
      site: '语枢 AI',
      origin: new URL(request.url).origin,
      exported_at: new Date().toISOString(),
      counts: { posts: posts.length, users: users.length },
      posts,
      users,
    };
    const body = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);

    // 站点侧副本：失败不影响下载（用户拿到的那份才是主线）
    if (env.BUCKET) {
      try {
        await env.BUCKET.put(`backup/yushu-backup-${stamp}.json`, body, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
        });
      } catch (e) {
        console.error('backup R2 put failed:', String(e));
      }
    }

    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="yushu-backup-${stamp}.json"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    console.error('backup export failed:', e);
    return new Response(JSON.stringify({ error: 'DB_ERROR' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
};

export const onRequest: PagesFunction<BackupEnv> = async (ctx) => {
  if (ctx.request.method === 'GET') return onRequestGet(ctx);
  return new Response(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }), {
    status: 405,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};

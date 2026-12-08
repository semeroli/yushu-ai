// POST /api/auth/login
// 校验凭据，成功后下发 HttpOnly 签名 Cookie。
import type { PagesFunction } from '@cloudflare/workers-types';
import {
  AuthEnv,
  SESSION_TTL_MS,
  verifyPassword,
  signSession,
  sessionCookie,
  jsonWithCookies,
  json,
} from '../../lib/auth';

// 尽力而为的内存登录限流（每个 isolate 独立；平台级限流请在 Cloudflare WAF 另配一层）
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW = 60 * 1000;
const MAX = 10;
const MAP_CAP = 2000;

function clientIP(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

function prune(now: number): void {
  if (attempts.size <= MAP_CAP) return;
  for (const [k, v] of attempts) if (now >= v.resetAt) attempts.delete(k);
}

/** 只统计「失败」：正常登录不该被挤掉；按 IP 与邮箱双维度分别计数 */
function tooMany(key: string, now: number): boolean {
  const s = attempts.get(key);
  if (!s || now >= s.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW });
    return false;
  }
  s.count++;
  return s.count > MAX;
}

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!env.SESSION_SECRET) return json({ error: 'SERVER_CONFIG' }, 500);

  const now = Date.now();
  prune(now);
  const ipKey = 'ip:' + clientIP(request);
  if (tooMany(ipKey, now)) return json({ error: 'RATE_LIMITED' }, 429);

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'INVALID_BODY' }, 400);
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  if (!email || !password) return json({ error: 'MISSING_FIELDS' }, 400);

  const userKey = 'user:' + email;
  if (tooMany(userKey, now)) return json({ error: 'RATE_LIMITED' }, 429);

  const row = await env.DB.prepare(
    'SELECT id, email, role, password_hash FROM users WHERE email = ?'
  )
    .bind(email)
    .first<{ id: string; email: string; role: 'user' | 'admin'; password_hash: string }>();
  if (!row) return json({ error: 'INVALID_CREDENTIALS' }, 401);

  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) return json({ error: 'INVALID_CREDENTIALS' }, 401);

  // 登录成功：清掉这两个维度的计数
  attempts.delete(ipKey);
  attempts.delete(userKey);

  const token = await signSession(
    `${row.id}|${row.role}|${Date.now() + SESSION_TTL_MS}`,
    env.SESSION_SECRET
  );
  return jsonWithCookies(
    { id: row.id, email: row.email, role: row.role },
    200,
    [sessionCookie(token)]
  );
};

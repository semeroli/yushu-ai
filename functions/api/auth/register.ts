// POST /api/auth/register
// 注册新用户。**一律为普通用户**，绝不在此授予管理员角色。
//
// 安全（2026-12-09）：原来「users 表为空 → admin」+「命中 ADMIN_EMAILS 白名单 → admin」
// 让任意访客可以自助拿到管理员会话。现在管理员只能由已有管理员在后台
// /api/auth/users 里改角色，或用 D1 控制台手工指定。
import type { PagesFunction } from '@cloudflare/workers-types';
import {
  AuthEnv,
  SESSION_TTL_MS,
  hashPassword,
  signSession,
  sessionCookie,
  jsonWithCookies,
  json,
} from '../../lib/auth';

// 注册限流（尽力而为的内存版；平台级限流请在 Cloudflare WAF 另配）
const regAttempts = new Map<string, { count: number; resetAt: number }>();
const REG_WINDOW = 60 * 1000;
const REG_MAX = 5;

function regLimited(request: Request): boolean {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '127.0.0.1';
  const now = Date.now();
  if (regAttempts.size > 2000) {
    for (const [k, v] of regAttempts) if (now >= v.resetAt) regAttempts.delete(k);
  }
  const s = regAttempts.get(ip);
  if (!s || now >= s.resetAt) {
    regAttempts.set(ip, { count: 1, resetAt: now + REG_WINDOW });
    return false;
  }
  s.count++;
  return s.count > REG_MAX;
}

export const onRequestPost: PagesFunction<AuthEnv> = async ({ request, env }) => {
  if (!env.SESSION_SECRET) return json({ error: 'SERVER_CONFIG' }, 500);
  if (regLimited(request)) return json({ error: 'RATE_LIMITED' }, 429);

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'INVALID_BODY' }, 400);
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'INVALID_EMAIL' }, 400);
  if (password.length < 10) return json({ error: 'WEAK_PASSWORD', message: '密码至少 10 位' }, 400);

  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first();
  if (exists) return json({ error: 'EMAIL_TAKEN' }, 409);

  const passwordHash = await hashPassword(password);
  const id = toHex(crypto.getRandomValues(new Uint8Array(8)));

  // 绝不在这里提权：所有自助注册都是普通用户
  const role: 'user' | 'admin' = 'user';

  await env.DB.prepare(
    'INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(id, email, passwordHash, role, Date.now())
    .run();

  // 注册成功自动登录
  const token = await signSession(`${id}|${role}|${Date.now() + SESSION_TTL_MS}`, env.SESSION_SECRET);
  return jsonWithCookies({ id, email, role }, 201, [sessionCookie(token)]);
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

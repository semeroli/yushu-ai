/**
 * 安全修复的本地回归验收（不联网、不碰线上数据、不调用任何付费上游）
 *
 * 用 esbuild 现编真实 handler，喂假 DB / 假 env / 桩 fetch，断言：
 *   1. 两个 AI 接口：匿名 401、有效会话能通过鉴权
 *   2. 注册接口：任何情形都只给 user，绝不出现 admin
 *   3. 外链图片：私网 / SVG / 伪装内容 / 内网重定向 全部拒绝，合法 PNG 放行
 *   4. www 中间件：不再开放重定向，HTML 响应带安全头
 */
import * as esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const OUT = path.resolve('_seo_build');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (n, ok, d = '') => {
  results.push({ n, ok });
  console.log(`${ok ? '✔' : '✖'} ${n}${d ? '  → ' + d : ''}`);
};

async function bundle(entry, name) {
  const outfile = path.join(OUT, name + '.mjs');
  await esbuild.build({ entryPoints: [entry], outfile, bundle: true, format: 'esm', platform: 'neutral', logLevel: 'silent' });
  return import('file://' + outfile.replace(/\\/g, '/') + '?t=' + Date.now());
}

const auth = await bundle('functions/lib/auth.ts', 'secfix_auth');
const chat = await bundle('functions/api/chat.ts', 'secfix_chat');
const gen = await bundle('functions/api/[[path]].ts', 'secfix_gen');
const reg = await bundle('functions/api/auth/register.ts', 'secfix_reg');
const img = await bundle('functions/lib/safeImageFetch.ts', 'secfix_img');
const mw = await bundle('functions/_middleware.ts', 'secfix_mw');

const SECRET = 'unit-test-secret';
const fakeDB = {
  prepare(sql) {
    const api = () => ({
      first: async () => {
        if (/FROM users WHERE id/.test(sql)) return { id: 'u1', email: 'teacher@example.com', role: 'user' };
        if (/SELECT id FROM users WHERE email/.test(sql)) return null;
        if (/COUNT\(\*\)/.test(sql)) return { c: 0 };
        return null;
      },
      all: async () => ({ results: [] }),
      run: async () => ({ success: true }),
      bind: () => api(),
    });
    return api();
  },
};

const validToken = await auth.signSession(`u1|user|${Date.now() + 3600000}`, SECRET);

function env(extra = {}) {
  return { DB: fakeDB, SESSION_SECRET: SECRET, ...extra };
}
function post(url, body = '{}', cookie = '') {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body,
  });
}

// ---------------------------------------------------------------- 1. AI 接口鉴权
for (const [name, mod] of [['/api/chat', chat], ['/api/generate', gen]]) {
  const anon = await mod.onRequestPost({ request: post('https://aiyushu.de5.net' + name), env: env() });
  const anonBody = await anon.text();
  check(`${name} 匿名请求返回 401`, anon.status === 401, `${anon.status} ${anonBody.slice(0, 60)}`);

  const logged = await mod.onRequestPost({
    request: post('https://aiyushu.de5.net' + name, '{}', 'ys_session=' + validToken),
    env: env(),
  });
  const loggedBody = await logged.text();
  // 通过鉴权后应走到「缺 API Key」或「缺参数」，绝不是 401
  check(
    `${name} 登录用户能通过鉴权`,
    logged.status !== 401,
    `${logged.status} ${loggedBody.slice(0, 70)}`,
  );
}

// ---------------------------------------------------------------- 2. 注册不再提权
{
  const cases = [
    ['users 表为空', 'stranger@example.com'],
    ['旧白名单邮箱', 'lablabe@126.com'],
    ['普通邮箱', 'normal@example.com'],
  ];
  for (const [label, email] of cases) {
    const r = await reg.onRequestPost({
      request: post('https://aiyushu.de5.net/api/auth/register', JSON.stringify({ email, password: 'password123' })),
      env: env({ ADMIN_EMAILS: 'lablabe@126.com' }),
    });
    const b = await r.text();
    const role = (b.match(/"role":"([^"]+)"/) || [])[1] || '?';
    check(`注册【${label}】不给 admin`, r.status === 201 && role === 'user', `${r.status} role=${role}`);
  }
  const weak = await reg.onRequestPost({
    request: post('https://aiyushu.de5.net/api/auth/register', JSON.stringify({ email: 'weak@example.com', password: '12345678' })),
    env: env(),
  });
  check('密码少于 10 位被拒', weak.status === 400, String(weak.status));
}

// ---------------------------------------------------------------- 3. 外链图片安全
{
  const realFetch = globalThis.fetch;
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82]);
  const cases = [
    ['环回地址 127.0.0.1', 'http://127.0.0.1/admin', null],
    ['云元数据 169.254.169.254', 'http://169.254.169.254/latest/meta-data/', null],
    ['内网 192.168.1.1', 'http://192.168.1.1/pic.png', null],
    ['localhost', 'http://localhost/x.png', null],
    ['内网短名', 'http://intranet/x.png', null],
    ['非 http 协议', 'file:///etc/passwd', null],
    ['SVG 存储型 XSS', 'https://cdn.example.com/a.svg', 'image/svg+xml'],
    ['伪装成 PNG 的 HTML（SSRF 回显）', 'https://cdn.example.com/meta.json', 'text/html'],
    ['302 跳到内网', 'https://cdn.example.com/redir', 'REDIRECT_INTERNAL'],
    ['合法 PNG', 'https://cdn.example.com/ok.png', 'image/png'],
  ];
  for (const [label, url, mode] of cases) {
    globalThis.fetch = async () => {
      if (mode === 'REDIRECT_INTERNAL') {
        return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/' } });
      }
      if (mode === null) throw new Error('不应发起请求'); // 主机校验应在 fetch 之前就拒绝
      const body = mode === 'image/png' ? PNG : new TextEncoder().encode('<html>secret metadata</html>');
      return new Response(body, { status: 200, headers: { 'content-type': mode } });
    };
    let got = null;
    try { got = await img.fetchImageSafely(url); } catch { got = null; }
    const shouldPass = mode === 'image/png';
    check(
      `外链图片【${label}】${shouldPass ? '放行' : '拒绝'}`,
      shouldPass ? !!got : got === null,
      got ? 'accepted' : 'rejected',
    );
  }

  // 302 跳到合法图片：允许（逐跳复核）
  let hop = 0;
  globalThis.fetch = async () => {
    hop++;
    if (hop === 1) return new Response(null, { status: 302, headers: { location: 'https://cdn.example.com/ok.png' } });
    return new Response(PNG, { status: 200, headers: { 'content-type': 'image/png' } });
  };
  const okHop = await img.fetchImageSafely('https://cdn.example.com/start');
  check('合法重定向可逐跳复核后放行', !!okHop);
  globalThis.fetch = realFetch;
}

// ---------------------------------------------------------------- 4. 中间件
{
  const call = (url, nextBody = 'NEXT', ct = 'text/plain') =>
    mw.onRequest({
      request: new Request(url),
      env: {},
      params: {},
      next: async () => new Response(nextBody, { status: 200, headers: { 'content-type': ct } }),
    });

  const normal = await call('https://www.aiyushu.de5.net/blog');
  check('正常 www 仍 301 到主域名', normal.status === 301 && normal.headers.get('location') === 'https://aiyushu.de5.net/blog');

  const evil = await call('https://www.aiyushu.de5.net//evil.example/phish');
  check('开放重定向已被挡（不再跳外部域）', evil.status === 200 && !/evil\.example/.test(evil.headers.get('location') || ''), String(evil.status));

  const html = await call('https://aiyushu.de5.net/', '<html>ok</html>', 'text/html');
  check('HTML 补 HSTS', !!html.headers.get('strict-transport-security'));
  check('HTML 补 X-Frame-Options', html.headers.get('x-frame-options') === 'DENY');
  check('HTML 补 Referrer-Policy', !!html.headers.get('referrer-policy'));
  check('HTML 正文未被破坏', (await html.text()) === '<html>ok</html>');

  const jsonRes = await call('https://aiyushu.de5.net/api/posts', '{}', 'application/json');
  check('JSON 响应不被包装', !jsonRes.headers.get('x-frame-options'));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log('失败项：' + failed.map((f) => f.n).join(' / '));
  process.exit(1);
}

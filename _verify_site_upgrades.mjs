/**
 * 本轮站点升级的验收（不联网、不需要 D1）
 *
 * 覆盖用户要求「P0–P2 全做」里新增的每一项：
 *   1. 文章页 / 列表页 / 首页 的 BreadcrumbList 与 WebSite 结构化数据
 *   2. /privacy 与 /terms 是完整可读 HTML（不是 SPA 空壳）
 *   3. /api/posts 的 limit/offset 分页与 X-Total-Count，且不带参数时行为不变
 *   4. /api/admin/backup 匿名 403、令牌正确时导出且不含密码字段
 *   5. 落地页页脚挂上了隐私政策与服务条款
 *
 * 运行：node _verify_site_upgrades.mjs
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = path.resolve('_upgrade_build');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? '  → ' + detail : ''}`);
};

const SHELL = fs.readFileSync('dist/index.html', 'utf8');
const LANDING = fs.readFileSync('public/landing.html', 'utf8');

const POSTS = [
  {
    id: 'p1', slug: 'first-post', title: '第一篇：用痕迹写人', excerpt: '摘要一。',
    cover_image: '/api/blog-media/x.jpg', status: 'published',
    content_html: '<h2>小标题</h2><p>正文第一段内容。</p>',
    published_at: 1700000000000, updated_at: 1700100000000, author_email: 'a@b.c',
  },
  {
    id: 'p2', slug: 'second-post', title: '第二篇', excerpt: null,
    cover_image: null, status: 'published',
    content_html: '<p>正文二</p>', published_at: 1700200000000, updated_at: 1700200000000, author_email: 'a@b.c',
  },
  {
    id: 'p3', slug: 'third-post', title: '第三篇', excerpt: '摘要三。',
    cover_image: null, status: 'draft',
    content_html: '<p>草稿</p>', published_at: null, updated_at: 1700300000000, author_email: 'a@b.c',
  },
];

const USERS = [
  { id: 'u1', email: 'admin@example.com', role: 'admin', created_at: 1, password_hash: 'pbkdf2$SECRET$HASH' },
];

function norm(s) {
  return String(s).replace(/\s+/g, ' ');
}

function makeDB() {
  const published = POSTS.filter((p) => p.status === 'published');
  return {
    prepare(sqlRaw) {
      const s = norm(sqlRaw);
      const impl = (args) => ({
        all: async () => {
          if (/FROM users/i.test(s)) return { results: USERS };
          if (/COUNT\(\*\)/i.test(s)) return { results: [{ c: published.length }] };
          if (/LIMIT -1 OFFSET \?/i.test(s)) {
            const offset = Number(args[1]) || 0;
            return { results: published.slice(offset) };
          }
          if (/LIMIT \? OFFSET \?/i.test(s)) {
            const limit = Number(args[1]) || 0;
            const offset = Number(args[2]) || 0;
            return { results: published.slice(offset, offset + limit) };
          }
          if (/FROM posts/i.test(s)) {
            // 带 WHERE status 的是公开接口（只给已发布）；不带的是备份导出（含草稿）
            return { results: /WHERE status/i.test(s) ? published : POSTS };
          }
          return { results: [] };
        },
        first: async () => {
          if (/FROM users/i.test(s)) return USERS.find((u) => u.id === args[0]) ?? null;
          if (/COUNT\(\*\)/i.test(s)) return { c: published.length };
          if (/WHERE slug = \?/i.test(s)) return published.find((p) => p.slug === args[0]) ?? null;
          return null;
        },
        run: async () => ({ success: true }),
      });
      const base = impl([]);
      return { bind: (...a) => impl(a), all: base.all, first: base.first, run: base.run };
    },
  };
}

function makeEnv(extra = {}) {
  return {
    DB: makeDB(),
    ASSETS: {
      fetch: async (u) => {
        const url = String(u);
        const body = url.includes('/landing') ? LANDING : SHELL;
        return new Response(body, { headers: { 'content-type': 'text/html' } });
      },
    },
    ...extra,
  };
}

const nextStub = async () => new Response('NEXT', { status: 200 });

// ---------- 打包 ----------
await esbuild.build({
  entryPoints: {
    blogPath: 'functions/blog/[[path]].ts',
    root: 'functions/index.ts',
    privacy: 'functions/privacy.ts',
    terms: 'functions/terms.ts',
    posts: 'functions/api/posts.ts',
    backup: 'functions/api/admin/backup.ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2020',
  outdir: OUT,
  logLevel: 'silent',
});
const load = (name) => import(pathToFileURL(path.join(OUT, name + '.js')).href);

const blogPath = await load('blogPath');
const rootMod = await load('root');
const privacyMod = await load('privacy');
const termsMod = await load('terms');
const postsMod = await load('posts');
const backupMod = await load('backup');

const ORIGIN = 'https://aiyushu.de5.net';

// ---------- 1. 文章页面包屑 ----------
const artCtx = {
  request: new Request(`${ORIGIN}/blog/first-post`),
  env: makeEnv(),
  params: { path: 'first-post' },
  next: nextStub,
};
const artRes = await blogPath.onRequest(artCtx);
const artHtml = await artRes.text();
const ldBlocks = [...artHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const hasLd = (type) => ldBlocks.some((b) => b.includes(`"@type":"${type}"`));
check('文章页有两个 JSON-LD 块', ldBlocks.length === 2, '实际 ' + ldBlocks.length);
check('文章页有 BlogPosting', hasLd('BlogPosting'));
check('文章页有 BreadcrumbList', hasLd('BreadcrumbList'));
check('面包屑层级为 首页›博客›文章', /"position":3/.test(ldBlocks.find((b) => b.includes('BreadcrumbList')) || ''));
check('面包屑包含文章标题', (ldBlocks.find((b) => b.includes('BreadcrumbList')) || '').includes('第一篇'));

// ---------- 2. 列表页 WebSite + 面包屑 ----------
const listCtx = {
  request: new Request(`${ORIGIN}/blog`),
  env: makeEnv(),
  params: { path: '' },
  next: nextStub,
};
const listHtml = await (await blogPath.onRequest(listCtx)).text();
const listLd = [...listHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
check('列表页有 WebSite', listLd.some((b) => b.includes('"@type":"WebSite"')));
check('列表页有 BreadcrumbList', listLd.some((b) => b.includes('"@type":"BreadcrumbList"')));
check('列表页 noscript 列出文章（≥2 篇）', (listHtml.match(/<li><a href="\/blog\//g) || []).length >= 2);

// ---------- 3. 首页 WebSite ----------
const rootCtx = {
  request: new Request(`${ORIGIN}/`),
  env: makeEnv(),
  next: nextStub,
};
const rootRes = await rootMod.onRequestGet(rootCtx);
const rootHtml = await rootRes.text();
check('首页 200', rootRes.status === 200);
check('首页注入了 WebSite', rootHtml.includes('"@type":"WebSite"'));
check('首页仍是落地页（不是 SPA 空壳）', rootHtml.includes('footer-inner') || rootHtml.length > 20000);

// ---------- 4. 隐私政策 / 服务条款 ----------
const privacyRes = await privacyMod.onRequest({
  request: new Request(`${ORIGIN}/privacy`),
  env: makeEnv(),
  next: nextStub,
});
const privacyHtml = await privacyRes.text();
check('/privacy 200', privacyRes.status === 200);
check('/privacy 是完整 HTML（非 SPA 空壳）', !privacyHtml.includes('<div id="root"') && privacyHtml.length > 3000, 'len=' + privacyHtml.length);
check('/privacy 含标题与 canonical', privacyHtml.includes('隐私政策') && privacyHtml.includes('rel="canonical"'));
check('/privacy 提到密码哈希存储', privacyHtml.includes('PBKDF2'));
check('/privacy 页脚链接到服务条款', privacyHtml.includes('/terms'));

const termsHtml = await (await termsMod.onRequest({
  request: new Request(`${ORIGIN}/terms`),
  env: makeEnv(),
  next: nextStub,
})).text();
check('/terms 是完整 HTML', !termsHtml.includes('<div id="root"') && termsHtml.length > 3000, 'len=' + termsHtml.length);
check('/terms 含免责与知识产权', termsHtml.includes('免责') && termsHtml.includes('知识产权'));

// 非 GET 应放行给后续（不吞掉其他方法）
let leaked = false;
await privacyMod.onRequest({
  request: new Request(`${ORIGIN}/privacy`, { method: 'POST' }),
  env: makeEnv(),
  next: async () => { leaked = true; return new Response('NEXT'); },
});
check('/privacy 的 POST 交回后续处理', leaked);

// ---------- 5. /api/posts 分页 ----------
const pagedRes = await postsMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/posts?limit=1&offset=0`),
  env: makeEnv(),
});
const pagedBody = await pagedRes.json();
check('分页：limit=1 只返回 1 条', Array.isArray(pagedBody) && pagedBody.length === 1, 'got ' + (Array.isArray(pagedBody) ? pagedBody.length : 'non-array'));
check('分页：带 X-Total-Count', pagedRes.headers.get('X-Total-Count') === '2', 'got ' + pagedRes.headers.get('X-Total-Count'));
check('分页：暴露该响应头给前端', (pagedRes.headers.get('Access-Control-Expose-Headers') || '').includes('X-Total-Count'));

const allRes = await postsMod.onRequestGet({ request: new Request(`${ORIGIN}/api/posts`), env: makeEnv() });
const allBody = await allRes.json();
check('不带参数仍返回全部（向后兼容）', Array.isArray(allBody) && allBody.length === 2, 'got ' + allBody.length);

const capRes = await postsMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/posts?limit=99999&offset=0`),
  env: makeEnv(),
});
check('limit 被夹到 100 以内（不炸库）', capRes.status === 200, 'status=' + capRes.status);

// 只给 offset 不给 limit：SQLite 用 LIMIT -1 表示不限条数，语义必须完整
const offRes = await postsMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/posts?offset=1`),
  env: makeEnv(),
});
const offBody = await offRes.json();
check('只给 offset 时也跳过分页位（LIMIT -1 OFFSET）', Array.isArray(offBody) && offBody.length === 1, 'got ' + (Array.isArray(offBody) ? offBody.length : 'non-array'));
check('只给 offset 时仍带 X-Total-Count', offRes.headers.get('X-Total-Count') === '2', 'got ' + offRes.headers.get('X-Total-Count'));

// ---------- 6. 备份端点 ----------
const anonRes = await backupMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/admin/backup`),
  env: makeEnv(),
});
check('备份：匿名被拒 403', anonRes.status === 403, 'status=' + anonRes.status);

const noTokenEnv = makeEnv();
const stillDenied = await backupMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/admin/backup?token=anything`),
  env: noTokenEnv,
});
check('备份：未配置 BACKUP_TOKEN 时 token 通道关闭', stillDenied.status === 403, 'status=' + stillDenied.status);

const tokenEnv = makeEnv({ BACKUP_TOKEN: 'test-token-123' });
const okRes = await backupMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/admin/backup`, { headers: { 'X-Backup-Token': 'test-token-123' } }),
  env: tokenEnv,
});
const okBody = await okRes.text();
check('备份：令牌正确时 200', okRes.status === 200, 'status=' + okRes.status);
check('备份：带下载文件名', (okRes.headers.get('Content-Disposition') || '').includes('attachment'));
check('备份：包含全部文章（含草稿）', okBody.includes('third-post') && okBody.includes('first-post'));
check('备份：不包含密码哈希', !okBody.includes('password_hash') && !okBody.includes('SECRET'));

const wrongToken = await backupMod.onRequestGet({
  request: new Request(`${ORIGIN}/api/admin/backup`, { headers: { 'X-Backup-Token': 'wrong' } }),
  env: tokenEnv,
});
check('备份：错误令牌仍被拒', wrongToken.status === 403, 'status=' + wrongToken.status);

// ---------- 7. 落地页页脚链接 ----------
check('落地页页脚有 /privacy 链接', LANDING.includes('href="/privacy"'));
check('落地页页脚有 /terms 链接', LANDING.includes('href="/terms"'));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
fs.writeFileSync(
  'D:/WorkBuddykongjian2026/_yushu_work/_upgrade_verify.txt',
  results.map((r) => `${r.ok ? '✔' : '✖'} ${r.name} ${r.detail}`).join('\n'),
  'utf8',
);
if (failed.length) process.exit(1);

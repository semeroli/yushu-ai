/**
 * 博客 SEO 服务端函数验收（不联网、不需要 D1）
 *
 * 用 esbuild 现编 functions/ 里真实的三份代码，喂假 ASSETS（返回 dist 的 index.html）
 * 与假 DB（固定几行数据），直接调 handler 看返回的 HTML/XML。
 *
 * 为什么不能只跑 tsc：类型对不代表注入对 —— 标题替换、转义、状态码、
 * noscript 兜底这些都得看真实输出。
 *
 * 运行：node _verify_blog_seo.mjs
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('_seo_build');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? '  → ' + detail : ''}`);
}

// 用构建产物里的真实外壳，避免自己拼一个理想 HTML 自欺欺人
const SHELL = fs.readFileSync('dist/index.html', 'utf8');

const ROWS = [
  {
    slug: 'first-post',
    title: '第一篇：用痕迹写人',
    excerpt: '摘要写在这里。',
    cover_image: '/api/blog-media/x.jpg',
    content_html: '<h2>正文标题</h2><p>这是正文第一段，用来验证摘要抓取。</p>',
    published_at: 1700000000000,
    updated_at: 1700100000000,
  },
  {
    slug: 'evil',
    title: '第二篇 <script>alert(1)</script>',
    excerpt: null,
    cover_image: null,
    content_html: '<p>正文二</p>',
    published_at: 1700200000000,
    updated_at: 1700200000000,
  },
];

function makeDB(rows, mode = 'ok') {
  return {
    prepare(sql) {
      const run = async (args) => {
        if (mode === 'boom') throw new Error('D1_ERROR: no such table: posts');
        const isSingle = /WHERE\s+slug\s*=\s*\?/i.test(sql);
        if (isSingle) return rows.find((r) => r.slug === args[0]) ?? null;
        return null;
      };
      const api = (args) => ({
        first: async () => run(args),
        all: async () => {
          if (mode === 'boom') throw new Error('D1_ERROR: no such table: posts');
          return { results: rows };
        },
        run: async () => ({ success: true }),
      });
      const base = api([]);
      return { bind: (...a) => api(a), first: base.first, all: base.all, run: base.run };
    },
  };
}

function makeEnv(rows, mode) {
  return {
    ASSETS: {
      fetch: async () => new Response(SHELL, { headers: { 'content-type': 'text/html' } }),
    },
    DB: makeDB(rows, mode),
  };
}

const call = (handler, url, { rows = ROWS, mode = 'ok', params = {} } = {}) =>
  handler({
    request: new Request(url, { method: 'GET' }),
    env: makeEnv(rows, mode),
    params,
    next: async () => new Response('SPA_FALLBACK', { status: 200 }),
  });

async function bundle(entry, name) {
  const outfile = path.join(OUT, name + '.mjs');
  await esbuild.build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    logLevel: 'silent',
  });
  return import('file://' + outfile.replace(/\\/g, '/') + '?t=' + Date.now());
}

const post = await bundle('functions/blog/[[path]].ts', 'post');
const listLib = await bundle('functions/lib/blogList.ts', 'list');
const sitemap = await bundle('functions/sitemap.xml.ts', 'sitemap');

// ---------------------------------------------------------------- 文章页
{
  const res = await call(post.onRequest, 'https://aiyushu.de5.net/blog/first-post', {
    params: { path: 'first-post' },
  });
  const html = await res.text();
  check('文章页状态码 200', res.status === 200, String(res.status));
  check('标题已替换', html.includes('<title>第一篇：用痕迹写人 | 语枢 AI</title>'));
  check('描述取摘要', html.includes('content="摘要写在这里。"'));
  check('canonical 指向真地址', html.includes('<link rel="canonical" href="https://aiyushu.de5.net/blog/first-post" />'));
  check('og:type=article', html.includes('property="og:type" content="article"'));
  check('JSON-LD BlogPosting', html.includes('"@type":"BlogPosting"'));
  check('JSON-LD 不含作者邮箱', !html.includes('lablabe@'));
  check('noscript 带正文', html.includes('这是正文第一段'));
  check('旧标题已消失', !html.includes('让每一堂语文课充满智慧</title>'));
  check('页面里仍有 root 挂载点', html.includes('<div id="root"'));
}

// ---------------------------------------------------------------- 路径数组（多段）
{
  const res = await call(post.onRequest, 'https://aiyushu.de5.net/blog/evil', {
    params: { path: ['evil'] },
  });
  const html = await res.text();
  check('多段 params 也能取到文章', res.status === 200 && html.includes('第二篇'));
  check(
    '标题里的尖括号被转义',
    html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'),
    html.includes('<script>alert(1)</script>') ? '出现了未转义的 script！' : '',
  );
  check('页面里没有注入的可执行 script', !html.includes('<script>alert(1)</script>'));
}

// ---------------------------------------------------------------- 404
{
  const res = await call(post.onRequest, 'https://aiyushu.de5.net/blog/nope', {
    params: { path: 'nope' },
  });
  const html = await res.text();
  check('不存在的文章返回 404', res.status === 404, String(res.status));
  check('404 带 noindex', html.includes('content="noindex,follow"'));
  check('404 不含文章结构化数据', !html.includes('BlogPosting'));
  check('404 不落到 SPA 兜底', !html.includes('SPA_FALLBACK'));
}

// ---------------------------------------------------------------- 数据库故障
{
  const res = await call(post.onRequest, 'https://aiyushu.de5.net/blog/first-post', {
    mode: 'boom',
    params: { path: 'first-post' },
  });
  const html = await res.text();
  check('查库报错时返回 200（不把已收录文章打成 404）', res.status === 200, String(res.status));
  check('查库报错时不带 noindex', !html.includes('noindex'));
}

// ---------------------------------------------------------------- 列表页
// 这一段是补上一个漏掉的检查：以前只单独调 functions/blog.ts 就宣布"列表页通过"，
// 从没验过「/blog 这条请求到底落在哪个文件」。线上实测 /blog 落到了文章页那份，
// 空 slug 被当成"找不到文章"返回 404 —— 单测全绿、线上是死链。
{
  const variants = [
    ['params 为空', {}],
    ['path 是空数组', { path: [] }],
    ['path 是空字符串', { path: '' }],
  ];
  for (const [label, params] of variants) {
    const res = await call(post.onRequest, 'https://aiyushu.de5.net/blog', { params });
    const html = await res.text();
    check(`/blog 走文章页函数仍是 200（${label}）`, res.status === 200, String(res.status));
    check(
      `/blog 渲染成列表页标题（${label}）`,
      html.includes('<title>博客 · 教学札记 | 语枢 AI</title>'),
      (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '',
    );
    check(`/blog 不是"找不到文章"（${label}）`, !html.includes('找不到这篇文章'));
    check(`/blog 不带 noindex（${label}）`, !html.includes('noindex'));
    check(`/blog 的 noscript 列出文章链接（${label}）`, html.includes('href="/blog/first-post"'));
    check(
      `/blog 的 canonical 指向 /blog（${label}）`,
      html.includes('rel="canonical" href="https://aiyushu.de5.net/blog"'),
    );
  }

  // 带尾斜杠也应是列表页，不是 404
  const slash = await call(post.onRequest, 'https://aiyushu.de5.net/blog/', { params: { path: [''] } });
  check('/blog/ 也渲染列表页', slash.status === 200 && (await slash.text()).includes('博客 · 教学札记 | 语枢 AI'));

  // 直接调渲染函数：查库报错时仍出页面（只是少了文章清单）
  const okList = await listLib.renderListPage(makeEnv(ROWS, 'ok'), 'https://aiyushu.de5.net');
  const okHtml = await okList.text();
  check('renderListPage 返回 200', okList.status === 200, String(okList.status));
  check('renderListPage 标题正确', okHtml.includes('<title>博客 · 教学札记 | 语枢 AI</title>'));

  const boomList = await listLib.renderListPage(makeEnv(ROWS, 'boom'), 'https://aiyushu.de5.net');
  const boomHtml = await boomList.text();
  check('查库报错时列表页仍是 200', boomList.status === 200, String(boomList.status));
  check('查库报错时列表页标题仍在', boomHtml.includes('博客 · 教学札记 | 语枢 AI'));

  // 外壳取不到 → 返回 null（调用方 next() 交给 SPA）
  const noShell = await listLib.renderListPage(
    { ASSETS: { fetch: async () => new Response('nope', { status: 500 }) }, DB: makeDB(ROWS) },
    'https://aiyushu.de5.net',
  );
  check('外壳取不到时 renderListPage 返回 null', noShell === null);

  // 防回归：再出现 functions/blog.ts 就会和通配路由抢 /blog
  check('仓库里没有会抢 /blog 的 functions/blog.ts', !fs.existsSync('functions/blog.ts'));
}

// ---------------------------------------------------------------- sitemap
{
  const res = await call(sitemap.onRequest, 'https://aiyushu.de5.net/sitemap.xml');
  const xml = await res.text();
  check('sitemap 200', res.status === 200);
  check('sitemap 是 XML', (res.headers.get('content-type') || '').includes('xml'));
  check('域名正确（不是 yushuai）', xml.includes('https://aiyushu.de5.net/') && !xml.includes('yushuai.de5.net'));
  check('包含首页', xml.includes('<loc>https://aiyushu.de5.net/</loc>'));
  check('包含列表页', xml.includes('<loc>https://aiyushu.de5.net/blog</loc>'));
  check('包含每篇文章', xml.includes('<loc>https://aiyushu.de5.net/blog/first-post</loc>'));
  const locs = (xml.match(/<loc>/g) || []).length;
  check('URL 条数 = 2 固定 + N 篇文章', locs === ROWS.length + 2, String(locs));
}

// ---------------------------------------------------------------- 外壳取不到
{
  const handler = post.onRequest;
  const res = await handler({
    request: new Request('https://aiyushu.de5.net/blog/x'),
    env: { ASSETS: { fetch: async () => new Response('nope', { status: 500 }) }, DB: makeDB(ROWS) },
    params: { path: 'x' },
    next: async () => new Response('SPA_FALLBACK', { status: 200 }),
  });
  const body = await res.text();
  check('外壳取不到时退回 SPA 兜底（不 500）', body === 'SPA_FALLBACK', String(res.status));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log('失败项：\n' + failed.map((f) => '  ✖ ' + f.name + (f.detail ? ' → ' + f.detail : '')).join('\n'));
  process.exit(1);
}

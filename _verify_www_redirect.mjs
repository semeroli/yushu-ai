/**
 * www 跳转中间件的本地验收（不联网）
 * 中间件跑在**所有**请求前面，写错一个字符就是整站故障，所以先本地验证再推。
 */
import * as esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const OUT = path.resolve('_seo_build');
fs.mkdirSync(OUT, { recursive: true });
const outfile = path.join(OUT, 'mw.mjs');
await esbuild.build({
  entryPoints: ['functions/_middleware.ts'],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  logLevel: 'silent',
});
const mw = await import('file://' + outfile.replace(/\\/g, '/') + '?t=' + Date.now());

const results = [];
const check = (n, ok, d = '') => {
  results.push({ n, ok });
  console.log(`${ok ? '✔' : '✖'} ${n}${d ? '  → ' + d : ''}`);
};

const call = (url, method = 'GET') =>
  mw.onRequest({
    request: new Request(url, { method }),
    env: {},
    next: async () => new Response('NEXT_CALLED', { status: 200 }),
  });

// 1. www 首页 → 301 到主域名
{
  const res = await call('https://www.aiyushu.de5.net/');
  check('www 首页 301', res.status === 301, String(res.status));
  check(
    'www 首页 Location 正确',
    res.headers.get('location') === 'https://aiyushu.de5.net/',
    res.headers.get('location') || '',
  );
}

// 2. www 深层路径 + 查询串 → 原样保留
{
  const res = await call('https://www.aiyushu.de5.net/blog/abc-def?from=wechat&x=1');
  check(
    'www 带路径与查询串 301 到同路径',
    res.status === 301 &&
      res.headers.get('location') === 'https://aiyushu.de5.net/blog/abc-def?from=wechat&x=1',
    res.headers.get('location') || '',
  );
}

// 3. 中文 slug 的编码不能被二次编码
{
  const res = await call(
    'https://www.aiyushu.de5.net/blog/%E8%AF%AD%E8%A8%80%E8%A6%81%E8%BF%9E%E8%B4%AF',
  );
  check(
    '中文路径的百分号编码保持原样',
    res.headers.get('location') ===
      'https://aiyushu.de5.net/blog/%E8%AF%AD%E8%A8%80%E8%A6%81%E8%BF%9E%E8%B4%AF',
    res.headers.get('location') || '',
  );
}

// 4. 主域名：一概不管，交给后面的路由
{
  for (const p of ['/', '/blog', '/blog/some-slug', '/app', '/admin', '/sitemap.xml', '/robots.txt']) {
    const res = await call('https://aiyushu.de5.net' + p);
    check(`主域名 ${p} 不跳转`, res.status === 200 && (await res.text()) === 'NEXT_CALLED');
  }
}

// 5. API 不能被跳转（含 POST）
{
  const res = await call('https://aiyushu.de5.net/api/posts', 'POST');
  check('主域名 /api POST 不跳转', res.status === 200 && (await res.text()) === 'NEXT_CALLED');
  const w = await call('https://www.aiyushu.de5.net/api/posts', 'POST');
  check('www /api POST 也 301 到主域名', w.status === 301);
}

// 6. 其它子域名 / 本地预览不能误伤
{
  for (const h of ['https://yuzhibi.de5.net/x', 'http://localhost:8788/blog']) {
    const res = await call(h);
    check(`${new URL(h).host} 不跳转`, res.status === 200);
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log('失败项：' + failed.map((f) => f.n).join(' / '));
  process.exit(1);
}

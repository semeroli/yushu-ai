/**
 * IndexNow 的本地验收（不联网）
 *
 * 重点验三件容易出错的事：
 *   1. 密钥文件与代码里的 key **逐字符一致**（不一致 → 上游 403，且线上很难查）
 *   2. 请求体字段名与语义对（host / key / keyLocation / urlList；keyLocation 必须是绝对地址）
 *   3. 任何失败都返回 false、不抛错（发文主流程不能被通知搜索引擎拖挂）
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('_seo_build');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (n, ok, d = '') => {
  results.push({ n, ok });
  console.log(`${ok ? '✔' : '✖'} ${n}${d ? '  → ' + d : ''}`);
};

// ---------- 1. 密钥一致性 ----------
const src = fs.readFileSync('functions/lib/indexnow.ts', 'utf8');
const keyInCode = (src.match(/INDEXNOW_KEY\s*=\s*'([^']+)'/) || [])[1] || '';
check('代码里有 32 位十六进制 key', /^[0-9a-f]{32}$/.test(keyInCode), keyInCode);
const keyFile = `public/${keyInCode}.txt`;
check('密钥文件存在', fs.existsSync(keyFile), keyFile);
if (fs.existsSync(keyFile)) {
  const content = fs.readFileSync(keyFile, 'utf8');
  check('密钥文件内容与代码一致', content === keyInCode, JSON.stringify(content.slice(0, 10)));
  check('密钥文件没有多余换行/空格', content.trim() === content, JSON.stringify(content.slice(-3)));
}

// ---------- 2. 请求体 ----------
const outfile = path.join(OUT, 'indexnow.mjs');
await esbuild.build({
  entryPoints: ['functions/lib/indexnow.ts'],
  outfile,
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  logLevel: 'silent',
});
const mod = await import('file://' + outfile.replace(/\\/g, '/') + '?t=' + Date.now());

const realFetch = globalThis.fetch;
let captured = null;
globalThis.fetch = async (url, init) => {
  captured = { url, init, body: JSON.parse(init.body) };
  return new Response('', { status: 200 });
};

await mod.pingIndexNow('https://aiyushu.de5.net', [
  'https://aiyushu.de5.net/blog/a',
  'https://aiyushu.de5.net/blog/a',
  'https://aiyushu.de5.net/blog/b',
]);

check('打到 api.indexnow.org', captured?.url === 'https://api.indexnow.org/indexnow', captured?.url || '');
check('用 POST', captured?.init?.method === 'POST');
check('Content-Type 正确', /application\/json/.test(captured?.init?.headers?.['Content-Type'] || ''));
check('host 不带协议', captured?.body?.host === 'aiyushu.de5.net', captured?.body?.host || '');
check('key 与文件一致', captured?.body?.key === keyInCode);
check(
  'keyLocation 是绝对地址',
  captured?.body?.keyLocation === `https://aiyushu.de5.net/${keyInCode}.txt`,
  captured?.body?.keyLocation || '',
);
check('urlList 去重后 2 条', captured?.body?.urlList?.length === 2, String(captured?.body?.urlList?.length));

// 上限 10000
const many = Array.from({ length: 12000 }, (_, i) => `https://aiyushu.de5.net/blog/p${i}`);
await mod.pingIndexNow('https://aiyushu.de5.net', many);
check('超过 10000 条时截断', captured?.body?.urlList?.length === 10000, String(captured?.body?.urlList?.length));

// 空列表不请求
captured = null;
const emptyRes = await mod.pingIndexNow('https://aiyushu.de5.net', []);
check('空列表不发请求', captured === null && emptyRes === false);

// ---------- 3. 失败不抛错 ----------
globalThis.fetch = async () => new Response('forbidden', { status: 403 });
let threw = false;
let r1 = null;
try {
  r1 = await mod.pingIndexNow('https://aiyushu.de5.net', ['https://aiyushu.de5.net/blog/a']);
} catch {
  threw = true;
}
check('上游 403 时返回 false 且不抛错', !threw && r1 === false);

globalThis.fetch = async () => {
  throw new Error('ECONNRESET');
};
let threw2 = false;
let r2 = null;
try {
  r2 = await mod.pingIndexNow('https://aiyushu.de5.net', ['https://aiyushu.de5.net/blog/a']);
} catch {
  threw2 = true;
}
check('网络异常时返回 false 且不抛错', !threw2 && r2 === false);
globalThis.fetch = realFetch;

// ---------- 4. 发文接口是否真的挂上了 ----------
const adminSrc = fs.readFileSync('functions/api/admin/posts.ts', 'utf8');
check('后台发文接口引入了 pingIndexNow', adminSrc.includes("from '../../lib/indexnow'"));
const calls = (adminSrc.match(/notifySearchEngines\(context, request, slug\)/g) || []).length;
check('新建与更新两条路径都通知了', calls === 2, `${calls} 处`);
check('用 waitUntil 不阻塞响应', adminSrc.includes('context.waitUntil(pingIndexNow('));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
if (failed.length) {
  console.log('失败项：' + failed.map((f) => f.n).join(' / '));
  process.exit(1);
}

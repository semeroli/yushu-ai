/**
 * 2026-12-15「顺手发现的产品问题」修复验收（本地，不联网、不写数据）
 *
 * 检查对象是真实构建产物 dist/ 与真实函数源码：
 *   1. 站内联系方式统一为 lablabe@126.com，不再出现 lablab@qq.com
 *   2. 注册密码门槛统一 10 位：前端校验/placeholder/服务端 message；登录不再被 8 位校验误伤
 *   3. 页脚：隐私政策/服务条款指向 /privacy /terms（data-native 整页跳转），不再有 href="#" 死链
 *   4. 导航不再有 无落点的「方案定价 #pricing」
 *   5. 不实文案已去掉：一键导出多种格式 / 教学成果评估 / 编辑、保存、导出 / 500+ 教育机构信赖之选
 *   6. /api/posts?slug= 不再回传 author_email
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? '  → ' + detail : ''}`);
};

const DIST = 'dist';
const shell = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const src = (shell.match(/<script[^>]+src="(\/assets\/index-[^"]+\.js)"/) || [])[1];
const js = src ? fs.readFileSync(path.join(DIST, src), 'utf8') : '';
const land = fs.readFileSync('public/landing.html', 'utf8');
const distLand = fs.readFileSync(path.join(DIST, 'landing.html'), 'utf8');

check('找到构建后的主 JS', !!js, src || '缺失');

// ---------- 1. 联系方式 ----------
check('主包里不再有 lablab@qq.com', !js.includes('lablab@qq.com'));
check('主包联系方式为 lablabe@126.com', js.includes('lablabe@126.com') && js.includes('mailto:'));
check('落地页无 lablab@qq.com', !land.includes('lablab@qq.com'));
check('落地页页脚有联系邮箱（明文 + email_off 包裹）', land.includes('mailto:lablabe@126.com') && land.includes('email_off'));
check('dist 落地页与 public 落地页一致', land === distLand);

// ---------- 2. 密码门槛 ----------
check('注册校验为 10 位（主包含「密码至少 10 位」）', js.includes('密码至少 10 位'));
check('主包不再有「密码至少 8 位」', !js.includes('密码至少 8 位'));
check('主包不再有「至少 8 位」占位文案', !js.includes('至少 8 位'));
check('登录/注册错误映射透传服务端文案', js.includes('邮箱或密码错误') && js.includes('该邮箱已被注册') && js.includes('操作过于频繁，请稍后再试'));
const regSrc = fs.readFileSync('functions/api/auth/register.ts', 'utf8');
check('服务端注册门槛仍是 >=10 且带 message', regSrc.includes('password.length < 10') && regSrc.includes("message: '密码至少 10 位'"));

// ---------- 3. 页脚链接 ----------
check('主包含 /privacy 链接（整页跳转标记 data-native）', js.includes('/privacy') && js.includes('data-native'));
check('主包含 /terms 链接', js.includes('/terms'));
check('主包不再含 ICP 占位文案', !js.includes('ICPXXXXXXXX'));
const footerSrc = fs.readFileSync('components/Footer.tsx', 'utf8');
check('Footer 里没有 href="#" 死链', !/href="#"/.test(footerSrc));
check('Footer 里没有假输入框（input）', !/<input/.test(footerSrc));
check('App.tsx 拦截器放行 data-native', fs.readFileSync('App.tsx', 'utf8').includes("hasAttribute('data-native')"));

// ---------- 4. 导航 ----------
check('导航不再有「方案定价」', !js.includes('方案定价'));
check('主包不再有 #pricing 锚点引用', !js.includes('#pricing'));

// ---------- 5. 不实文案 ----------
check('不再有「一键导出多种格式」', !js.includes('一键导出多种格式'));
check('不再有「教学成果评估」', !js.includes('教学成果评估'));
check('不再有「个性化学习路径建议」', !js.includes('个性化学习路径建议'));
check('不再有「500+ 教育机构信赖之选」', !js.includes('信赖之选'));
check('落地页不再有「编辑、保存、导出」', !land.includes('编辑、保存、导出'));
check('落地页三步文案改为复制到文档', land.includes('复制到自己的文档里'));
check('支付弹窗不再写 Gemini 3 Pro / ¥299', !js.includes('Gemini 3 Pro') && !js.includes('¥299'));

// ---------- 6. posts 接口字段 ----------
const OUT = path.resolve('_copy_build');
fs.mkdirSync(OUT, { recursive: true });
await esbuild.build({
  entryPoints: { posts: 'functions/api/posts.ts' },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2020',
  outdir: OUT,
  logLevel: 'silent',
});
const postsMod = await import(pathToFileURL(path.join(OUT, 'posts.js')).href);
const ROW = {
  id: 'p1', slug: 's', title: 't', excerpt: 'e', cover_image: null, content_html: '<p>x</p>',
  author_email: 'lablabe@126.com', published_at: 1, updated_at: 2,
};
const sqls = [];
const env = {
  DB: {
    prepare(sql) {
      sqls.push(String(sql).replace(/\s+/g, ' '));
      const api = () => ({
        first: async () => ROW,
        all: async () => ({ results: [ROW] }),
      });
      return { bind: (..._a) => api(), ...api() };
    },
  },
};
await postsMod.onRequestGet({
  request: new Request('https://aiyushu.de5.net/api/posts?slug=s'),
  env,
});
const singleSql = sqls[0] || '';
check('单篇 SQL 不再 SELECT author_email', !/author_email/i.test(singleSql), singleSql.slice(0, 120));
check('单篇 SQL 仍取正文与发布时间', /content_html/i.test(singleSql) && /published_at/i.test(singleSql));
const single = await (await postsMod.onRequestGet({
  request: new Request('https://aiyushu.de5.net/api/posts?slug=s'),
  env,
})).json();
check('/api/posts?slug= 仍含正文与发布时间', 'content_html' in single && 'published_at' in single);
const listSqls = [];
const env2 = {
  DB: {
    prepare(sql) {
      listSqls.push(String(sql).replace(/\s+/g, ' '));
      const api = () => ({ first: async () => ROW, all: async () => ({ results: [ROW] }) });
      return { bind: (..._a) => api(), ...api() };
    },
  },
};
const list = await (await postsMod.onRequestGet({
  request: new Request('https://aiyushu.de5.net/api/posts'),
  env: env2,
})).json();
check('列表 SQL 不含 author_email', listSqls.every((s) => !/author_email/i.test(s)), listSqls.join(' | ').slice(0, 120));
check('/api/posts 列表返回数组', Array.isArray(list));

fs.rmSync(OUT, { recursive: true, force: true });

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
fs.writeFileSync(
  'D:/WorkBuddykongjian2026/_yushu_work/_copy_fixes_verify.txt',
  results.map((r) => `${r.ok ? '✔' : '✖'} ${r.name} ${r.detail}`).join('\n'),
  'utf8',
);
if (failed.length) process.exit(1);

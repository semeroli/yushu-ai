/**
 * 从备份 JSON 还原文章表 —— 生成可直接执行的 SQL
 *
 *   node restore_from_backup.mjs                 # 用 backups/ 里最新的一份
 *   node restore_from_backup.mjs <某份.json>     # 指定文件
 *   node restore_from_backup.mjs <某份.json> --simulate   # 先在内存库里验一遍再出文件
 *
 * 产出 backup_restore.posts.sql：每条一个 INSERT OR REPLACE，逐字符回读比对。
 *
 * ⚠️ 只还原 posts（文章），**不还原 users（账号）**：
 *    备份出于安全考虑剔除了 password_hash，没有哈希就无法登录。
 *    真要连账号一起救，只能用 D1 的 Time Travel 或 wrangler d1 export，
 *    那些才带密码哈希。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 输出目录跟着脚本走：放哪都能跑（本地在 _yushu_work/，推一份到仓库也不会错位）
const ROOT = path.dirname(fileURLToPath(import.meta.url)).replace(/\\/g, '/') + '/';
const COLS = ['id', 'slug', 'title', 'excerpt', 'cover_image', 'content_html', 'status', 'author_email', 'created_at', 'updated_at', 'published_at'];

const args = process.argv.slice(2);
const simulate = args.includes('--simulate');
const given = args.find((a) => !a.startsWith('--'));

let file = given;
if (!file) {
  const dir = ROOT + 'backups/';
  if (!fs.existsSync(dir)) { console.error('✖ backups/ 里还没有备份文件，先跑 backup_pull.mjs'); process.exit(1); }
  const cands = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (!cands.length) { console.error('✖ backups/ 里没有 .json'); process.exit(1); }
  file = path.join(dir, cands[cands.length - 1]);
}
const raw = fs.readFileSync(file, 'utf8');
const data = JSON.parse(raw);
if (!Array.isArray(data.posts) || !data.posts.length) { console.error('✖ 这份文件里没有 posts'); process.exit(1); }

console.log('来源文件：' + file);
console.log('导出于：' + data.exported_at + '　文章 ' + data.posts.length + ' 篇　用户 ' + (data.users?.length ?? 0) + ' 个');

const q = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  return "'" + String(v).replace(/'/g, "''") + "'";
};

const lines = data.posts.map((p) => {
  const missing = COLS.filter((c) => c !== 'excerpt' && c !== 'cover_image' && c !== 'author_email' && c !== 'published_at' && (p[c] === undefined || p[c] === null));
  if (missing.length) throw new Error(`文章「${p.title}」缺字段：${missing.join(',')}`);
  return `INSERT OR REPLACE INTO posts (${COLS.join(', ')}) VALUES (${COLS.map((c) => q(p[c])).join(', ')});`;
});

const sql = '-- 由 restore_from_backup.mjs 从 ' + path.basename(file) + ' 生成\n' +
  '-- 执行方式：wrangler d1 execute yushu-ai --remote --file=backup_restore.posts.sql\n' +
  '-- 或把单条语句粘进 D1 控制台（单条 < 100KB 才可行）\n' + lines.join('\n') + '\n';
const outFile = ROOT + 'backup_restore.posts.sql';
fs.writeFileSync(outFile, sql, 'utf8');

// 回读逐字符
const back = fs.readFileSync(outFile, 'utf8');
console.log('已生成 ' + outFile + '（' + back.length + ' 字节，' + lines.length + ' 条语句）');
console.log('回读逐字符一致 = ' + (back === sql));
const maxLen = Math.max(...lines.map((l) => l.length));
console.log('单条最长 ' + maxLen + ' 字节' + (maxLen > 100000 ? '  ⚠ 超过 D1 单语句 100KB 上限，只能用 --file 导入' : '（未超 100KB，可逐条粘贴）'));

if (simulate) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE posts (id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, excerpt TEXT, cover_image TEXT, content_html TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', author_email TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, published_at INTEGER)`);
  for (const l of lines) db.exec(l);
  const rows = db.prepare('SELECT * FROM posts').all();
  let mismatch = 0;
  for (const p of data.posts) {
    const r = rows.find((x) => x.slug === p.slug);
    if (!r || r.content_html !== p.content_html || r.title !== p.title || r.status !== p.status) mismatch++;
  }
  console.log('\n【内存库模拟】');
  console.log('  重建行数 = ' + rows.length + '（应为 ' + data.posts.length + '）');
  console.log('  逐篇正文一致 = ' + (mismatch === 0) + (mismatch ? `（${mismatch} 篇不符）` : ''));
  if (rows.length !== data.posts.length || mismatch) process.exit(1);
  console.log('  ✔ 这份备份真的能还原出同样的文章');
}

console.log('\n注意：账号（users）不在还原范围内 —— 备份里没有密码哈希。');
console.log('要连账号一起救，走 D1 Time Travel（免费 7 天 / 付费 30 天）或 wrangler d1 export。');

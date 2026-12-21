/**
 * 2026-12-21「登录页按设计稿重做」验收（本地，不联网、不写数据）
 *
 * 检查对象是真实构建产物 dist/ 与源码：
 *   1. /login 是真路由：parsePath('/login') → { name: 'login' }，且不套站点导航/页脚
 *   2. 全站登录入口统一走 /login（Navbar / Hero / AIPortal），旧 AuthModal 已下线
 *   3. 登录页卡片与设计稿一致的关键样式（宣纸磨砂、胶囊输入框、渐变胶囊按钮、印章）
 *   4. 表单文案按真实情况：邮箱登录、立即注册、密码至少 10 位
 *   5. 背景图 /login/jinan-bg.jpg 随构建进入 dist，是 2048×1152 的 JPEG
 */
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? '  → ' + detail : ''}`);
};

const DIST = 'dist';
const shell = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const src = (shell.match(/<script[^>]+src="(\/assets\/index-[^"]+\.js)"/) || [])[1];
const js = src ? fs.readFileSync(path.join(DIST, src), 'utf8') : '';
const appSrc = fs.readFileSync('App.tsx', 'utf8');
const loginSrc = fs.readFileSync('components/LoginPage.tsx', 'utf8');
const navSrc = fs.readFileSync('components/Navbar.tsx', 'utf8');
const modalSrc = fs.readFileSync('components/Modals.tsx', 'utf8');
const routerSrc = fs.readFileSync('lib/router.ts', 'utf8');

check('找到构建后的主 JS', !!js, src || '缺失');

// ---------- 1. 路由 ----------
const built = await esbuild.build({ entryPoints: ['lib/router.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral' });
const router = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

check('parsePath("/login") → login', JSON.stringify(router.parsePath('/login')) === '{"name":"login"}', JSON.stringify(router.parsePath('/login')));
check('parsePath("/login/") 也认', router.parsePath('/login/').name === 'login');
check('parsePath("/") 仍是 home', router.parsePath('/').name === 'home');
check('parsePath("/blog") 仍正常', router.parsePath('/blog').name === 'blog');
check('parsePath("/admin") 仍正常', router.parsePath('/admin').name === 'admin');
const r = router.resolve('/login?tab=register');
check('resolve("/login?tab=register") 保留查询串', r?.path === '/login?tab=register', JSON.stringify(r));
check('router.ts 注释掉的是旧写法？无遗留 #login 分支', !routerSrc.includes("'#login'"));

// ---------- 2. 入口统一 / 旧弹窗下线 ----------
check('App 渲染 LoginPage（view === login 时直接返回）', /if \(view === 'login'\)\s*\{\s*return <LoginPage \/>;/.test(appSrc));
check('App 引入 LoginPage', /import \{ LoginPage \} from '\.\/components\/LoginPage';/.test(appSrc));
check('App 不再引入 AuthModal', !appSrc.includes('AuthModal'));
check('App 三处登录入口都跳 /login', (appSrc.match(/navigate\('\/login'\)/g) || []).length >= 3, `${(appSrc.match(/navigate\('\/login'\)/g) || []).length} 处`);
check('Modals.tsx 里的旧 AuthModal 已移除', !modalSrc.includes('AuthModal'));
check('旧弹窗文案「语枢AI 账号」已不在主包', !js.includes('语枢AI 账号'));
check('Navbar 未登录按钮文案改为「立即登录」', navSrc.includes('立即登录') && !navSrc.includes('立即注册'));
check('Navbar 不再用 setIsAuthOpen（改由 App 传 onAuthClick）', !navSrc.includes('setIsAuthOpen'));

// ---------- 3. 登录页关键样式 ----------
check('index.html 内置 .lg-scene 样式', shell.includes('.lg-scene{') && shell.includes('backdrop-filter'));
check('卡片是宣纸色磨砂（奶油渐变 + blur）', /\.lg-card\{[^}]*linear-gradient\(168deg/.test(shell) && /\.lg-card\{[\s\S]*?backdrop-filter: blur\(22px\)/.test(shell));
check('输入框是全圆角胶囊', /\.lg-field input\{[^}]*border-radius: 999px/.test(shell.replace(/\s+/g, ' ')) || /\.lg-field input\{[\s\S]*?border-radius: 999px/.test(shell));
check('按钮是玉青横向渐变胶囊', shell.includes('linear-gradient(90deg, #047857 0%, #0b9c6e 52%, #10b981 100%)'));
check('有印章「语」样式 .lg-seal', /\.lg-seal\{[\s\S]*?#047857/.test(shell));
check('标题用华文中宋字体栈', shell.includes('"STZhongsong"') && shell.includes('"华文中宋"'));
check('副标题用楷体字体栈', shell.includes('"STKaiti"') && shell.includes('"KaiTi"'));
check('桌面卡片宽度按设计稿比例（33.9vw ≈ 694/2048）', shell.includes('--w: clamp(340px, min(33.9vw, 64vh), 660px)'));
check('背景图绝对铺满（object-fit: cover）', /\.lg-bg\{[\s\S]*?object-fit: cover/.test(shell));
check('有移动端媒体查询（≤900px 居中卡片）', shell.includes('@media (max-width: 900px)'));
check('有 prefers-reduced-motion 降级', shell.includes('prefers-reduced-motion'));

// ---------- 4. 表单文案与校验 ----------
check('主包含「欢迎登录」「欢迎注册」', js.includes('欢迎登录') && js.includes('欢迎注册'));
check('邮箱登录：占位「请输入邮箱」', js.includes('请输入邮箱') && loginSrc.includes('type="email"'));
check('密码占位区分登录/注册', js.includes('请输入密码') && js.includes('密码（至少 10 位）'));
check('主按钮「登 录」/「注册并登录」', js.includes('登 录') && js.includes('注册并登录'));
check('底部提供立即注册 / 返回登录', js.includes('立即注册') && js.includes('返回登录'));
check('没有沿用设计稿里的「请输入用户名」', !loginSrc.includes('请输入用户名') && !js.includes('请输入用户名'));
check('没有沿用设计稿里的「请联系管理员开通」', !js.includes('请联系管理员开通'));
check('前端注册校验 10 位（与服务端一致）', loginSrc.includes('password.length < 10') && loginSrc.includes("密码至少 10 位"));
check('登录校验仍是「请输入密码」（不卡长度）', loginSrc.includes("请输入密码"));
check('next 参数挡住开放重定向', loginSrc.includes("startsWith('//')") && loginSrc.includes("startsWith('/login')"));
check('登录页不渲染站点导航/页脚', !/Navbar|Footer/.test(loginSrc));
check('登录页 meta 里有合规入口', loginSrc.includes('/privacy') && loginSrc.includes('/terms') && loginSrc.includes('data-native'));

// ---------- 4b. 动画（2026-12-21 加） ----------
check('有氛围动画层 .lg-fx（柔光/薄雾/涟漪/光斑/光尘/花瓣）', shell.includes('.lg-fx{') && ['lg-aura','lg-mist','lg-ripple','lg-orb','lg-mote','lg-petal'].every((c) => shell.includes('.' + c + '{') || shell.includes('.' + c + ',') || shell.includes('.' + c + ' ')));
for (const kf of ['lg-card-in', 'lg-seal-in', 'lg-rise', 'lg-rule-line', 'lg-rule-dot', 'lg-line-draw', 'lg-btn-sheen', 'lg-err-in', 'lg-kenburns', 'lg-breathe-a', 'lg-breathe-b', 'lg-drift', 'lg-mote-rise', 'lg-orb-rise', 'lg-ripple', 'lg-petal-fall']) {
  check(`有关键帧 @keyframes ${kf}`, shell.includes(`@keyframes ${kf}`));
}
const rule = (sel) => { const i = shell.indexOf(sel + '{'); return i < 0 ? '' : shell.slice(i, shell.indexOf('}', i)); };
check('卡片入场关键帧只动 opacity/transform', (() => { const i = shell.indexOf('@keyframes lg-card-in'); const kf = shell.slice(i, shell.indexOf('}', i)); return /lg-card-in/.test(rule('.lg-card')) && kf.includes('opacity') && kf.includes('transform') && !kf.includes('width') && !kf.includes('height'); })());
check('内容基态可见（规则里没有 opacity: 0，动画关闭时不丢内容）', !rule('.lg-title').includes('opacity: 0') && !rule('.lg-swap .lg-title').includes('opacity: 0') && !rule('.lg-btn').includes('opacity: 0'));
check('装饰层 aria-hidden（读屏不念）', /<div className="lg-fx" aria-hidden="true">/.test(loginSrc));
check('登录/注册切换用 key={mode} 重放入场', /<div className="lg-swap" key=\{mode\}>/.test(loginSrc));
check('光尘 12 / 光斑 4 / 花瓣 5', (loginSrc.match(/\{ x:/g) || []).length === 21, String((loginSrc.match(/\{ x:/g) || []).length));
check('移动端关掉大图缓推与大面积柔光/薄雾/光斑/涟漪', shell.includes('.lg-bg{ object-position: 32% center; animation: none; }') && shell.includes('.lg-aura, .lg-mist, .lg-orb, .lg-ripple{ animation: none; }'));
const rm = shell.slice(shell.indexOf('@media (prefers-reduced-motion: reduce)'), shell.indexOf('</style>'));
check('减弱动态：隐藏装饰层 + 关闭全部动画/过渡', rm.includes('.lg-fx') && rm.includes('display: none') && rm.includes('animation: none !important') && rm.includes('transition: none !important'));
check('减弱动态：背景不缩放、按钮扫光伪元素隐藏', rm.includes('.lg-scene .lg-btn::before') && rm.includes('.lg-scene .lg-btn::after'));
check('打印样式不输出装饰层', shell.includes('@media print') && /@media print\{\s*\.lg-fx\{ display: none; \}/.test(shell));

// ---------- 5. 背景图 ----------
const bg = 'dist/login/jinan-bg.jpg';
check('背景图已随构建进入 dist', fs.existsSync(bg));
if (fs.existsSync(bg)) {
  const buf = fs.readFileSync(bg);
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  // 读 SOF 里的宽高
  let w = 0, h = 0;
  for (let i = 2; i < buf.length - 9;) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break;
    }
    i += 2 + len;
  }
  check('背景图是合法 JPEG', isJpeg);
  check('背景图尺寸 2048×1152', w === 2048 && h === 1152, `${w}×${h}`);
  check('背景图大小合理（>200KB，说明不是占位图）', buf.length > 200 * 1024, `${Math.round(buf.length / 1024)} KB`);
}

const passed = results.filter((x) => x.ok).length;
console.log(`\n${passed}/${results.length} 通过`);
process.exit(passed === results.length ? 0 : 1);

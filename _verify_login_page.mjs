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
const css = fs.readFileSync('public/login/login.css', 'utf8');
const landing = fs.readFileSync('public/landing.html', 'utf8');
const distCss = fs.existsSync(path.join(DIST, 'login/login.css')) ? fs.readFileSync(path.join(DIST, 'login/login.css'), 'utf8') : '';
const distLanding = fs.existsSync(path.join(DIST, 'landing.html')) ? fs.readFileSync(path.join(DIST, 'landing.html'), 'utf8') : '';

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
check('App 的登录/注册/开始入口都走同一函数 goLogin → /#login', (appSrc.match(/onAuthClick=\{goLogin\}/g) || []).length === 1 && (appSrc.match(/onStartClick=\{goLogin\}/g) || []).length === 1 && (appSrc.match(/onRequireAuth=\{goLogin\}/g) || []).length === 1 && appSrc.includes("window.location.assign('/#login')"), 'onAuthClick/onStartClick/onRequireAuth + assign');
check('Modals.tsx 里的旧 AuthModal 已移除', !modalSrc.includes('AuthModal'));
check('旧弹窗文案「语枢AI 账号」已不在主包', !js.includes('语枢AI 账号'));
check('Navbar 未登录按钮文案改为「立即登录」', navSrc.includes('立即登录') && !navSrc.includes('立即注册'));
check('Navbar 不再用 setIsAuthOpen（改由 App 传 onAuthClick）', !navSrc.includes('setIsAuthOpen'));

// ---------- 3. 登录页关键样式（2026-12-21 起抽到 /login/login.css，SPA 与落地页共用） ----------
check('样式抽到共享文件 public/login/login.css，并随构建进入 dist', css.length > 15000 && distCss === css, `${css.length}B / dist ${distCss.length}B`);
check('index.html 用 <link> 引 /login/login.css（带版本号防缓存），不再内联登录样式', /<link rel="stylesheet" href="\/login\/login\.css\?v=[0-9a-z]+"/.test(shell) && !shell.includes('.lg-scene{'));
check('共享样式设置了立即失效缓存（public/_headers，next build 后进 dist）', fs.existsSync('public/_headers') && fs.readFileSync('public/_headers', 'utf8').includes('/login/login.css') && fs.readFileSync('public/_headers', 'utf8').includes('max-age=0') && fs.existsSync(path.join(DIST, '_headers')));
check('卡片是宣纸色磨砂（奶油渐变 + blur）', /\.lg-card\{[^}]*linear-gradient\(168deg/.test(css) && /\.lg-card\{[\s\S]*?backdrop-filter: blur\(22px\)/.test(css));
check('输入框是全圆角胶囊', /\.lg-field input\{[^}]*border-radius: 999px/.test(css.replace(/\s+/g, ' ')) || /\.lg-field input\{[\s\S]*?border-radius: 999px/.test(css));
check('按钮是玉青横向渐变胶囊', css.includes('linear-gradient(90deg, #047857 0%, #0b9c6e 52%, #10b981 100%)'));
check('有印章「语」样式 .lg-seal', /\.lg-seal\{[\s\S]*?#047857/.test(css));
check('标题用华文中宋字体栈', css.includes('"STZhongsong"') && css.includes('"华文中宋"'));
check('副标题用楷体字体栈', css.includes('"STKaiti"') && css.includes('"KaiTi"'));
check('桌面卡片宽度按设计稿比例（33.9vw ≈ 694/2048）', css.includes('--w: clamp(340px, min(33.9vw, 64vh), 660px)'));
check('背景图绝对铺满（object-fit: cover）', /\.lg-bg\{[\s\S]*?object-fit: cover/.test(css));
check('有移动端媒体查询（≤900px 居中卡片）', css.includes('@media (max-width: 900px)'));
check('有 prefers-reduced-motion 降级', css.includes('prefers-reduced-motion'));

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

// ---------- 4b. 动画（2026-12-21 加，同日加强） ----------
check('有氛围动画层 .lg-fx（柔光/薄雾/涟漪/光斑/光尘/花瓣）', css.includes('.lg-fx{') && ['lg-aura','lg-mist','lg-ripple','lg-orb','lg-mote','lg-petal'].every((c) => css.includes('.' + c + '{') || css.includes('.' + c + ',') || css.includes('.' + c + ' ')));
for (const kf of ['lg-card-in', 'lg-seal-in', 'lg-rise', 'lg-rule-line', 'lg-rule-dot', 'lg-line-draw', 'lg-btn-sheen', 'lg-err-in', 'lg-kenburns', 'lg-breathe-a', 'lg-breathe-b', 'lg-drift', 'lg-mote-rise', 'lg-orb-rise', 'lg-ripple', 'lg-petal-fall', 'lg-seal-glow', 'lg-glow-soft', 'lg-fade-in']) {
  check(`有关键帧 @keyframes ${kf}`, css.includes(`@keyframes ${kf}`));
}
const rule = (sel) => { const i = css.indexOf(sel + '{'); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
check('卡片入场关键帧只动 opacity/transform', (() => { const i = css.indexOf('@keyframes lg-card-in'); const kf = css.slice(i, css.indexOf('}', i)); return /lg-card-in/.test(rule('.lg-card')) && kf.includes('opacity') && kf.includes('transform') && !kf.includes('width') && !kf.includes('height'); })());
check('内容基态可见（规则里没有 opacity: 0，动画关闭时不丢内容）', !rule('.lg-title').includes('opacity: 0') && !rule('.lg-swap .lg-title').includes('opacity: 0') && !rule('.lg-btn').includes('opacity: 0'));
check('装饰层 aria-hidden（读屏不念）', /<div className="lg-fx" aria-hidden="true">/.test(loginSrc));
check('登录/注册切换用 key={mode} 重放入场', /<div className="lg-swap" key=\{mode\}>/.test(loginSrc));
check('光尘 16 / 光斑 6 / 花瓣 12（加密花瓣，参考稿的飘落感）', (loginSrc.match(/\{ x:/g) || []).length === 34 && (loginSrc.match(/\{ x:/g) || []).length === 16 + 6 + 12, String((loginSrc.match(/\{ x:/g) || []).length));
check('新增参考稿元素：彩霞（2 团）/ 飞鸟（4 只）/ 水面流光（1 道）', loginSrc.includes('lg-aurora-a') && loginSrc.includes('lg-aurora-b') && loginSrc.includes('lg-stream') && /const BIRDS = \[[\s\S]*?\{ y: '[\s\S]*?\{ y: '[\s\S]*?\{ y: '[\s\S]*?\{ y: '/.test(loginSrc) && (loginSrc.match(/className="lg-bird"/g) || []).length === 1 && css.includes('.lg-aurora-a{') && css.includes('.lg-bird{') && css.includes('.lg-stream{'));
check('新增关键帧：彩霞呼吸/飞鸟掠过/水面流光', ['lg-aurora-a', 'lg-aurora-b', 'lg-bird-fly', 'lg-stream'].every((k) => css.includes(`@keyframes ${k}`)));
check('指针视差：场景写 --mx/--my，氛围层按变量位移', css.includes('--mx: 0') && css.replace(/\s+/g, ' ').includes('translate3d(calc(var(--mx) * 18px), calc(var(--my) * 12px), 0)') && loginSrc.includes('--mx') && loginSrc.includes('--my'));
check('卡片光标柔光 .lg-spot 跟随 --cx/--cy', css.includes('.lg-spot{') && css.replace(/\s+/g, ' ').includes('var(--cx, 50%) var(--cy, 0%)') && loginSrc.includes('--cx') && loginSrc.includes('lg-spot'));
check('按钮入场扫光 + 每 4.6s 周期性扫光（不靠 hover 也能看到）', /\.lg-scene \.lg-btn::after\{[\s\S]*?lg-btn-sheen[\s\S]*?4\.6s infinite/.test(css));
check('移动端基础规则只关大图缓推与薄雾/副柔光，保留柔光呼吸/光尘/花瓣/光斑', css.includes('.lg-bg{ object-position: 32% center; animation: none; }') && css.includes('.lg-mist, .lg-aura-b{ display: none; }') && !/\.lg-aura, \.lg-mist, \.lg-orb, \.lg-ripple\{ animation: none; \}/.test(css));
check('竖屏手机/平板：景观带 --art-h 露在顶部、卡片整体下移（不再盖住动效画面）', css.includes('@media (max-width: 900px) and (orientation: portrait)') && css.includes('--art-h: clamp(190px, 74vw, 520px)') && css.includes('padding: calc(var(--art-h) - 6px) 16px 48px') && css.includes('flex-direction: column'));
check('竖屏景观带：背景裁在景观带内并底部渐隐（取左中景观 26% 50%，保留缓推）', /\.lg-bg\{[\s\S]*?height: var\(--art-h\);[\s\S]*?object-position: 26% 50%;[\s\S]*?animation: lg-kenburns 30s/.test(css) && css.includes('mask-image: linear-gradient(180deg, #000 0%, #000 72%, rgba(0,0,0,0) 100%)'));
check('竖屏动效层收进景观带（46 个元件落在画面上，不再被卡片挡住）', /\.lg-fx\{[\s\S]*?inset: 0 0 auto 0;[\s\S]*?height: var\(--art-h\);/.test(css) && css.includes('left: calc(var(--x) * 1.75)') && css.includes('left: calc(var(--x) * 1.9)'));
check('竖屏花瓣用景观带高度做飘落路径（@keyframes lg-petal-fall-sm）', css.includes('@keyframes lg-petal-fall-sm') && /\.lg-petal\{[\s\S]*?animation-name: lg-petal-fall-sm;/.test(css) && css.includes('calc(var(--art-h, 240px) * 1.02)'));
check('矮屏手机（≤700 高）收一点景观带，主按钮留在首屏', css.includes('@media (max-width: 900px) and (orientation: portrait) and (max-height: 700px)') && css.includes('--art-h: clamp(150px, 52vw, 230px)'));
check('横屏手机：景观在左、卡片在右（--w 收窄到不溢出）', css.includes('--w: min(280px, 40vw)') && css.includes('justify-content: flex-end;'));
const rmStart = css.indexOf('@media (prefers-reduced-motion: reduce)');
const rmBlock = css.slice(rmStart);
check('减弱动态：用 :not([data-motion="full"]) 作用域，允许用户强制开启完整动效', rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-bg{ animation: none; }') && rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-motion-hint{ display: block; }'));
check('减弱动态：不再整层删掉装饰，而是只留柔光/彩霞明暗呼吸 + 淡入（柔和版）', rmBlock.includes('animation: lg-glow-soft 7s ease-in-out infinite') && rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-aurora{') && rmBlock.includes('animation: lg-fade-in .5s ease both') && rmBlock.includes('animation: lg-fade-in .5s ease .15s both, lg-seal-glow 5s ease-in-out 1.2s infinite'));
check('减弱动态：位移类装饰（薄雾/光尘/光斑/花瓣/涟漪/流光/飞鸟/光标光斑/按钮扫光）隐藏', rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-mist,') && rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-bird,') && rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-stream,') && rmBlock.includes('.lg-scene:not([data-motion="full"]) .lg-btn::after{ display: none; }') && rmBlock.includes('.lg-fx{ transform: none; transition: none; }'));
check('登录页有「仍要观看完整动效」按钮（减弱动态时出现，记 localStorage）', loginSrc.includes('lg-motion-hint') && loginSrc.includes('lg-motion-btn') && loginSrc.includes("localStorage.getItem('lg-motion')") && loginSrc.includes("localStorage.setItem('lg-motion', 'full')") && loginSrc.includes('data-motion'));
check('落地页已登录态复用同一张卡片（.lg-welcome，隐藏表单）', css.includes('.lg-card.is-in .lg-welcome{') && css.includes('.lg-card.is-in .lg-form,') && landing.includes('id="lg-welcome"') && landing.includes("classList.add('is-in')"));check('打印样式不输出装饰层', css.includes('@media print') && /@media print\{\s*\.lg-fx\{ display: none; \}/.test(css));

// ---------- 4c. 落地页首屏整体搬到登录场景（2026-12-21） ----------
check('落地页引入 /login/login.css 共用样式（带版本号防缓存）', /<link rel="stylesheet" href="\/login\/login\.css\?v=[0-9a-z]+"/.test(landing) && distLanding.includes('/login/login.css?v='));
check('落地页首屏是登录场景（section.lg-scene#login），原 Hero 已移除', landing.includes('<section class="lg-scene" id="login" aria-labelledby="login-title">') && !landing.includes('class="hero-copy"') && !landing.includes('class="hero-grid"'));
check('落地页保留后续内容：能力/流程/资源/页脚', ['id="abilities"', 'id="how"', 'id="resources"', 'class="footer"'].every((s) => landing.includes(s)));
check('落地页动效层 46 个元件（16 光尘 + 6 光斑 + 12 花瓣 + 2 涟漪 + 2 柔光 + 2 彩霞 + 1 薄雾 + 1 流光 + 4 飞鸟）', (() => { const i = landing.indexOf('<div class="lg-fx"'); const fx = landing.slice(i, landing.indexOf('<div class="lg-card"', i)); return (fx.match(/<span class="lg-(mote|orb|petal|ripple|aura|mist|aurora|stream|bird)\b/g) || []).length === 46 && fx.includes('aria-hidden="true"') && (fx.match(/class="lg-bird"/g) || []).length === 4; })());
check('落地页首屏高度扣掉实测导航高度（--nav-h，默认 80px）', landing.includes('calc(100svh - var(--nav-h, 80px))') && landing.includes("setProperty('--nav-h'") && landing.includes('syncNavH'));
check('落地页底部有「向下了解」引导条，可跳到 #abilities', landing.includes('class="lg-cue" href="#abilities"') && landing.includes('@keyframes lg-cue-bob') && landing.includes('class="lg-legal"'));
check('落地页登录脚本调真实接口：/api/auth/login|register|me', landing.includes("'/api/auth/login'") && landing.includes("'/api/auth/register'") && landing.includes("'/api/auth/me'"));
check('落地页登录校验与 React 版一致（10 位密码/邮箱正则/错误映射）', landing.includes('password.length < 10') && landing.includes('EMAIL_RE') && landing.includes('INVALID_CREDENTIALS') && landing.includes('邮箱或密码错误'));
check('落地页切换登录/注册会重放动画并同步 ?tab=', landing.includes('lg-noanim') && landing.includes('history.replaceState') && landing.includes("u.searchParams.set('tab', 'register')"));
check('落地页已登录时显示欢迎态（.is-in + 进入工作台）', landing.includes('id="lg-welcome"') && landing.includes("classList.add('is-in')"));
check('落地页减弱动态：提示条与按钮齐全，点按钮可强制开启完整动效', landing.includes('id="lg-motion-hint"') && landing.includes('id="lg-motion-btn"') && landing.includes("setAttribute('data-motion', 'full')") && landing.includes("setItem('lg-motion', 'full')"));
check('落地页原打字机脚本已清理（不再引用已删除的 term-body）', !landing.includes("getElementById('term-body')") && !landing.includes('function renderAll'));
check('落地页自身的减弱动态规则不抢登录场景', landing.includes('*:not(.lg-scene, .lg-scene *), *:not(.lg-scene, .lg-scene *)::before, *:not(.lg-scene, .lg-scene *)::after'));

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

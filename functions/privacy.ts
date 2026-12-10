/**
 * 隐私政策页 /privacy
 *
 * 为什么用 Pages Function 而不是 SPA 路由：
 *   合规页需要能被直接读到（不跑 JS 也该看得见），也更适合被搜索引擎收录。
 *   返回完整 HTML，不依赖 index.html 与前端路由。
 *
 * 内容必须写实：只写本站真正收集的东西。没有的内容（广告追踪、第三方统计、
 * 询盘表单）一律不写——隐私政策里列一条不存在的收集项，本身就是违规。
 */
import type { PagesFunction } from '@cloudflare/workers-types';

const CONTACT_EMAIL = 'lablabe@126.com';
const UPDATED = '2026 年 12 月 10 日';

const STYLE = `
:root{--ink:#141c24;--ink2:#5a6673;--line:#e3e5e2;--bg:#f7f8f6;--accent:#2455d6}
@media (prefers-color-scheme:dark){:root{--ink:#e8eaec;--ink2:#9aa4b0;--line:#2a323b;--bg:#141a20;--accent:#7ea8ff}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.85 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}
.wrap{max-width:760px;margin:0 auto;padding:56px 24px 88px}
.top{font-size:.9rem;margin-bottom:28px}
.top a{color:var(--ink2);text-decoration:none}
.top a:hover{color:var(--accent)}
h1{font-size:1.9rem;line-height:1.35;margin:0 0 8px;font-weight:800}
.meta{color:var(--ink2);font-size:.86rem;margin-bottom:34px;padding-bottom:22px;border-bottom:1px solid var(--line)}
h2{font-size:1.1rem;margin:32px 0 10px;font-weight:700}
p,li{color:var(--ink2);margin:10px 0}
ul{padding-left:1.25em}
a{color:var(--accent)}
code{background:rgba(127,127,127,.14);padding:1px 6px;border-radius:5px;font-size:.9em;color:var(--ink)}
footer{margin-top:56px;padding-top:22px;border-top:1px solid var(--line);font-size:.85rem;color:var(--ink2)}
`;

const BODY = `
<div class="wrap">
  <div class="top"><a href="/">← 返回语枢 AI 首页</a></div>
  <h1>隐私政策</h1>
  <div class="meta">最近更新：${UPDATED}　·　适用于 aiyushu.de5.net（语枢 AI）</div>

  <p>语枢 AI 是一个面向语文教师的 AI 教学助手与教学札记博客。我们只收集让服务能正常运行所必需的信息，不做用户画像，不出售、不交换任何个人数据。下面是具体说明。</p>

  <h2>一、我们收集哪些信息</h2>
  <ul>
    <li><strong>注册与登录信息</strong>：你注册时填写的邮箱地址，以及密码。密码以 PBKDF2 加盐哈希的形式存储，<strong>我们不保存、也无法还原你的明文密码</strong>。</li>
    <li><strong>登录会话</strong>：登录成功后，服务器会写入一个名为 <code>ys_session</code> 的 Cookie，用于识别"你已经登录"。它是 HttpOnly、Secure 的，有效期 24 小时。</li>
    <li><strong>你创作的内容</strong>：你在后台发布的文章正文、标题、摘要、封面图等信息。</li>
    <li><strong>AI 功能的使用内容</strong>：你在 AI 助手里提交的提示词、上传的图片或 OCR 文本。这些内容会被转发给第三方大模型服务商，用于生成你请求的结果。</li>
    <li><strong>必要的技术日志</strong>：网站托管在 Cloudflare，其边缘网络会记录访问 IP、时间、请求路径等基础日志，用于安全防护与故障排查。这部分由 Cloudflare 按其自身政策处理。</li>
  </ul>

  <h2>二、我们不收集什么</h2>
  <ul>
    <li>不投放第三方广告，也不接入广告联盟的追踪脚本。</li>
    <li>不使用跨站追踪 Cookie，不做用户画像或行为定向。</li>
    <li>不要求你填写手机号、身份证号、住址等与教学无关的信息。</li>
  </ul>

  <h2>三、信息怎么用</h2>
  <ul>
    <li>提供登录、发文、AI 辅助教学等核心功能；</li>
    <li>保障账号与网站安全（例如识别异常登录、拦截恶意请求）；</li>
    <li>排查故障、改进功能。不会用于向你推送商业广告。</li>
  </ul>

  <h2>四、关于 AI 生成</h2>
  <p>AI 功能的输出由第三方大模型服务商生成。你提交的提示词会传输给服务商以完成本次生成，其处理方式同时受该服务商的服务条款约束。请<strong>不要在提示词或图片中提交学生姓名、身份证号、家庭住址等敏感个人信息</strong>。AI 生成的教学内容仅供参考，请结合学情自行把关。</p>

  <h2>五、保存期限</h2>
  <ul>
    <li>账号信息与文章内容：在你使用服务期间持续保存；你要求删除时予以删除。</li>
    <li>登录会话：24 小时后自动失效。</li>
    <li>技术支持日志：由 Cloudflare 按其保留策略处理。</li>
  </ul>

  <h2>六、你的权利</h2>
  <p>你可以要求查询、更正或删除你的账号与内容，也可以要求注销账号。请通过下方联系方式提出，我们会在合理期限内处理。注销后，与该账号关联的个人信息将被删除或匿名化；你已公开发布的文章，如需一并删除请明确说明。</p>

  <h2>七、Cookie 说明</h2>
  <p>本站使用的 Cookie 仅用于登录状态识别（<code>ys_session</code>）。清除浏览器 Cookie 会导致退出登录，不影响浏览公开文章。</p>

  <h2>八、未成年人</h2>
  <p>本站面向教师用户，不主动面向未成年人提供服务，也不主动收集学生的个人信息。如你是未成年人的监护人，发现相关信息被误提交，请联系我们删除。</p>

  <h2>九、政策更新</h2>
  <p>本政策如发生实质性变更，会在本页更新并标注日期。继续使用本站即视为接受更新后的政策。</p>

  <h2>十、联系方式</h2>
  <!--email_off--><p>隐私相关问题请联系：<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p><!--/email_off-->

  <footer>语枢 AI · 让每一堂语文课充满智慧　·　<a href="/terms">服务条款</a>　·　<a href="/">返回首页</a></footer>
</div>
`;

function page(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>隐私政策 | 语枢 AI</title>
<meta name="description" content="语枢 AI 隐私政策：我们收集哪些信息、如何使用、保存多久，以及你查询、更正、删除个人信息的权利。" />
<link rel="canonical" href="https://aiyushu.de5.net/privacy" />
<meta name="robots" content="index,follow" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="语枢 AI" />
<meta property="og:title" content="隐私政策 | 语枢 AI" />
<meta property="og:url" content="https://aiyushu.de5.net/privacy" />
<link rel="icon" href="/favicon.svg" />
<style>${STYLE}</style>
</head>
<body>
${BODY}
</body>
</html>`;
}

export const onRequest: PagesFunction = async (context) => {
  const method = context.request.method;
  if (method !== 'GET' && method !== 'HEAD') return context.next();
  return new Response(page(), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

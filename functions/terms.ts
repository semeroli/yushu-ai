/**
 * 服务条款页 /terms
 * 与 /privacy 同构：完整 HTML、不依赖前端路由。内容按本站实际提供的服务写。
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
  <h1>服务条款</h1>
  <div class="meta">最近更新：${UPDATED}　·　适用于 aiyushu.de5.net（语枢 AI）</div>

  <p>使用语枢 AI（以下简称"本站"）即表示你同意以下条款。本站是个人运营的公益向教学工具站，请在使用前阅读。</p>

  <h2>一、服务内容</h2>
  <ul>
    <li>面向语文教师的 AI 辅助功能：古诗文鉴赏、教案生成、作文批改、阅读理解等；</li>
    <li>教学札记博客：公开阅读本站发布的教学文章；</li>
    <li>管理员可在后台发布、编辑文章。</li>
  </ul>
  <p>本站当前免费提供上述功能。AI 相关能力依赖第三方大模型服务，可能因上游调整、额度或网络原因暂时不可用。</p>

  <h2>二、账号</h2>
  <ul>
    <li>如需使用 AI 功能与发文，需要注册账号。请提供真实可用的邮箱。</li>
    <li>账号仅供本人使用，请勿多人共用或转借。你须对自己账号下的操作负责。</li>
    <li>请妥善保管密码；发现异常请及时修改并联系我们。</li>
  </ul>

  <h2>三、使用规范</h2>
  <p>你承诺不利用本站从事下列行为：</p>
  <ul>
    <li>发布或生成违反法律法规、侵犯他人合法权益的内容；</li>
    <li>上传包含学生或他人敏感个人信息（姓名、身份证号、住址、联系方式等）的内容；</li>
    <li>对本站进行攻击、扫描、越权访问，或以自动化方式大规模抓取内容；</li>
    <li>干扰本站正常服务，或试图绕过访问控制与用量限制。</li>
  </ul>
  <p>违反上述规范的，我们有权限制或终止相关账号的使用。</p>

  <h2>四、知识产权</h2>
  <ul>
    <li>你在本站发布的文章，著作权归你所有；你授权本站以展示为目的进行存储与公开呈现。</li>
    <li>本站的页面设计、程序代码、站点名称与标识归运营者所有。</li>
    <li>AI 生成内容由你与相关服务商之间的条款共同约束；你可以使用生成结果，但应自行核实其准确性与适用性。</li>
    <li>教材原文、名家作品的著作权归原作者及出版方，本站相关内容仅用于教学研讨。</li>
  </ul>

  <h2>五、免责声明</h2>
  <p>AI 生成的教学设计、鉴赏、批改意见等仅供参考，可能存在事实错误或与学情不符之处。<strong>最终的教学判断与课堂决策请由你自行把关</strong>。因直接采用生成内容造成的后果，本站不承担责任。</p>

  <h2>六、服务变更与中断</h2>
  <p>本站为免费服务，可能因维护、升级、上游服务调整等原因暂停或终止部分功能，我们尽量提前告知，但不承诺可用性指标（SLA）。</p>

  <h2>七、条款更新</h2>
  <p>条款如有调整会在本页更新并标注日期；继续使用即视为接受更新后的条款。若不同意，请停止使用并可要求删除账号。</p>

  <h2>八、适用法律</h2>
  <p>本条款适用中华人民共和国法律。因本站产生的争议，双方应友好协商解决。</p>

  <h2>九、联系方式</h2>
  <!--email_off--><p>与条款相关的问题请联系：<a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p><!--/email_off-->

  <footer>语枢 AI · 让每一堂语文课充满智慧　·　<a href="/privacy">隐私政策</a>　·　<a href="/">返回首页</a></footer>
</div>
`;

function page(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>服务条款 | 语枢 AI</title>
<meta name="description" content="语枢 AI 服务条款：服务内容、账号规则、使用规范、知识产权、免责声明与条款更新。" />
<link rel="canonical" href="https://aiyushu.de5.net/terms" />
<meta name="robots" content="index,follow" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="语枢 AI" />
<meta property="og:title" content="服务条款 | 语枢 AI" />
<meta property="og:url" content="https://aiyushu.de5.net/terms" />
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

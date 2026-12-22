import React from 'react';
import { Mail, Globe, BookOpen } from 'lucide-react';

// 联系方式全站统一（合规页 functions/privacy.ts、functions/terms.ts 用的也是这个邮箱）
const CONTACT_EMAIL = 'lablabe@126.com';

export const Footer: React.FC = () => {
  return (
    <footer className="py-16 md:py-20 px-6 border-t border-line bg-paper-2">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 md:gap-12 mb-14">
          <div className="col-span-1 md:col-span-1">
            <div className="flex items-center gap-2.5 mb-5">
              <span className="seal-mark">语</span>
              <span className="text-xl font-bold tracking-tight text-ink serif-zh">语枢 AI</span>
            </div>
            <p className="text-ink-2 text-sm leading-relaxed mb-6">
              专注语文教育智能化，让每一位教师享受AI赋能的高效语文教学。
            </p>
            <div className="flex gap-3">
              {/* 官网首页是独立的静态落地页，不在 SPA 内：用 data-native 交给浏览器整页跳转 */}
              <a href="/" data-native aria-label="返回官网首页" className="inline-flex items-center justify-center w-10 h-10 bg-surface border border-line rounded-lg hover:border-emerald-600 transition-colors text-ink-2 hover:text-ink" title="返回官网首页">
                <Globe className="w-4 h-4" />
              </a>
              <a href="/blog" aria-label="教学博客" className="inline-flex items-center justify-center w-10 h-10 bg-surface border border-line rounded-lg hover:border-emerald-600 transition-colors text-ink-2 hover:text-ink" title="教学博客">
                <BookOpen className="w-4 h-4" />
              </a>
              <a href={`mailto:${CONTACT_EMAIL}`} aria-label="发送邮件" className="inline-flex items-center justify-center w-10 h-10 bg-surface border border-line rounded-lg hover:border-emerald-600 transition-colors text-ink-2 hover:text-ink" title="发送邮件">
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div>
            <h2 className="font-bold mb-4 text-sm tracking-widest text-ink-2">功能介绍</h2>
            <ul className="space-y-2 text-sm text-ink-2">
              <li><a href="#features" className="inline-block py-1 hover:text-ink transition-colors">古诗文鉴赏</a></li>
              <li><a href="#features" className="inline-block py-1 hover:text-ink transition-colors">诗词创作助手</a></li>
              <li><a href="#features" className="inline-block py-1 hover:text-ink transition-colors">作文批改</a></li>
              <li><a href="#features" className="inline-block py-1 hover:text-ink transition-colors">教案生成</a></li>
              <li><a href="#features" className="inline-block py-1 hover:text-ink transition-colors">阅读理解</a></li>
            </ul>
          </div>

          <div>
            <h2 className="font-bold mb-4 text-sm tracking-widest text-ink-2">教学资源</h2>
            <ul className="space-y-2 text-sm text-ink-2">
              <li><a href="https://www.51jiaoxi.com/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 hover:text-ink transition-colors">教研资源网</a></li>
              <li><a href="https://www.cnki.net/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 hover:text-ink transition-colors">教学资源库</a></li>
              <li><a href="https://www.eduyun.cn/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 hover:text-ink transition-colors">教育资源平台</a></li>
              <li><a href="https://wp.pep.com.cn/" target="_blank" rel="noopener noreferrer" className="inline-block py-1 hover:text-ink transition-colors">人教社资源</a></li>
            </ul>
          </div>

          <div>
            <h2 className="font-bold mb-4 text-sm tracking-widest text-ink-2">联系我们</h2>
            <div className="mb-5">
              <p className="text-sm text-ink-2 mb-2">如有问题或合作意向，请发邮件至：</p>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 dark:hover:text-emerald-200 font-medium text-sm transition-colors underline underline-offset-4 decoration-emerald-600/40"
              >
                {CONTACT_EMAIL}
              </a>
            </div>
            <p className="text-[13px] text-ink-3 leading-relaxed">
              暂无在线邮件订阅功能，新文章与更新会直接发布在博客里。
            </p>
          </div>
        </div>

        <div className="pt-6 border-t border-line flex flex-col md:flex-row justify-between items-center gap-3 text-[13px] text-ink-3">
          <p>© 2026 语枢智能教育科技有限公司</p>
          <div className="flex gap-6">
            {/* /privacy 与 /terms 是服务端渲染的独立合规页，不在 SPA 路由里：整页跳转 */}
            <a href="/privacy" data-native className="py-1.5 hover:text-ink transition-colors">隐私政策</a>
            <a href="/terms" data-native className="py-1.5 hover:text-ink transition-colors">服务条款</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

import React from 'react';
import { Library, Mail, Globe, BookOpen } from 'lucide-react';

// 联系方式全站统一（合规页 functions/privacy.ts、functions/terms.ts 用的也是这个邮箱）
const CONTACT_EMAIL = 'lablabe@126.com';

export const Footer: React.FC = () => {
  return (
    <footer className="py-20 px-6 border-t border-black/5 dark:border-white/5">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-16">
          <div className="col-span-1 md:col-span-1">
            <div className="flex items-center gap-2 mb-6">
              <div className="w-8 h-8 bg-emerald-600 rounded-lg flex items-center justify-center">
                <Library className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold tracking-tight text-link dark:text-white serif-zh">语枢AI</span>
            </div>
            <p className="text-link/40 dark:text-white/40 text-sm leading-relaxed mb-6">
              专注语文教育智能化，让每一位教师享受AI赋能的高效语文教学。
            </p>
            <div className="flex gap-4">
              {/* 官网首页是独立的静态落地页，不在 SPA 内：用 data-native 交给浏览器整页跳转 */}
              <a href="/" data-native className="p-2 bg-black/5 dark:bg-white/5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors text-link/60 dark:text-white/60 hover:text-link dark:hover:text-white" title="返回官网首页">
                <Globe className="w-4 h-4" />
              </a>
              <a href="/blog" className="p-2 bg-black/5 dark:bg-white/5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors text-link/60 dark:text-white/60 hover:text-link dark:hover:text-white" title="教学博客">
                <BookOpen className="w-4 h-4" />
              </a>
              <a href={`mailto:${CONTACT_EMAIL}`} className="p-2 bg-black/5 dark:bg-white/5 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 transition-colors text-link/60 dark:text-white/60 hover:text-link dark:hover:text-white" title="发送邮件">
                <Mail className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div>
            <h4 className="font-bold mb-6 text-sm uppercase tracking-widest text-link/30 dark:text-white/30">功能介绍</h4>
            <ul className="space-y-4 text-sm text-link/60 dark:text-white/60">
              <li><a href="#features" className="hover:text-link dark:hover:text-white transition-colors">古诗文鉴赏</a></li>
              <li><a href="#features" className="hover:text-link dark:hover:text-white transition-colors">诗词创作助手</a></li>
              <li><a href="#features" className="hover:text-link dark:hover:text-white transition-colors">作文批改</a></li>
              <li><a href="#features" className="hover:text-link dark:hover:text-white transition-colors">教案生成</a></li>
              <li><a href="#features" className="hover:text-link dark:hover:text-white transition-colors">阅读理解</a></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold mb-6 text-sm uppercase tracking-widest text-link/30 dark:text-white/30">教学资源</h4>
            <ul className="space-y-4 text-sm text-link/60 dark:text-white/60">
              <li><a href="https://www.51jiaoxi.com/" target="_blank" rel="noopener noreferrer" className="hover:text-link dark:hover:text-white transition-colors">教研资源网</a></li>
              <li><a href="https://www.cnki.net/" target="_blank" rel="noopener noreferrer" className="hover:text-link dark:hover:text-white transition-colors">教学资源库</a></li>
              <li><a href="https://www.eduyun.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-link dark:hover:text-white transition-colors">教育资源平台</a></li>
              <li><a href="https://wp.pep.com.cn/" target="_blank" rel="noopener noreferrer" className="hover:text-link dark:hover:text-white transition-colors">人教社资源</a></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold mb-6 text-sm uppercase tracking-widest text-link/30 dark:text-white/30">联系我们</h4>
            <div className="mb-6">
              <p className="text-sm text-link/40 dark:text-white/40 mb-2">如有问题或合作意向，请发邮件至：</p>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-500 dark:hover:text-emerald-300 font-medium text-sm transition-colors border-b border-emerald-600/20 dark:border-emerald-400/20 hover:border-emerald-500 dark:hover:border-emerald-300">
                {CONTACT_EMAIL}
              </a>
            </div>
            <p className="text-xs text-link/40 dark:text-white/40 leading-relaxed">
              暂无在线邮件订阅功能，新文章与更新会直接发布在博客里。
            </p>
          </div>
        </div>

        <div className="pt-8 border-t border-black/5 dark:border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-link/30 dark:text-white/30">
          <p>© 2026 语枢智能教育科技有限公司</p>
          <div className="flex gap-8">
            {/* /privacy 与 /terms 是服务端渲染的独立合规页，不在 SPA 路由里：整页跳转 */}
            <a href="/privacy" data-native className="hover:text-link dark:hover:text-white transition-colors">隐私政策</a>
            <a href="/terms" data-native className="hover:text-link dark:hover:text-white transition-colors">服务条款</a>
          </div>
        </div>
      </div>
    </footer>
  );
};

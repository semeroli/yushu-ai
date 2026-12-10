import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, List, User } from 'lucide-react';
import { navigate } from '../lib/router';

interface PostFull {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  content_html: string;
  author_email: string | null;
  published_at: number | null;
  updated_at: number;
}

interface PostSummary {
  slug: string;
  title: string;
  published_at: number | null;
}

export const BlogPost: React.FC<{ slug: string | null }> = ({ slug }) => {
  const [post, setPost] = useState<PostFull | null>(null);
  const [list, setList] = useState<PostSummary[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!slug) {
      setErr('缺少文章标识');
      setBusy(false);
      return;
    }
    setBusy(true);
    fetch('/api/posts?slug=' + encodeURIComponent(slug))
      .then((r) => (r.ok ? r.json() : Promise.reject('HTTP ' + r.status)))
      .then((d) => setPost(d && d.id ? d : null))
      .catch((e) => setErr('文章加载失败：' + String(e)))
      .finally(() => setBusy(false));

    // 列表只用于“上一篇 / 下一篇”，失败就当没有，不影响正文阅读
    let alive = true;
    fetch('/api/posts')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (alive && Array.isArray(d)) setList(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [slug]);

  const back = () => {
    navigate('/blog');
  };

  // “返回”：优先回到浏览器上一页，没有上一页时退回文章列表
  const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else back();
  };

  const fmt = (ts: number | null) =>
    ts ? new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

  // 列表按 published_at 倒序（新 → 旧）。
  // 因此「上一篇」= 时间更早 = 列表下标 +1；「下一篇」= 时间更晚 = 下标 -1。
  const { prevPost, nextPost } = useMemo(() => {
    if (!post) return { prevPost: null as PostSummary | null, nextPost: null as PostSummary | null };
    const idx = list.findIndex((p) => p.slug === post.slug);
    if (idx < 0) return { prevPost: null, nextPost: null };
    return {
      prevPost: list[idx + 1] ?? null,
      nextPost: list[idx - 1] ?? null,
    };
  }, [list, post]);

  if (busy)
    return (
      <section className="pt-32 pb-20 px-6 text-center text-link/40 dark:text-white/40">加载中…</section>
    );

  if (err || !post)
    return (
      <section className="pt-32 pb-20 px-6 max-w-3xl mx-auto text-center">
        <p className="text-red-500 mb-6">{err || '未找到该文章'}</p>
        <button
          onClick={back}
          className="inline-flex items-center gap-2 text-emerald-600 font-medium hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> 返回博客列表
        </button>
      </section>
    );

  return (
    <article className="pt-28 pb-20 px-6">
      <div className="max-w-3xl mx-auto">
        <button
          onClick={back}
          className="inline-flex items-center gap-2 text-sm text-link/50 dark:text-white/50 hover:text-emerald-600 transition-colors mb-8"
        >
          <ArrowLeft className="w-4 h-4" /> 返回博客列表
        </button>

        {post.cover_image && (
          <img
            src={post.cover_image}
            alt={post.title}
            // 文章封面在首屏最显眼的位置：要它尽早上屏（fetchPriority=high），
            // 而不是 lazy —— 首屏图加 lazy 反而会让它等布局完成才开始下载。
            fetchPriority="high"
            decoding="async"
            className="w-full aspect-[16/9] object-cover rounded-2xl mb-8 border border-black/10 dark:border-white/10"
          />
        )}

        <h1 className="text-3xl md:text-5xl font-extrabold serif-zh leading-tight mb-4">{post.title}</h1>

        <div className="flex flex-wrap items-center gap-4 text-sm text-link/50 dark:text-white/50 mb-8 pb-6 border-b border-black/10 dark:border-white/10">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4" /> {fmt(post.published_at)}
          </span>
          {post.author_email && (
            <span className="inline-flex items-center gap-1.5">
              <User className="w-4 h-4" /> {post.author_email}
            </span>
          )}
        </div>

        {/* 正文：管理员编写的 HTML，直接渲染 */}
        <div
          className="article-content max-w-none"
          dangerouslySetInnerHTML={{ __html: post.content_html }}
        />

        {/* ============ 底部导航 ============ */}
        <nav aria-label="文章导航" className="mt-16 pt-8 border-t border-black/10 dark:border-white/10">
          {/* 上一篇 / 下一篇 */}
          <div className="grid gap-3 sm:grid-cols-2 mb-6">
            {prevPost ? (
              <a
                href={'/blog/' + encodeURIComponent(prevPost.slug)}
                className="group flex flex-col gap-1.5 rounded-xl border border-black/10 dark:border-white/10 p-4 transition-colors hover:border-emerald-500/60 hover:bg-emerald-500/[0.04] focus-visible:border-emerald-500"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-link/45 dark:text-white/45">
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" /> 上一篇
                </span>
                <span className="font-medium leading-snug text-link dark:text-white line-clamp-2 transition-colors group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                  {prevPost.title}
                </span>
                {prevPost.published_at && (
                  <span className="mt-auto pt-0.5 text-xs text-link/40 dark:text-white/40">
                    {fmt(prevPost.published_at)}
                  </span>
                )}
              </a>
            ) : (
              <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-black/10 dark:border-white/10 p-4 select-none">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-link/35 dark:text-white/30">
                  <ArrowLeft className="w-3.5 h-3.5" /> 上一篇
                </span>
                <span className="text-sm text-link/35 dark:text-white/30">已是最早一篇</span>
              </div>
            )}

            {nextPost ? (
              <a
                href={'/blog/' + encodeURIComponent(nextPost.slug)}
                className="group flex flex-col gap-1.5 rounded-xl border border-black/10 dark:border-white/10 p-4 transition-colors hover:border-emerald-500/60 hover:bg-emerald-500/[0.04] sm:items-end sm:text-right focus-visible:border-emerald-500"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-link/45 dark:text-white/45">
                  下一篇 <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="font-medium leading-snug text-link dark:text-white line-clamp-2 transition-colors group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                  {nextPost.title}
                </span>
                {nextPost.published_at && (
                  <span className="mt-auto pt-0.5 text-xs text-link/40 dark:text-white/40">
                    {fmt(nextPost.published_at)}
                  </span>
                )}
              </a>
            ) : (
              <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-black/10 dark:border-white/10 p-4 select-none sm:items-end sm:text-right">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-link/35 dark:text-white/30">
                  下一篇 <ArrowRight className="w-3.5 h-3.5" />
                </span>
                <span className="text-sm text-link/35 dark:text-white/30">已是最新一篇</span>
              </div>
            )}
          </div>

          {/* 返回 / 返回文章列表 */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={goBack}
              className="inline-flex items-center gap-2 rounded-xl border border-black/10 dark:border-white/10 px-4 py-2.5 text-sm font-medium text-link/70 dark:text-white/70 transition-colors hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400"
            >
              <ArrowLeft className="w-4 h-4" /> 返回
            </button>
            <button
              onClick={back}
              className="inline-flex items-center gap-2 rounded-xl border border-transparent bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              <List className="w-4 h-4" /> 返回文章列表
            </button>
            {list.length > 0 && (
              <span className="ml-auto text-xs text-link/55 dark:text-white/45">共 {list.length} 篇</span>
            )}
          </div>
        </nav>
      </div>
    </article>
  );
};

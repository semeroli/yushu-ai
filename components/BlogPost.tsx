import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, List, ListTree, User } from 'lucide-react';
import { navigate } from '../lib/router';

interface PostFull {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  content_html: string;
  // 公开接口不再回传 author_email（审计 L4），作者统一展示为团队署名
  published_at: number | null;
  updated_at: number;
}

interface PostSummary {
  slug: string;
  title: string;
  published_at: number | null;
}

interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

/**
 * 整理正文 HTML：
 *   1. 正文自带的 <h1> 与页面标题重复（SEO 要求一页一个 h1）——首个 h1 若与标题相同就删掉，
 *      其余 h1 一律降级成 h2；
 *   2. 给 h2/h3 补上锚点 id，顺手收集成目录；
 *   3. 去掉 <script> 等可执行标签，只保留排版内容。
 */
export function prepareArticleHtml(rawHtml: string, title: string): { html: string; toc: TocItem[] } {
  if (typeof DOMParser === 'undefined') return { html: rawHtml || '', toc: [] };
  const doc = new DOMParser().parseFromString(`<div id="__wrap">${rawHtml || ''}</div>`, 'text/html');
  const wrap = doc.getElementById('__wrap');
  if (!wrap) return { html: rawHtml || '', toc: [] };

  wrap.querySelectorAll('script, style, iframe, object, embed').forEach((el) => el.remove());

  const norm = (s: string | null | undefined) => (s || '').replace(/\s+/g, '').trim();
  const titleKey = norm(title);

  // 1) 处理 h1：与页面标题相同（或只是页面标题去掉册次前缀后的主体）就直接删掉；
  //    真正另起的小标题才降级成 h2 保留
  wrap.querySelectorAll('h1').forEach((h1) => {
    const key = norm(h1.textContent);
    if (key && (key === titleKey || (key.length >= 4 && titleKey.includes(key)))) {
      h1.remove();
      return;
    }
    const h2 = doc.createElement('h2');
    h2.className = 'article-h1';
    h2.innerHTML = h1.innerHTML;
    h1.replaceWith(h2);
  });

  // 2) h2/h3 加锚点并收集目录
  const toc: TocItem[] = [];
  wrap.querySelectorAll('h2, h3').forEach((el, i) => {
    if (el.classList.contains('article-h1')) return; // 由正文 h1 降级来的标题不占目录条目
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    const id = `sec-${i + 1}`;
    el.id = id;
    toc.push({ id, text, level: el.tagName === 'H3' ? 3 : 2 });
  });

  return { html: wrap.innerHTML, toc };
}

const ReadingProgress: React.FC = () => {
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = barRef.current;
      if (!el) return;
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      const ratio = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
      el.style.transform = `scaleX(${ratio})`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div aria-hidden="true" className="fixed left-0 right-0 top-0 z-[70] h-[3px] pointer-events-none">
      <div ref={barRef} className="h-full origin-left bg-emerald-600 will-change-transform" style={{ transform: 'scaleX(0)' }} />
    </div>
  );
};

export const BlogPost: React.FC<{ slug: string | null }> = ({ slug }) => {
  const [post, setPost] = useState<PostFull | null>(null);
  const [list, setList] = useState<PostSummary[]>([]);
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState('');
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    if (!slug) {
      setErr('缺少文章标识');
      setBusy(false);
      return;
    }
    setBusy(true);
    setErr('');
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

  // 正文整理与目录（只在文章内容变化时重算）
  const { html: articleHtml, toc } = useMemo(
    () => prepareArticleHtml(post?.content_html || '', post?.title || ''),
    [post?.content_html, post?.title],
  );

  // 目录高亮：滚动到哪个小节，侧栏/折叠目录就点亮哪一条
  useEffect(() => {
    if (!post || !toc.length) return;
    const onScroll = () => {
      let current = toc[0].id;
      for (const item of toc) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) current = item.id;
      }
      setActiveId(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [post, toc]);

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

  const jumpTo = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 96;
    window.scrollTo({ top: y, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    setActiveId(id);
  };

  if (busy)
    return (
      // 文章骨架：撑满一屏以上，数据回来时页脚不会从视口里被顶走（CLS）
      <section className="pt-28 pb-20 px-6" aria-busy="true">
        <span className="sr-only">加载中…</span>
        <div aria-hidden="true" className="max-w-3xl mx-auto animate-pulse">
          <div className="h-5 w-32 rounded bg-ink/[0.06] mb-8" />
          <div className="w-full aspect-[16/9] rounded-2xl bg-ink/[0.06] mb-8" />
          <div className="h-10 w-11/12 rounded bg-ink/[0.08] mb-3" />
          <div className="h-10 w-2/3 rounded bg-ink/[0.08] mb-8" />
          <div className="flex gap-4 mb-8 pb-6 border-b border-line">
            <div className="h-4 w-28 rounded bg-ink/[0.06]" />
            <div className="h-4 w-32 rounded bg-ink/[0.06]" />
          </div>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
            <div key={i} className="space-y-3 mb-6">
              <div className="h-4 w-full rounded bg-ink/[0.05]" />
              <div className="h-4 w-11/12 rounded bg-ink/[0.05]" />
              <div className="h-4 w-4/5 rounded bg-ink/[0.05]" />
            </div>
          ))}
        </div>
      </section>
    );

  if (err || !post)
    return (
      <section className="pt-32 pb-20 px-6 max-w-3xl mx-auto text-center">
        <p className="text-red-700 dark:text-red-400 mb-6">{err || '未找到该文章'}</p>
        <button
          type="button"
          onClick={back}
          className="inline-flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> 返回博客列表
        </button>
      </section>
    );

  const hasToc = toc.length >= 2;

  const tocLinks = (onJump?: () => void) => (
    <ul className="space-y-1">
      {toc.map((item) => {
        const active = activeId === item.id;
        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={(e) => {
                jumpTo(item.id)(e);
                onJump?.();
              }}
              aria-current={active ? 'location' : undefined}
              className={`block rounded-md py-2 pr-2 text-[13px] leading-snug transition-colors ${
                item.level === 3 ? 'pl-6' : 'pl-3 font-medium'
              } ${
                active
                  ? 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border-l-2 border-emerald-600'
                  : 'text-ink-2 hover:text-ink hover:bg-ink/[0.04] border-l-2 border-transparent'
              }`}
            >
              {item.text}
            </a>
          </li>
        );
      })}
    </ul>
  );

  return (
    <article className="pt-28 pb-20 px-6">
      <ReadingProgress />
      <div className={hasToc ? 'max-w-6xl mx-auto lg:grid lg:grid-cols-[minmax(0,1fr)_240px] lg:gap-12 lg:items-start' : 'max-w-3xl mx-auto'}>
        <div className={hasToc ? 'max-w-3xl mx-auto w-full min-w-0' : ''}>
          <button
            type="button"
            onClick={back}
            className="inline-flex items-center gap-2 text-sm text-ink-2 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors mb-6 min-h-[44px] -mx-2 px-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> 返回博客列表
          </button>

          {post.cover_image && (
            <img
              src={post.cover_image}
              alt={post.title}
              width={1280}
              height={720}
              // 文章封面在首屏最显眼的位置：要它尽早上屏（fetchPriority=high），
              // 而不是 lazy —— 首屏图加 lazy 反而会让它等布局完成才开始下载。
              fetchPriority="high"
              decoding="async"
              className="w-full aspect-[16/9] object-cover rounded-2xl mb-8 border border-line"
            />
          )}

          <h1 className="text-3xl md:text-5xl font-extrabold serif-zh leading-tight mb-4 text-ink">{post.title}</h1>

          <div className="flex flex-wrap items-center gap-4 text-sm text-ink-2 mb-8 pb-6 border-b border-line">
            {post.published_at && (
              <time className="inline-flex items-center gap-1.5" dateTime={new Date(post.published_at).toISOString()}>
                <CalendarDays className="w-4 h-4" aria-hidden="true" /> {fmt(post.published_at)}
              </time>
            )}
            <span className="inline-flex items-center gap-1.5">
              <User className="w-4 h-4" aria-hidden="true" /> 语枢AI 教学团队
            </span>
          </div>

          {/* 移动端/窄屏目录：默认折叠 */}
          {hasToc && (
            <details className="lg:hidden mb-8 group rounded-xl border border-line bg-surface">
              <summary className="flex items-center justify-between gap-2 cursor-pointer select-none list-none px-4 min-h-[48px] text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/35 rounded-xl">
                <span className="inline-flex items-center gap-2">
                  <ListTree className="w-4 h-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> 本文目录
                </span>
                <ChevronDown className="w-4 h-4 text-ink-3 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <nav aria-label="文章目录" className="px-2 pb-3 border-t border-line pt-2">
                {tocLinks()}
              </nav>
            </details>
          )}

          {/* 正文：管理员编写的 HTML，经 prepareArticleHtml 去重标题、补锚点后渲染 */}
          <div
            className="article-content max-w-none"
            dangerouslySetInnerHTML={{ __html: articleHtml }}
          />

          {/* ============ 底部导航 ============ */}
          <nav aria-label="文章导航" className="mt-16 pt-8 border-t border-line">
            {/* 上一篇 / 下一篇 */}
            <div className="grid gap-3 sm:grid-cols-2 mb-6">
              {prevPost ? (
                <a
                  href={'/blog/' + encodeURIComponent(prevPost.slug)}
                  className="group flex flex-col gap-1.5 rounded-xl border border-line p-4 transition-colors hover:border-emerald-600/60 hover:bg-emerald-700/[0.04] focus-visible:border-emerald-600"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                    <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" /> 上一篇
                  </span>
                  <span className="font-medium leading-snug text-ink line-clamp-2 transition-colors group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                    {prevPost.title}
                  </span>
                  {prevPost.published_at && (
                    <span className="mt-auto pt-0.5 text-xs text-ink-3">
                      {fmt(prevPost.published_at)}
                    </span>
                  )}
                </a>
              ) : (
                <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-line p-4 select-none">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> 上一篇
                  </span>
                  <span className="text-sm text-ink-3">已是最早一篇</span>
                </div>
              )}

              {nextPost ? (
                <a
                  href={'/blog/' + encodeURIComponent(nextPost.slug)}
                  className="group flex flex-col gap-1.5 rounded-xl border border-line p-4 transition-colors hover:border-emerald-600/60 hover:bg-emerald-700/[0.04] sm:items-end sm:text-right focus-visible:border-emerald-600"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                    下一篇 <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </span>
                  <span className="font-medium leading-snug text-ink line-clamp-2 transition-colors group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                    {nextPost.title}
                  </span>
                  {nextPost.published_at && (
                    <span className="mt-auto pt-0.5 text-xs text-ink-3">
                      {fmt(nextPost.published_at)}
                    </span>
                  )}
                </a>
              ) : (
                <div className="flex flex-col gap-1.5 rounded-xl border border-dashed border-line p-4 select-none sm:items-end sm:text-right">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-3">
                    下一篇 <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-sm text-ink-3">已是最新一篇</span>
                </div>
              )}
            </div>

            {/* 返回 / 返回文章列表 */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-2 rounded-xl border border-line px-4 min-h-[44px] text-sm font-medium text-ink-2 transition-colors hover:border-emerald-600/60 hover:text-emerald-700 dark:hover:text-emerald-300"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> 返回
              </button>
              <button
                type="button"
                onClick={back}
                className="inline-flex items-center gap-2 rounded-xl border border-transparent bg-emerald-600 px-4 min-h-[44px] text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <List className="w-4 h-4" aria-hidden="true" /> 返回文章列表
              </button>
              {list.length > 0 && (
                <span className="ml-auto text-xs text-ink-3">共 {list.length} 篇</span>
              )}
            </div>
          </nav>
        </div>

        {/* 桌面端右侧吸顶目录 */}
        {hasToc && (
          <aside className="hidden lg:block sticky top-28 self-start">
            <nav aria-label="文章目录" className="rounded-2xl border border-line bg-surface p-4">
              <p className="flex items-center gap-2 px-3 pb-2 mb-2 text-xs font-bold tracking-widest text-ink-3 border-b border-line">
                <ListTree className="w-4 h-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" /> 本文目录
              </p>
              <div className="max-h-[calc(100vh-16rem)] overflow-y-auto pr-1">{tocLinks()}</div>
            </nav>
          </aside>
        )}
      </div>
    </article>
  );
};

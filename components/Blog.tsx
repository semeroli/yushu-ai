import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { MotionDiv } from '../lib/motion';
import { navigate } from '../lib/router';
import { ArrowRight, ImageOff, PenLine, Newspaper, ChevronLeft, ChevronRight } from 'lucide-react';

interface PostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  cover_image: string | null;
  published_at: number | null;
  updated_at: number;
}

/**
 * 每页 9 篇：桌面三等列时正好排成 3×3，一屏内看完再翻页。
 * 之前是「全部一次性铺开」，文章攒到 84 篇时光滚动条就要拖很久，
 * 首屏还要同时下载八十多张封面图。
 */
const PAGE_SIZE = 9;

/** 页码窗口：页数多时折成 1 … 4 5 6 … 10，避免一排几十个按钮 */
function pageWindow(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const keep = new Set<number>([1, total, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => keep.add(n));
  if (current >= total - 2) [total - 1, total - 2, total - 3].forEach((n) => keep.add(n));

  const sorted = [...keep].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | '...')[] = [];
  let prev = 0;
  for (const n of sorted) {
    if (prev && n - prev > 1) out.push('...');
    out.push(n);
    prev = n;
  }
  return out;
}

export const Blog: React.FC = () => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [err, setErr] = useState('');
  const [page, setPage] = useState(1);
  const listRef = useRef<HTMLDivElement | null>(null);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // 文章数变少时（例如管理员删了文章）当前页可能越界，这里夹一下而不是让列表空白
  const safePage = Math.min(Math.max(page, 1), totalPages);

  /**
   * 按页向后端要数据。
   * 以前是一次拿全部 233 篇（118KB）再在前端切页，文章越多越慢；
   * 现在只取当前这 9 篇，总数从 X-Total-Count 响应头读。
   */
  useEffect(() => {
    let cancelled = false;
    setFetching(true);
    const offset = (safePage - 1) * PAGE_SIZE;
    fetch(`/api/posts?limit=${PAGE_SIZE}&offset=${offset}`)
      .then(async (r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const header = r.headers.get('X-Total-Count');
        const data = await r.json();
        return {
          list: Array.isArray(data) ? data : [],
          total: header != null && Number.isFinite(parseInt(header, 10)) ? parseInt(header, 10) : null,
        };
      })
      .then(({ list, total: t }) => {
        if (cancelled) return;
        setPosts(list);
        // 响应头缺失时退回"当前页条数"，至少不会让页码全乱
        setTotal(t ?? list.length);
        setErr('');
      })
      .catch((e) => {
        if (!cancelled) setErr('文章加载失败：' + String(e));
      })
      .finally(() => {
        if (cancelled) return;
        setBusy(false);
        setFetching(false);
      });
    return () => {
      cancelled = true;
    };
  }, [safePage]);

  const fmt = (ts: number | null) =>
    ts ? new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

  // 后端已经分页，这里直接用
  const pagePosts = posts;

  const gotoPage = (next: number) => {
    const target = Math.min(Math.max(next, 1), totalPages);
    if (target === safePage) return;
    setPage(target);
    // 翻页后停在原位置会让人以为"没反应"，回到列表顶部（scroll-mt 让开固定的顶栏）
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const go = (slug: string) => {
    navigate('/blog/' + encodeURIComponent(slug));
  };
  const goAdmin = () => {
    navigate('/admin');
  };

  return (
    <section className="pt-28 pb-20 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-end justify-between mb-10">
          <div>
            <h1 className="text-4xl md:text-5xl font-extrabold serif-zh mb-2">博客 · 教学札记</h1>
            <p className="text-link/50 dark:text-white/50">语文教学的思考、案例与资源分享</p>
          </div>
          {user?.role === 'admin' && (
            <button
              onClick={goAdmin}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors"
            >
              <PenLine className="w-4 h-4" /> 写文章
            </button>
          )}
        </div>

        {busy && <p className="text-link/40 dark:text-white/40 py-12 text-center">加载中…</p>}
        {err && <p className="text-red-500 py-12 text-center">{err}</p>}

        {!busy && !err && posts.length === 0 && (
          <div className="py-20 text-center text-link/40 dark:text-white/40">
            <Newspaper className="w-12 h-12 mx-auto mb-4 opacity-40" />
            <p>还没有发布的文章。</p>
            {user?.role === 'admin' && (
              <button onClick={goAdmin} className="mt-4 text-emerald-600 font-medium hover:underline">
                去后台发布第一篇 →
              </button>
            )}
          </div>
        )}

        {!busy && !err && posts.length > 0 && (
          <>
            <div
              ref={listRef}
              // 翻页时不把旧列表整块撤掉（会闪一下白），只做半透明
              className={
                'scroll-mt-28 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 transition-opacity duration-200' +
                (fetching ? ' opacity-50' : '')
              }
            >
              {pagePosts.map((p, i) => (
                <MotionDiv
                  key={p.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                  onClick={() => go(p.slug)}
                  className="group cursor-pointer flex flex-col rounded-2xl border border-black/10 dark:border-white/10 overflow-hidden bg-white/50 dark:bg-white/[0.03] hover:shadow-xl transition-all hover:-translate-y-1"
                >
                  <div className="aspect-[16/9] bg-black/5 dark:bg-white/5 flex items-center justify-center overflow-hidden">
                    {p.cover_image ? (
                      <img
                        src={p.cover_image}
                        alt={p.title}
                        loading="lazy"
                        // 列表卡片图整页有 9 张，交给浏览器异步解码，别抢占主线程
                        decoding="async"
                        fetchPriority="low"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <ImageOff className="w-10 h-10 text-link/20 dark:text-white/20" />
                    )}
                  </div>
                  <div className="p-5 flex flex-col flex-1">
                    <div className="text-xs text-emerald-600 dark:text-emerald-400 mb-2">
                      {fmt(p.published_at)}
                    </div>
                    <h2 className="text-lg font-bold mb-2 leading-snug line-clamp-2 serif-zh group-hover:text-emerald-600 transition-colors">
                      {p.title}
                    </h2>
                    <p className="text-link/60 dark:text-white/60 text-sm line-clamp-2">
                      {p.excerpt || '（暂无摘要）'}
                    </p>
                    <div className="mt-auto pt-4 flex items-center text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                      阅读全文 <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </MotionDiv>
              ))}
            </div>

            {/* ============ 分页 ============ */}
            {totalPages > 1 && (
              <div className="mt-10 pt-6 border-t border-black/10 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
                <p className="text-xs text-link/45 dark:text-white/45">
                  共 {total} 篇 · 第 <span className="font-semibold text-link/70 dark:text-white/70">{safePage}</span> / {totalPages} 页
                </p>

                <nav aria-label="文章分页" className="flex items-center gap-1.5">
                  <button
                    onClick={() => gotoPage(safePage - 1)}
                    disabled={safePage === 1}
                    aria-label="上一页"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-black/10 dark:border-white/10 text-link/70 dark:text-white/70 transition-colors hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:border-black/10 dark:disabled:hover:border-white/10 disabled:hover:text-link/70 dark:disabled:hover:text-white/70"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {pageWindow(safePage, totalPages).map((item, idx) =>
                    item === '...' ? (
                      <span
                        key={'gap-' + idx}
                        className="px-1 text-xs text-link/35 dark:text-white/35 select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        onClick={() => gotoPage(item)}
                        aria-label={`第 ${item} 页`}
                        aria-current={item === safePage ? 'page' : undefined}
                        className={`inline-flex items-center justify-center min-w-9 h-9 px-2 rounded-lg text-sm font-semibold transition-colors ${
                          item === safePage
                            ? 'bg-emerald-600 text-white'
                            : 'border border-black/10 dark:border-white/10 text-link/70 dark:text-white/70 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}

                  <button
                    onClick={() => gotoPage(safePage + 1)}
                    disabled={safePage === totalPages}
                    aria-label="下一页"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-black/10 dark:border-white/10 text-link/70 dark:text-white/70 transition-colors hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:border-black/10 dark:disabled:hover:border-white/10 disabled:hover:text-link/70 dark:disabled:hover:text-white/70"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </nav>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

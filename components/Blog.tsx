import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { MotionDiv } from '../lib/motion';
import { navigate } from '../lib/router';
import { ArrowRight, ImageOff, PenLine, Newspaper, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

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

/** 年级/册次筛选：key 与 functions/api/posts.ts 的 POST_CATS 一一对应（'全部' 不带 cat 参数） */
const CATS: { key: string; label: string }[] = [
  { key: '全部', label: '全部' },
  { key: '七上', label: '七上' },
  { key: '七下', label: '七下' },
  { key: '八上', label: '八上' },
  { key: '八下', label: '八下' },
  { key: '九上', label: '九上' },
  { key: '九下', label: '九下' },
  { key: '必修上', label: '必修上' },
  { key: '必修下', label: '必修下' },
  { key: '其他', label: '名篇 · 习作' },
];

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
  const [cat, setCat] = useState('全部');
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  // 搜索输入防抖：停手 300ms 再发请求，别每敲一个字都打一次接口
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQ(query.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // 文章数变少时（例如管理员删了文章）当前页可能越界，这里夹一下而不是让列表空白
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const filtering = cat !== '全部' || q !== '';

  /**
   * 按页向后端要数据。
   * 以前是一次拿全部 233 篇（118KB）再在前端切页，文章越多越慢；
   * 现在只取当前这 9 篇，总数从 X-Total-Count 响应头读。
   * 筛选也在后端做（cat/q 参数），否则筛完以后「总数 / 页码」对不上。
   */
  useEffect(() => {
    let cancelled = false;
    setFetching(true);
    const offset = (safePage - 1) * PAGE_SIZE;
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
    if (cat !== '全部') params.set('cat', cat);
    if (q) params.set('q', q);
    fetch(`/api/posts?${params.toString()}`)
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
  }, [safePage, cat, q]);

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

  const pickCat = (key: string) => {
    if (key === cat) return;
    setCat(key);
    setPage(1);
  };

  const clearFilters = () => {
    setCat('全部');
    setQuery('');
    setQ('');
    setPage(1);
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
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <div className="font-mono text-xs tracking-[0.2em] text-emerald-700 dark:text-emerald-300 mb-3">02 / NOTES</div>
            <h1 className="text-4xl md:text-5xl font-black serif-zh mb-3">博客 · 教学札记</h1>
            <p className="text-ink-2">语文教学的思考、案例与资源分享</p>
          </div>
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={goAdmin}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors shrink-0"
            >
              <PenLine className="w-4 h-4" aria-hidden="true" /> 写文章
            </button>
          )}
        </div>

        {/* ============ 筛选：年级 / 册次 + 关键词搜索 ============ */}
        <div className="mb-10">
          <div className="relative max-w-md mb-4">
            <Search className="w-4 h-4 text-ink-3 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题或摘要，如「鸿门宴」「作文」"
              aria-label="搜索文章"
              enterKeyHint="search"
              className="w-full h-12 pl-10 pr-10 rounded-xl border border-line bg-surface text-[15px] text-ink placeholder:text-ink-3 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/25 transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="清除搜索关键词"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-11 h-11 rounded-full text-ink-3 hover:text-ink hover:bg-ink/5"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="-mx-6 px-6 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:mx-0 sm:px-0"
            role="group"
            aria-label="按年级或册次筛选"
          >
            {CATS.map((c) => {
              const active = cat === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => pickCat(c.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center justify-center shrink-0 h-11 px-4 rounded-full border text-sm font-medium transition-colors ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-surface border-line text-ink-2 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-300'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {busy && (
          // 首屏骨架：占住与真实卡片等高的位置，避免数据回来时把页脚顶出视口造成 CLS
          <div role="status" aria-live="polite">
            <span className="sr-only">加载中…</span>
            <div aria-hidden="true" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: PAGE_SIZE }).map((_, i) => (
                <div key={i} className="rounded-xl border border-line overflow-hidden bg-surface animate-pulse">
                  <div className="aspect-[16/9] bg-ink/[0.06]" />
                  <div className="p-5">
                    <div className="h-3 w-24 rounded bg-ink/[0.08] mb-3" />
                    <div className="h-5 w-full rounded bg-ink/[0.08] mb-2" />
                    <div className="h-5 w-2/3 rounded bg-ink/[0.08] mb-4" />
                    <div className="h-4 w-full rounded bg-ink/[0.05] mb-1.5" />
                    <div className="h-4 w-4/5 rounded bg-ink/[0.05]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {err && <p className="text-red-600 dark:text-red-400 py-12 text-center">{err}</p>}

        {!busy && !err && posts.length === 0 && (
          <div className="py-20 text-center text-ink-2">
            <Newspaper className="w-12 h-12 mx-auto mb-4 text-ink-3 opacity-60" aria-hidden="true" />
            {filtering ? (
              <>
                <p>没有找到匹配的文章。</p>
                <button type="button" onClick={clearFilters} className="mt-4 text-emerald-700 dark:text-emerald-300 font-medium hover:underline">
                  清除筛选条件
                </button>
              </>
            ) : (
              <>
                <p>还没有发布的文章。</p>
                {user?.role === 'admin' && (
                  <button type="button" onClick={goAdmin} className="mt-4 text-emerald-700 dark:text-emerald-300 font-medium hover:underline">
                    去后台发布第一篇 →
                  </button>
                )}
              </>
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
                  className="group cursor-pointer flex flex-col rounded-xl border border-line overflow-hidden bg-surface hover:shadow-lg hover:border-emerald-600/50 transition-all hover:-translate-y-0.5"
                >
                  <div className="aspect-[16/9] bg-ink/5 flex items-center justify-center overflow-hidden">
                    {p.cover_image ? (
                      <img
                        src={p.cover_image}
                        alt=""
                        width={640}
                        height={360}
                        loading="lazy"
                        // 列表卡片图整页有 9 张，交给浏览器异步解码，别抢占主线程
                        decoding="async"
                        fetchPriority="low"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <ImageOff className="w-10 h-10 text-ink-3" aria-hidden="true" />
                    )}
                  </div>
                  <div className="p-5 flex flex-col flex-1">
                    <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300 mb-2">
                      {fmt(p.published_at)}
                    </div>
                    <h2 className="text-lg font-bold mb-2 leading-snug line-clamp-2 serif-zh group-hover:text-emerald-700 dark:group-hover:text-emerald-300 transition-colors">
                      <a
                        href={'/blog/' + encodeURIComponent(p.slug)}
                        onClick={(e) => { e.preventDefault(); go(p.slug); }}
                        className="focus-visible:underline outline-none"
                      >
                        {p.title}
                      </a>
                    </h2>
                    <p className={`text-sm line-clamp-2 ${p.excerpt ? 'text-ink-2' : 'text-ink-3'}`}>
                      {p.excerpt || '（暂无摘要）'}
                    </p>
                    <div className="mt-auto pt-4 flex items-center text-sm text-emerald-700 dark:text-emerald-300 font-medium">
                      阅读全文 <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                    </div>
                  </div>
                </MotionDiv>
              ))}
            </div>

            {/* ============ 分页 ============ */}
            <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-sm text-ink-3">
                共 {total} 篇{filtering && total > 0 ? '（已筛选）' : ''}
                {totalPages > 1 && (
                  <> · 第 <span className="font-semibold text-ink-2">{safePage}</span> / {totalPages} 页</>
                )}
              </p>

              {totalPages > 1 && (
                <nav aria-label="文章分页" className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => gotoPage(safePage - 1)}
                    disabled={safePage === 1}
                    aria-label="上一页"
                    className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-line bg-surface text-ink-2 transition-colors hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:text-ink-2"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {pageWindow(safePage, totalPages).map((item, idx) =>
                    item === '...' ? (
                      <span
                        key={'gap-' + idx}
                        className="px-1 text-xs text-ink-3 select-none"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => gotoPage(item)}
                        aria-label={`第 ${item} 页`}
                        aria-current={item === safePage ? 'page' : undefined}
                        className={`inline-flex items-center justify-center min-w-[44px] h-11 px-2 rounded-lg text-sm font-semibold transition-colors ${
                          item === safePage
                            ? 'bg-emerald-600 text-white border border-emerald-600'
                            : 'border border-line bg-surface text-ink-2 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-300'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}

                  <button
                    type="button"
                    onClick={() => gotoPage(safePage + 1)}
                    disabled={safePage === totalPages}
                    aria-label="下一页"
                    className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-line bg-surface text-ink-2 transition-colors hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-line disabled:hover:text-ink-2"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </nav>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

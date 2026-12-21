import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, Category, Collection, Tag } from '../types';
import { ArticleCard, formatEditorialDate } from '../components/ArticleCard';
import { useAuth } from '../context/AuthContext';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { EDITORIAL_SECTIONS } from '../lib/editorialSections';
import { buildBreadcrumbJsonLd, usePageSeo } from '../lib/seo';

export function ExplorePage({
  mode,
}: {
  mode: 'explore' | 'trending' | 'latest' | 'featured' | 'search' | 'following';
}) {
  const { user, openAuthPrompt } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';
  const tag = searchParams.get('tag') || '';
  const sort = searchParams.get('sort') || (mode === 'trending' ? 'popular' : 'newest');
  const dateRange = searchParams.get('dateRange') || 'all';

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/api/categories').then((r) => setCategories(r.categories)).catch(() => {});
    apiFetch<{ tags: Tag[] }>('/api/tags').then((r) => setTags(r.tags)).catch(() => {});
  }, []);

  useEffect(() => {
    if (mode === 'following' && !user) {
      setLoading(false);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (mode === 'trending') params.set('tab', 'trending');
        else if (mode === 'featured') params.set('tab', 'featured');
        else if (mode === 'following') params.set('tab', 'following');
        if (q) params.set('q', q);
        if (category) params.set('category', category);
        if (tag) params.set('tag', tag);
        if (sort) params.set('sort', sort);
        if (dateRange) params.set('dateRange', dateRange);

        const res = await apiFetch<{ articles: Article[]; total: number }>(`/api/articles?${params.toString()}`);
        if (active) {
          setArticles(res.articles);
          setTotal(res.total);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [mode, q, category, tag, sort, dateRange, user]);

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const titles: Record<typeof mode, { kicker: string; heading: string; desc: string }> = {
    explore: {
      kicker: 'Editorial Archive',
      heading: 'Explore Essays & Notes',
      desc: 'Browse the full public catalog across technology, literature, science, and philosophy.',
    },
    trending: {
      kicker: 'Community Momentum',
      heading: 'Trending Now',
      desc: 'Essays drawing sustained reading, thoughtful responses, and bookmarks across the platform.',
    },
    latest: {
      kicker: 'Chronological Dispatch',
      heading: 'Latest Publications',
      desc: 'Freshly published essays straight from InkPress&Co contributors.',
    },
    featured: {
      kicker: 'Curated Highlights',
      heading: 'Featured Articles',
      desc: 'Long-form essays selected for depth, originality, and editorial craft.',
    },
    search: {
      kicker: 'Archive Search',
      heading: q ? `Results for "${q}"` : 'Search the Archive',
      desc: 'Filter essays by keyword, category, tag, publication window, and sorting order.',
    },
    following: {
      kicker: 'Personal Feed',
      heading: 'Following Feed',
      desc: 'New publications from authors you follow.',
    },
  };

  const meta = titles[mode];
  const seoByMode: Record<typeof mode, { title: string; description: string; path: string; robots: string }> = {
    explore: {
      title: 'Explore Archive | InkPress&Co',
      description: 'Browse the complete public archive of independent essays, journalism, literary criticism, and commentary on InkPress&Co.',
      path: '/explore',
      robots: 'index, follow',
    },
    trending: {
      title: 'Trending Essays | InkPress&Co',
      description: 'Discover the most-read and widely discussed essays and commentary currently trending on InkPress&Co.',
      path: '/trending',
      robots: 'index, follow',
    },
    latest: {
      title: 'Latest Publications | InkPress&Co',
      description: 'Read the newest essays, criticism, and journalism freshly published by InkPress&Co contributors.',
      path: '/latest',
      robots: 'index, follow',
    },
    featured: {
      title: 'Featured Essays | InkPress&Co',
      description: 'Curated long-form essays and literary commentary highlighted for depth, clarity, and original perspective.',
      path: '/featured',
      robots: 'index, follow',
    },
    search: {
      title: q ? `Search: ${q} | InkPress&Co` : 'Search Archive | InkPress&Co',
      description: 'Search InkPress&Co essays, topics, tags, and contributors.',
      path: '/search',
      robots: 'noindex, follow',
    },
    following: {
      title: 'Following Feed | InkPress&Co',
      description: 'Personal reading feed of authors you follow on InkPress&Co.',
      path: '/following',
      robots: 'noindex, nofollow',
    },
  };
  usePageSeo(seoByMode[mode]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="pb-8 border-b border-line">
        <p className="text-xs font-medium text-ink-muted">{meta.kicker}</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">{meta.heading}</h1>
        <p className="mt-2 text-sm text-ink-secondary max-w-2xl">{meta.desc}</p>
      </div>

      {mode === 'following' && !user ? (
        <div className="my-12 p-8 rounded-xl border border-line bg-surface text-center max-w-lg mx-auto">
          <h2 className="font-serif text-2xl font-semibold">Sign in to view your Following feed</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Follow writers you admire to collect their latest essays in one quiet reading stream.
          </p>
          <button
            type="button"
            onClick={() => openAuthPrompt('Sign in to follow authors and build a personal reading feed.')}
            className="mt-5 px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            Sign In or Join Free
          </button>
        </div>
      ) : (
        <>
          {/* Filter Toolbar */}
          <div className="py-6 flex flex-wrap items-center gap-3 border-b border-line/80">
            <input
              type="search"
              value={q}
              onChange={(e) => updateFilter('q', e.target.value)}
              placeholder="Filter by keyword..."
              aria-label="Filter articles by keyword"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm w-full sm:w-64"
            />
            <select
              value={category}
              onChange={(e) => updateFilter('category', e.target.value)}
              aria-label="Filter by category"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <select
              value={tag}
              onChange={(e) => updateFilter('tag', e.target.value)}
              aria-label="Filter by tag"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              <option value="">All Tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.slug}>#{t.name}</option>
              ))}
            </select>
            <select
              value={dateRange}
              onChange={(e) => updateFilter('dateRange', e.target.value)}
              aria-label="Filter by publication date"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              <option value="all">Any Time</option>
              <option value="week">Past Week</option>
              <option value="month">Past Month</option>
              <option value="year">Past Year</option>
            </select>
            <select
              value={sort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              aria-label="Sort order"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="popular">Most Popular</option>
            </select>
            <span className="ml-auto text-xs font-mono tabular-nums text-ink-muted">
              {total} {total === 1 ? 'essay' : 'essays'}
            </span>
          </div>

          {loading ? (
            <div className="py-16 text-center text-sm text-ink-muted">Searching archive...</div>
          ) : articles.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-serif text-xl text-ink-body">
                No published essays matched your current filters.
              </p>
              <button
                type="button"
                onClick={() => setSearchParams(new URLSearchParams())}
                className="mt-4 px-4 py-2 rounded-lg border border-line-strong text-sm hover:bg-soft"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {articles.map((art) => (
                <ArticleCard
                  key={art.id}
                  article={art}
                  onBookmarkChanged={(id, bookmarked) =>
                    setArticles((prev) => prev.map((a) => (a.id === id ? { ...a, isBookmarked: bookmarked } : a)))
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CategoriesPage() {
  const { user, openAuthPrompt } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);

  usePageSeo({
    title: 'Categories & Topics | InkPress&Co',
    description: 'Explore InkPress&Co essays, journalism, book reviews, literary criticism, philosophy, culture, interviews, and opinions organized by subject.',
    path: '/categories',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Topics', path: '/categories' },
    ]),
  });

  useEffect(() => {
    Promise.all([
      apiFetch<{ categories: Category[] }>('/api/categories'),
      apiFetch<{ tags: Tag[] }>('/api/tags'),
    ])
      .then(([cRes, tRes]) => {
        setCategories(cRes.categories);
        setTags(tRes.tags);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleFollowCategory = async (catId: number) => {
    if (!user) {
      openAuthPrompt('Sign in free to follow categories and personalize your reading experience.');
      return;
    }
    const res = await apiFetch<{ following: boolean }>(`/api/categories/${catId}/follow`, {
      method: 'POST',
    });
    setCategories((prev) => prev.map((c) => (c.id === catId ? { ...c, isFollowing: res.following } : c)));
  };

  const sectionRank = new Map(EDITORIAL_SECTIONS.map((s, idx) => [s.slug, idx]));
  const orderedCategories = [...categories].sort((a, b) => {
    const ra = sectionRank.has(a.slug) ? sectionRank.get(a.slug)! : 100;
    const rb = sectionRank.has(b.slug) ? sectionRank.get(b.slug)! : 100;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Topics' }]} className="mb-4" />
      <div className="pb-8 border-b border-line">
        <p className="text-xs font-medium text-ink-muted">Editorial Subjects</p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">Categories &amp; Topics</h1>
        <p className="mt-2 text-sm text-ink-secondary max-w-2xl">
          Follow disciplines that interest you or browse every essay, report, review, and interview by subject and tag.
        </p>
      </div>

      {loading ? (
        <div className="py-14 text-center text-sm text-ink-muted">Loading categories...</div>
      ) : (
        <>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {orderedCategories.map((cat) => (
              <div
                key={cat.id}
                className="p-6 rounded-xl border border-line bg-surface flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/categories/${cat.slug}`}
                      className="font-serif text-xl font-semibold hover:text-accent"
                    >
                      {cat.name}
                    </Link>
                    <span className="text-xs font-mono tabular-nums text-ink-muted">
                      {cat.articleCount || 0} essays
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    {cat.description}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-line/70 flex items-center justify-between">
                  <Link
                    to={`/categories/${cat.slug}`}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    Browse category →
                  </Link>
                  <button
                    type="button"
                    onClick={() => toggleFollowCategory(cat.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                      cat.isFollowing
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-line-strong text-ink-secondary hover:bg-soft'
                    }`}
                  >
                    {cat.isFollowing ? 'Following' : 'Follow'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-14 pt-8 border-t border-line">
            <h2 className="font-serif text-2xl font-semibold">All Index Tags</h2>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {tags.map((t) => (
                <Link
                  key={t.id}
                  to={`/tags/${t.slug}`}
                  className="text-ink-body hover:text-accent hover:underline"
                >
                  #{t.name} <span className="text-xs font-mono text-ink-subtle">({t.articleCount || 0})</span>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function TaxonomyDetailPage({ kind }: { kind: 'category' | 'tag' }) {
  const { slug } = useParams();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    const url = kind === 'category' ? `/api/categories/${slug}` : `/api/tags/${slug}`;
    apiFetch<any>(url)
      .then((res) => {
        if (kind === 'category') {
          setTitle(res.category.name);
          setDescription(res.category.description || '');
        } else {
          setTitle(`#${res.tag.name}`);
          setDescription(`Essays tagged with #${res.tag.name}`);
        }
        setArticles(res.articles || []);
      })
      .finally(() => setLoading(false));
  }, [kind, slug]);

  const currentPath = kind === 'category' ? `/categories/${slug || ''}` : `/tags/${slug || ''}`;
  usePageSeo({
    title: title
      ? `${title} — ${kind === 'category' ? 'Topic' : 'Tag'} | InkPress&Co`
      : `${slug || 'Topic'} | InkPress&Co`,
    description:
      description ||
      `Read published essays filed under ${title || slug} on InkPress&Co.`,
    path: currentPath,
    robots: !loading && articles.length === 0 ? 'noindex, follow' : 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Topics', path: '/categories' },
      { name: title || slug || 'Section', path: currentPath },
    ]),
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Topics', to: '/categories' },
          { label: title || slug || 'Section' },
        ]}
        className="mb-4"
      />
      <div className="pb-8 border-b border-line">
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">{title || slug}</h1>
        {description && <p className="mt-2 text-sm text-ink-secondary max-w-2xl">{description}</p>}
      </div>

      {loading ? (
        <div className="py-14 text-center text-sm text-ink-muted">Loading articles...</div>
      ) : articles.length === 0 ? (
        <div className="py-14 text-center space-y-4">
          <p className="text-sm text-ink-muted">No published essays in this section yet.</p>
          <div className="flex flex-wrap justify-center gap-3 text-xs font-medium">
            <Link to="/explore" className="text-accent hover:underline">Explore Archive →</Link>
            <Link to="/write" className="text-accent hover:underline">Write the first piece →</Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {articles.map((art) => (
            <ArticleCard key={art.id} article={art} />
          ))}
        </div>
      )}

      <div className="mt-12 pt-8 border-t border-line">
        <h2 className="font-serif text-lg font-semibold mb-3">Explore Editorial Sections</h2>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {EDITORIAL_SECTIONS.map((sec) => (
            <Link
              key={sec.slug}
              to={`/categories/${sec.slug}`}
              className={sec.slug === slug ? 'text-accent font-semibold underline' : 'text-ink-secondary hover:text-accent hover:underline'}
            >
              {sec.name}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BookmarksAndHistoryPage({ mode }: { mode: 'bookmarks' | 'history' }) {
  const { user, openAuthPrompt } = useAuth();
  const [articles, setArticles] = useState<Article[]>([]);
  const [historyItems, setHistoryItems] = useState<Array<{ id: number; progressPercent: number; lastReadAt: string; article: Article }>>([]);
  const [loading, setLoading] = useState(true);

  usePageSeo({
    title: mode === 'bookmarks' ? 'Saved Bookmarks | InkPress&Co' : 'Reading History | InkPress&Co',
    description: 'Your personal saved library and reading progress on InkPress&Co.',
    path: mode === 'bookmarks' ? '/bookmarks' : '/reading-history',
    robots: 'noindex, nofollow',
  });

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    if (mode === 'bookmarks') {
      apiFetch<{ articles: Article[] }>('/api/bookmarks')
        .then((r) => setArticles(r.articles))
        .finally(() => setLoading(false));
    } else {
      apiFetch<{ history: typeof historyItems }>('/api/reading-history')
        .then((r) => setHistoryItems(r.history))
        .finally(() => setLoading(false));
    }
  }, [mode, user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">
          {mode === 'bookmarks' ? 'Saved Bookmarks' : 'Reading History'}
        </h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Create a free account or sign in to preserve bookmarks and track your reading progress across sessions.
        </p>
        <button
          type="button"
          onClick={() => openAuthPrompt()}
          className="mt-5 px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-line">
        <div>
          <p className="text-xs font-medium text-ink-muted">Personal Library</p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
            {mode === 'bookmarks' ? 'Bookmarked Essays' : 'Reading History'}
          </h1>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/bookmarks" className={mode === 'bookmarks' ? 'font-semibold underline' : 'text-ink-muted hover:underline'}>
            Bookmarks
          </Link>
          <Link to="/reading-history" className={mode === 'history' ? 'font-semibold underline' : 'text-ink-muted hover:underline'}>
            Reading History
          </Link>
          <Link to="/collections/my" className="text-ink-muted hover:underline">
            My Collections
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="py-14 text-center text-sm text-ink-muted">Loading your library...</div>
      ) : mode === 'bookmarks' ? (
        articles.length === 0 ? (
          <div className="py-16 text-center text-sm text-ink-muted">
            No bookmarks yet. Save any essay while reading to find it here.
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {articles.map((art) => (
              <ArticleCard
                key={art.id}
                article={art}
                onBookmarkChanged={(id, bookmarked) => {
                  if (!bookmarked) setArticles((prev) => prev.filter((a) => a.id !== id));
                }}
              />
            ))}
          </div>
        )
      ) : historyItems.length === 0 ? (
        <div className="py-16 text-center text-sm text-ink-muted">
          Your reading history is empty. Start reading an essay to continue where you left off.
        </div>
      ) : (
        <div className="mt-6 divide-y divide-line">
          {historyItems.map((item) => (
            <div key={item.id} className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <Link
                  to={`/blog/${item.article.slug}`}
                  className="font-serif text-xl font-semibold hover:text-accent"
                >
                  {item.article.title}
                </Link>
                <p className="mt-1 text-xs text-ink-muted">
                  Last read {formatEditorialDate(item.lastReadAt)} · {item.article.readingTimeMinutes} min read
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className="text-xs font-mono tabular-nums text-ink-secondary">
                  {item.progressPercent}% read
                </span>
                <Link
                  to={`/blog/${item.article.slug}`}
                  className="px-3.5 py-1.5 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
                >
                  Continue Reading
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CollectionsPage({ personal = false }: { personal?: boolean }) {
  const { user, openAuthPrompt } = useAuth();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [error, setError] = useState('');

  usePageSeo({
    title: personal ? 'My Reading Collections | InkPress&Co' : 'Community Reading Collections | InkPress&Co',
    description: personal
      ? 'Manage your curated reading lists on InkPress&Co.'
      : 'Browse curated reading collections assembled by InkPress&Co readers and contributors.',
    path: personal ? '/collections/my' : '/collections',
    robots: personal ? 'noindex, nofollow' : 'index, follow',
  });

  const loadCollections = async () => {
    setLoading(true);
    try {
      const url = personal ? '/api/collections/my' : '/api/collections';
      const res = await apiFetch<{ collections: Collection[] }>(url);
      setCollections(res.collections);
    } catch {
      setCollections([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (personal && !user) {
      setLoading(false);
      return;
    }
    loadCollections();
  }, [personal, user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ collection: Collection }>('/api/collections', {
        method: 'POST',
        body: JSON.stringify({ title, description, isPublic }),
      });
      setCollections((prev) => [res.collection, ...prev]);
      setTitle('');
      setDescription('');
    } catch (err: any) {
      setError(err.message || 'Unable to create collection.');
    }
  };

  const handleRemoveArticle = async (collectionId: number, articleId: number) => {
    await apiFetch(`/api/collections/${collectionId}/articles/${articleId}`, { method: 'DELETE' });
    setCollections((prev) =>
      prev.map((c) =>
        c.id === collectionId ? { ...c, articles: c.articles.filter((a) => a.id !== articleId) } : c,
      ),
    );
  };

  if (personal && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">My Reading Collections</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Sign in free to curate public or private reading lists.
        </p>
        <button
          type="button"
          onClick={() => openAuthPrompt()}
          className="mt-5 px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-line">
        <div>
          <p className="text-xs font-medium text-ink-muted">Curated Reading Lists</p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
            {personal ? 'My Reading Collections' : 'Community Reading Collections'}
          </h1>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/collections" className={!personal ? 'font-semibold underline' : 'text-ink-muted hover:underline'}>
            Public Collections
          </Link>
          {user && (
            <Link to="/collections/my" className={personal ? 'font-semibold underline' : 'text-ink-muted hover:underline'}>
              My Collections
            </Link>
          )}
        </div>
      </div>

      {personal && user && (
        <form
          onSubmit={handleCreate}
          className="mt-8 p-6 rounded-xl border border-line bg-surface space-y-4 max-w-2xl"
        >
          <h2 className="font-serif text-xl font-semibold">Create New Collection</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Collection title"
              className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
            <label className="flex items-center gap-2 text-sm text-ink-secondary">
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
              Publicly visible collection
            </label>
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief curatorial note describing this list..."
            rows={2}
            className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Create Collection
          </button>
        </form>
      )}

      {loading ? (
        <div className="py-14 text-center text-sm text-ink-muted">Loading collections...</div>
      ) : collections.length === 0 ? (
        <div className="py-14 text-center text-sm text-ink-muted">No collections created yet.</div>
      ) : (
        <div className="mt-10 space-y-12">
          {collections.map((col) => (
            <section key={col.id} className="pb-10 border-b border-line last:border-b-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-serif text-2xl font-semibold">{col.title}</h2>
                  {col.curator && (
                    <p className="text-xs text-ink-muted mt-1">
                      Curated by{' '}
                      <Link to={`/author/${col.curator.username}`} className="hover:underline font-medium">
                        {col.curator.displayName}
                      </Link>
                    </p>
                  )}
                </div>
                <span className="text-xs font-mono tabular-nums text-ink-muted">
                  {col.articles.length} {col.articles.length === 1 ? 'essay' : 'essays'}
                </span>
              </div>
              {col.description && (
                <p className="mt-2 text-sm text-ink-secondary max-w-2xl">{col.description}</p>
              )}

              {col.articles.length > 0 && (
                <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
                  {col.articles.map((art) => (
                    <div key={art.id} className="relative">
                      <ArticleCard article={art} />
                      {personal && (
                        <button
                          type="button"
                          onClick={() => handleRemoveArticle(col.id, art.id)}
                          aria-label={`Remove ${art.title} from ${col.title}`}
                          className="mt-2 inline-flex items-center gap-1 text-xs text-red-700 dark:text-red-400 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove from list
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

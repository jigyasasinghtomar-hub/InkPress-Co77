import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, PenSquare } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, Category, PublicUser, Tag } from '../types';
import { ArticleCard, formatEditorialDate } from '../components/ArticleCard';
import { ResilientImage } from '../components/ResilientImage';
import { useAuth } from '../context/AuthContext';
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  HOME_DESCRIPTION,
  HOME_TITLE,
  usePageSeo,
} from '../lib/seo';

export function HomePage() {
  const { user } = useAuth();

  usePageSeo({
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    path: '/',
    robots: 'index, follow',
    jsonLd: [buildOrganizationJsonLd(), buildWebSiteJsonLd()],
  });
  const [featured, setFeatured] = useState<Article[]>([]);
  const [latestArticles, setLatestArticles] = useState<Article[]>([]);
  const [feedArticles, setFeedArticles] = useState<Article[]>([]);
  const [editorsPicks, setEditorsPicks] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [authors, setAuthors] = useState<PublicUser[]>([]);
  const [activeTab, setActiveTab] = useState<'latest' | 'trending' | 'editors-picks'>('latest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Newsletter form
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterFreq, setNewsletterFreq] = useState<'weekly' | 'monthly'>('weekly');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const [newsletterErr, setNewsletterErr] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        setLoading(true);
        const [featRes, latestRes, picksRes, catRes, tagRes, authRes] = await Promise.all([
          apiFetch<{ articles: Article[] }>('/api/articles?tab=featured&limit=4'),
          apiFetch<{ articles: Article[] }>('/api/articles?tab=latest&limit=8'),
          apiFetch<{ articles: Article[] }>('/api/articles?tab=editors-picks&limit=4'),
          apiFetch<{ categories: Category[] }>('/api/categories'),
          apiFetch<{ tags: Tag[] }>('/api/tags'),
          apiFetch<{ authors: PublicUser[] }>('/api/authors'),
        ]);
        if (!active) return;
        setFeatured(featRes.articles);
        setLatestArticles(latestRes.articles);
        setEditorsPicks(picksRes.articles);
        setCategories(catRes.categories);
        setTags(tagRes.tags);
        setAuthors(authRes.authors.slice(0, 4));
      } catch (err: any) {
        if (active) setError(err.message || 'Unable to load the frontpage.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadTab() {
      try {
        const res = await apiFetch<{ articles: Article[] }>(`/api/articles?tab=${activeTab}&limit=6`);
        if (active) setFeedArticles(res.articles);
      } catch {
        // Ignored cleanly
      }
    }
    loadTab();
    return () => {
      active = false;
    };
  }, [activeTab]);

  const handleBookmarkUpdate = (articleId: number, bookmarked: boolean) => {
    const patch = (list: Article[]) =>
      list.map((a) => (a.id === articleId ? { ...a, isBookmarked: bookmarked } : a));
    setFeatured(patch);
    setLatestArticles(patch);
    setFeedArticles(patch);
    setEditorsPicks(patch);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterErr('');
    setNewsletterMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter/subscribe', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail, frequency: newsletterFreq }),
      });
      setNewsletterMsg(res.message);
      setNewsletterEmail('');
    } catch (err: any) {
      setNewsletterErr(err.message || 'Subscription failed.');
    }
  };

  // Show featured lead story if explicitly marked, otherwise promote the latest real published article
  const leadStory = featured[0] || latestArticles[0];
  const secondaryFeatured = featured.length > 1
    ? featured.slice(1, 4)
    : latestArticles.filter((a) => a.id !== leadStory?.id).slice(0, 3);
  const displayFeed = feedArticles.filter(
    (a) => a.id !== leadStory?.id && !secondaryFeatured.some((s) => s.id === a.id),
  );

  const editionDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div>
      {/* Broadsheet Masthead */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-10 pb-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 pb-6 border-b-2 border-accent">
          <div>
            <p className="text-xs font-medium text-ink-muted">
              {editionDate}
            </p>
            <h1 className="mt-1.5 font-serif text-3xl sm:text-5xl font-bold tracking-tight text-ink">
              Independent Essays, Journalism &amp; Literary Criticism
            </h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/write"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <PenSquare className="w-4 h-4" />
              {user ? 'Write an Article' : 'Publish on InkPress&Co'}
            </Link>
          </div>
        </div>

        {/* Lead Story */}
        {loading ? (
          <div className="py-20 text-center text-sm text-ink-muted">Loading current edition...</div>
        ) : error ? (
          <div className="py-12 text-center text-sm text-red-700 dark:text-red-400">{error}</div>
        ) : leadStory ? (
          <article className="mt-10 p-6 sm:p-8 rounded-md bg-surface border border-line shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-7">
              <Link
                to={`/blog/${leadStory.slug}`}
                className="block aspect-[16/10] overflow-hidden rounded-sm bg-footer group"
              >
                <ResilientImage
                  src={leadStory.coverImage}
                  alt={leadStory.coverAlt || `${leadStory.title} — featured cover photograph`}
                  fallbackTitle={leadStory.title}
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              </Link>
              {leadStory.coverCaption && (
                <p className="mt-2 font-serif text-xs italic text-ink-muted">
                  {leadStory.coverCaption}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  {leadStory.categories?.[0] && (
                    <>
                      <Link
                        to={`/categories/${leadStory.categories[0].slug}`}
                        className="font-semibold text-accent hover:underline"
                      >
                        {leadStory.categories[0].name}
                      </Link>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <time dateTime={leadStory.publishedAt || leadStory.createdAt}>
                    {formatEditorialDate(leadStory.publishedAt || leadStory.createdAt)}
                  </time>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{leadStory.readingTimeMinutes} min read</span>
                </div>

                <Link to={`/blog/${leadStory.slug}`} className="block mt-3 group">
                  <h2 className="font-serif text-3xl sm:text-[40px] font-bold leading-[1.15] tracking-tight text-ink group-hover:text-accent transition-colors">
                    {leadStory.title}
                  </h2>
                </Link>

                <p className="mt-4 text-[17px] leading-relaxed text-ink-secondary">
                  {leadStory.subtitle || leadStory.excerpt}
                </p>
              </div>

              <div className="mt-8 pt-5 border-t border-line flex items-center justify-between gap-4">
                {leadStory.author && (
                  <Link
                    to={`/author/${leadStory.author.username}`}
                    className="flex items-center gap-3 group"
                  >
                    <ResilientImage
                      src={leadStory.author.avatarUrl}
                      alt={`Portrait of ${leadStory.author.displayName}`}
                      fallbackTitle={leadStory.author.displayName}
                      isAvatar
                      className="w-9 h-9 rounded-sm object-cover text-sm"
                    />
                    <div>
                      <p className="text-sm font-semibold text-ink group-hover:underline">
                        {leadStory.author.displayName}
                      </p>
                      <p className="text-xs text-ink-muted">@{leadStory.author.username}</p>
                    </div>
                  </Link>
                )}

                <Link
                  to={`/blog/${leadStory.slug}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline whitespace-nowrap"
                >
                  Read Article <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </article>
        ) : (
          <div className="py-20 border-b border-line text-center max-w-xl mx-auto">
            <h2 className="font-serif text-3xl font-semibold text-ink">
              Ready for the first edition
            </h2>
            <p className="mt-3 text-base text-ink-secondary">
              No articles have been published yet. Contribute original essays, reporting, or commentary directly to the archive.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/write"
                className="px-5 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium"
              >
                Write the First Essay
              </Link>
              <Link
                to="/ai-assistant"
                className="px-5 py-2.5 rounded-md border border-line-strong text-sm font-medium hover:bg-hover"
              >
                Draft with Gemini
              </Link>
            </div>
          </div>
        )}

        {/* Secondary Featured Row */}
        {secondaryFeatured.length > 0 && (
          <div className="mt-14 pt-8 border-t border-line grid grid-cols-1 md:grid-cols-3 gap-8">
            {secondaryFeatured.map((art) => (
              <ArticleCard key={art.id} article={art} onBookmarkChanged={handleBookmarkUpdate} />
            ))}
          </div>
        )}
      </section>

      {/* Main Feed + Editorial Sidebar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-t-2 border-accent pt-4">
              <h2 className="font-serif text-2xl font-bold">From the Archive</h2>
              <div className="flex items-center gap-5 text-sm">
                {(
                  [
                    ['latest', 'Latest'],
                    ['trending', 'Most Read'],
                    ['editors-picks', 'Selections'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`pb-1 transition-colors whitespace-nowrap ${
                      activeTab === key
                        ? 'font-semibold text-ink border-b-2 border-accent'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {displayFeed.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                {displayFeed.map((art) => (
                  <ArticleCard key={art.id} article={art} onBookmarkChanged={handleBookmarkUpdate} />
                ))}
              </div>
            ) : (
              <p className="mt-8 text-sm text-ink-muted">
                More essays will appear here as contributors publish new work.
              </p>
            )}

            <div className="mt-8 flex items-center justify-between gap-4 flex-wrap">
              <Link
                to="/explore"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
              >
                Browse full archive <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/ai-assistant"
                className="text-sm text-ink-secondary hover:text-ink hover:underline"
              >
                Open Google Gemini Assistant →
              </Link>
            </div>
          </div>

          {/* Right Rail */}
          <aside className="lg:col-span-4 space-y-10">
            {editorsPicks.length > 0 && (
              <div className="border-t-2 border-accent pt-4">
                <h3 className="font-serif text-xl font-bold pb-2">Editor&apos;s Selections</h3>
                <div>
                  {editorsPicks.map((art) => (
                    <ArticleCard
                      key={art.id}
                      article={art}
                      variant="compact"
                      onBookmarkChanged={handleBookmarkUpdate}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="p-5 rounded-md bg-surface border border-line border-t-2 border-t-accent">
              <h3 className="font-serif text-xl font-bold pb-2">Topics</h3>
              <div className="divide-y divide-line">
                {categories.slice(0, 8).map((cat) => (
                  <Link
                    key={cat.id}
                    to={`/categories/${cat.slug}`}
                    className="flex items-center justify-between py-2.5 text-sm hover:text-accent transition-colors"
                  >
                    <span className="font-medium">{cat.name}</span>
                    <span className="text-xs font-mono tabular-nums text-ink-muted">
                      {cat.articleCount || 0}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {tags.length > 0 && (
              <div className="border-t border-line pt-5">
                <h3 className="font-sans text-xs font-semibold tracking-wide text-ink-muted mb-3">
                  Index Tags
                </h3>
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  {tags.map((tag) => (
                    <Link
                      key={tag.id}
                      to={`/tags/${tag.slug}`}
                      className="text-ink-body hover:text-accent hover:underline"
                    >
                      #{tag.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>

      {/* Real Authors Directory Preview */}
      {authors.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12">
          <div className="flex items-end justify-between gap-4 border-t-2 border-accent pt-4 mb-8">
            <h2 className="font-serif text-2xl font-bold">Contributors</h2>
            <Link to="/authors" className="text-sm font-medium text-accent hover:underline">
              All authors
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {authors.map((author) => (
              <Link
                key={author.id}
                to={`/author/${author.username}`}
                className="group flex flex-col justify-between pb-5 border-b border-line"
              >
                <div>
                  <div className="flex items-center gap-3">
                    <ResilientImage
                      src={author.avatarUrl}
                      alt={`Portrait of ${author.displayName}`}
                      fallbackTitle={author.displayName}
                      isAvatar
                      className="w-11 h-11 rounded-sm object-cover text-base shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="font-serif text-lg font-semibold text-ink group-hover:text-accent truncate">
                        {author.displayName}
                      </h3>
                      <p className="text-xs text-ink-muted truncate">@{author.username}</p>
                    </div>
                  </div>
                  {author.bio && (
                    <p className="mt-3 text-sm leading-relaxed text-ink-secondary line-clamp-2">
                      {author.bio}
                    </p>
                  )}
                </div>
                <p className="mt-3 text-xs text-ink-muted tabular-nums">
                  {author.articleCount || 0} {author.articleCount === 1 ? 'article' : 'articles'}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Editorial Dispatch Newsletter */}
      <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-10">
        <div className="border-t-2 border-accent pt-10 pb-8 bg-soft px-6 sm:px-10 rounded-sm">
          <div className="max-w-2xl">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-ink">
              The InkPress&amp;Co Dispatch
            </h2>
            <p className="mt-2 text-sm sm:text-base text-ink-secondary">
              Receive new essays and reading recommendations directly in your inbox. Free, ad-free, unsubscribe anytime.
            </p>

            <form onSubmit={handleNewsletter} className="mt-6 flex flex-col sm:flex-row gap-3">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@example.com"
                aria-label="Email address for newsletter"
                className="flex-1 px-4 py-2.5 rounded-md border border-line-strong bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              <select
                value={newsletterFreq}
                onChange={(e) => setNewsletterFreq(e.target.value as 'weekly' | 'monthly')}
                aria-label="Digest frequency"
                className="px-4 py-2.5 rounded-md border border-line-strong bg-surface text-sm"
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
              >
                Subscribe
              </button>
            </form>

            {newsletterMsg && (
              <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">{newsletterMsg}</p>
            )}
            {newsletterErr && (
              <p className="mt-3 text-sm text-red-700 dark:text-red-400">{newsletterErr}</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

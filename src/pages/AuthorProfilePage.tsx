import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Edit3, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, PublicUser } from '../types';
import { ResilientImage } from '../components/ResilientImage';
import { ArticleCard } from '../components/ArticleCard';
import { DeleteArticleModal } from '../components/DeleteArticleModal';
import { useAuth } from '../context/AuthContext';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { buildBreadcrumbJsonLd, SITE_NAME, SITE_URL, usePageSeo } from '../lib/seo';

export function AuthorsDirectoryPage() {
  const { user, openAuthPrompt } = useAuth();
  const [authors, setAuthors] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);

  usePageSeo({
    title: 'Authors & Contributors | InkPress&Co',
    description: 'Meet the independent writers, researchers, and essayists contributing original work to InkPress&Co.',
    path: '/authors',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Authors', path: '/authors' },
    ]),
  });

  useEffect(() => {
    apiFetch<{ authors: PublicUser[] }>('/api/authors')
      .then((res) => setAuthors(res.authors))
      .finally(() => setLoading(false));
  }, []);

  const toggleFollow = async (authorId: number) => {
    if (!user) {
      openAuthPrompt('Sign in to follow authors.');
      return;
    }
    const res = await apiFetch<{ following: boolean }>(`/api/authors/${authorId}/follow`, {
      method: 'POST',
    });
    setAuthors((prev) =>
      prev.map((a) =>
        a.id === authorId
          ? {
              ...a,
              isFollowing: res.following,
              followerCount: (a.followerCount || 0) + (res.following ? 1 : -1),
            }
          : a,
      ),
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Authors' }]} className="mb-4" />
      <div className="pb-6 border-b-2 border-accent">
        <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">Authors</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Writers, researchers, and contributors publishing on InkPress&amp;Co.
        </p>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-ink-muted">Loading directory...</div>
      ) : authors.length === 0 ? (
        <div className="py-20 text-center max-w-md mx-auto">
          <h2 className="font-serif text-2xl font-semibold">No contributor profiles yet</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Create an account and publish an article to appear in the InkPress&amp;Co author directory.
          </p>
          <Link
            to="/write"
            className="mt-5 inline-block px-5 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium"
          >
            Write an Article
          </Link>
        </div>
      ) : (
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {authors.map((a) => (
            <div
              key={a.id}
              className="pb-6 border-b border-line flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/author/${a.username}`} className="flex items-center gap-3 min-w-0">
                    <ResilientImage
                      src={a.avatarUrl}
                      alt={`Portrait of ${a.displayName}`}
                      fallbackTitle={a.displayName}
                      isAvatar
                      className="w-12 h-12 rounded-sm object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-serif text-lg font-semibold hover:underline truncate">{a.displayName}</h2>
                      <p className="text-xs text-ink-muted truncate">@{a.username}</p>
                    </div>
                  </Link>
                  {user?.id !== a.id && (
                    <button
                      type="button"
                      onClick={() => toggleFollow(a.id)}
                      className={`px-3 py-1 rounded-md text-xs font-medium border shrink-0 ${
                        a.isFollowing
                          ? 'border-accent text-accent'
                          : 'border-line-strong hover:bg-hover'
                      }`}
                    >
                      {a.isFollowing ? 'Following' : 'Follow'}
                    </button>
                  )}
                </div>
                {a.bio && (
                  <p className="mt-3 text-sm leading-relaxed text-ink-secondary line-clamp-3">
                    {a.bio}
                  </p>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                <span>
                  {a.articleCount || 0} {a.articleCount === 1 ? 'article' : 'articles'} · {a.followerCount || 0} followers
                </span>
                <Link to={`/author/${a.username}`} className="text-accent hover:underline font-medium">
                  View profile →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AuthorProfilePage() {
  const { username } = useParams();
  const { user, openAuthPrompt } = useAuth();
  const [author, setAuthor] = useState<PublicUser | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [subEmail, setSubEmail] = useState('');
  const [subMsg, setSubMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!username) return;
    setLoading(true);
    apiFetch<{ author: PublicUser; articles: Article[] }>(`/api/authors/${username}`)
      .then((res) => {
        setAuthor(res.author);
        setArticles(res.articles);
      })
      .catch(() => setAuthor(null))
      .finally(() => setLoading(false));
  }, [username]);

  const toggleFollow = async () => {
    if (!user) {
      openAuthPrompt('Sign in to follow this author.');
      return;
    }
    if (!author) return;
    const res = await apiFetch<{ following: boolean }>(`/api/authors/${author.id}/follow`, {
      method: 'POST',
    });
    setAuthor({
      ...author,
      isFollowing: res.following,
      followerCount: (author.followerCount || 0) + (res.following ? 1 : -1),
    });
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!author) return;
    const res = await apiFetch<{ message: string }>('/api/newsletter/subscribe', {
      method: 'POST',
      body: JSON.stringify({ email: subEmail, authorId: author.id }),
    });
    setSubMsg(res.message);
    setSubEmail('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiFetch(`/api/articles/${deleteTarget.id}`, { method: 'DELETE' });
      setArticles((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err: any) {
      setDeleteError(err?.message || 'Unable to delete article.');
    } finally {
      setDeleting(false);
    }
  };

  usePageSeo(
    author
      ? {
          title: `${author.displayName} — Author Profile | InkPress&Co`,
          description:
            author.bio?.trim() ||
            `Read published essays and articles by ${author.displayName} on InkPress&Co.`,
          path: `/author/${author.username}`,
          robots: 'index, follow',
          ogType: 'profile',
          image: author.avatarUrl || undefined,
          imageAlt: `Portrait of ${author.displayName}`,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'ProfilePage',
              url: `${SITE_URL}/author/${author.username}`,
              mainEntity: {
                '@type': 'Person',
                name: author.displayName,
                alternateName: `@${author.username}`,
                description: author.bio || undefined,
                url: `${SITE_URL}/author/${author.username}`,
                worksFor: {
                  '@type': 'Organization',
                  name: SITE_NAME,
                  url: `${SITE_URL}/`,
                },
              },
            },
            buildBreadcrumbJsonLd([
              { name: 'Home', path: '/' },
              { name: 'Authors', path: '/authors' },
              { name: author.displayName, path: `/author/${author.username}` },
            ]),
          ],
        }
      : !loading
        ? {
            title: 'Author Not Found | InkPress&Co',
            description: 'The requested author profile could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
          }
        : null,
  );

  if (loading) return <div className="py-20 text-center text-sm text-ink-muted">Loading profile...</div>;
  if (!author) return <div className="py-20 text-center text-sm text-ink-muted">Author not found.</div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Authors', to: '/authors' },
          { label: author.displayName },
        ]}
        className="mb-4"
      />
      <div className="pb-8 border-b-2 border-accent">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-5">
            <ResilientImage
              src={author.avatarUrl}
              alt={`Portrait of ${author.displayName}`}
              fallbackTitle={author.displayName}
              isAvatar
              className="w-20 h-20 rounded-sm object-cover text-2xl shrink-0"
            />
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold">{author.displayName}</h1>
              <p className="text-sm text-ink-muted mt-0.5">@{author.username}</p>
              {author.bio && (
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary max-w-2xl">
                  {author.bio}
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
                <span>{articles.length} {articles.length === 1 ? 'article' : 'articles'}</span>
                <span>{author.followerCount || 0} followers</span>
                <span>{author.followingCount || 0} following</span>
                {author.socialLinks?.website && (
                  <a href={author.socialLinks.website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
                    Website
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            {user?.id !== author.id && (
              <button
                type="button"
                onClick={toggleFollow}
                className={`px-5 py-2.5 rounded-md text-sm font-medium ${
                  author.isFollowing
                    ? 'border border-line-strong'
                    : 'bg-accent text-accent-fg'
                }`}
              >
                {author.isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
            {user?.id === author.id && (
              <>
                <Link
                  to="/dashboard/articles"
                  className="px-4 py-2 rounded-md border border-line-strong text-sm font-medium hover:bg-soft"
                >
                  Manage Articles
                </Link>
                <Link
                  to="/settings/profile"
                  className="px-4 py-2 rounded-md border border-line-strong text-sm font-medium hover:bg-soft"
                >
                  Edit Profile
                </Link>
              </>
            )}
          </div>
        </div>

        <form onSubmit={handleSubscribe} className="mt-6 pt-5 border-t border-line flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-ink-secondary">
            Subscribe to {author.displayName}&apos;s new articles:
          </span>
          <input
            type="email"
            required
            value={subEmail}
            onChange={(e) => setSubEmail(e.target.value)}
            placeholder="you@example.com"
            className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-md border border-accent text-accent text-xs font-medium"
          >
            Subscribe
          </button>
          {subMsg && <span className="text-xs text-emerald-700 dark:text-emerald-400">{subMsg}</span>}
        </form>
      </div>

      <h2 className="mt-10 font-serif text-2xl font-bold">Published Articles</h2>
      {articles.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">No published articles yet.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {articles.map((art) => {
            const canManage = Boolean(user && (user.id === art.authorId || user.role === 'admin'));
            return (
              <div key={art.id} className="flex flex-col">
                <ArticleCard article={art} />
                {canManage && (
                  <div className="mt-2 flex items-center gap-2 text-xs">
                    <Link
                      to={`/edit/${art.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong hover:bg-soft"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget(art);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <DeleteArticleModal
          title={deleteTarget.title}
          deleting={deleting}
          error={deleteError}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}

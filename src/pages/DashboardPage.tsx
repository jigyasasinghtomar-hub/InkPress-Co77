import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Download, Edit3, PenSquare, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, PublicUser } from '../types';
import { formatEditorialDate } from '../components/ArticleCard';
import { DeleteArticleModal } from '../components/DeleteArticleModal';
import { useAuth } from '../context/AuthContext';

interface DashboardData {
  stats: {
    publishedCount: number;
    draftsCount: number;
    scheduledCount: number;
    archivedCount: number;
    totalViews: number;
    uniqueViewers: number;
    totalLikes: number;
    totalComments: number;
    followersCount: number;
    subscribersCount: number;
  };
  dailyViews: Array<{ date: string; views: number }>;
  articles: Article[];
  followers: PublicUser[];
  comments: Array<{
    id: number;
    content: string;
    createdAt: string;
    author: PublicUser | null;
    article: { title: string; slug: string } | null;
  }>;
  feedbackSummary?: {
    total: number;
    helpful: number;
    notHelpful: number;
    withNotes: number;
  };
  feedback?: Array<{
    id: number;
    isHelpful: boolean;
    note: string;
    createdAt: string;
    sender: PublicUser | null;
    article: { title: string; slug: string } | null;
  }>;
  subscribers: Array<{ id: number; email: string; frequency: string; createdAt: string }>;
}

export function DashboardPage({
  section = 'overview',
}: {
  section?: 'overview' | 'articles' | 'drafts' | 'scheduled' | 'analytics' | 'comments' | 'feedback' | 'newsletter';
}) {
  const { user, openAuthPrompt } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardData>('/api/dashboard/author');
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadDashboard();
  }, [user]);

  const handleDuplicate = async (articleId: number) => {
    await apiFetch(`/api/articles/${articleId}/duplicate`, { method: 'POST' });
    await loadDashboard();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiFetch(`/api/articles/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadDashboard();
    } catch (err: any) {
      setDeleteError(err?.message || 'Unable to delete article.');
    } finally {
      setDeleting(false);
    }
  };

  const exportCsvReport = () => {
    if (!data) return;
    const header = 'Title,Status,Views,Likes,Comments,Words,Published\n';
    const rows = data.articles
      .map(
        (a) =>
          `"${a.title.replace(/"/g, '""')}",${a.status},${a.viewsCount},${a.likesCount},${a.commentsCount},${a.wordCount},${a.publishedAt || ''}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'inkpress-author-analytics.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Author Dashboard</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Sign in free to manage your manuscripts, view reader analytics, and respond to comments.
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

  const navItems = [
    { key: 'overview', to: '/dashboard', label: 'Overview' },
    { key: 'articles', to: '/dashboard/articles', label: 'Published' },
    { key: 'drafts', to: '/dashboard/drafts', label: 'Drafts' },
    { key: 'scheduled', to: '/dashboard/scheduled', label: 'Scheduled' },
    { key: 'analytics', to: '/dashboard/analytics', label: 'Analytics' },
    { key: 'comments', to: '/dashboard/comments', label: 'Comments' },
    { key: 'feedback', to: '/dashboard/feedback', label: 'Feedback' },
    { key: 'newsletter', to: '/dashboard/newsletter', label: 'Subscribers' },
  ];

  const filteredArticles = (data?.articles || []).filter((a) => {
    if (section === 'articles') return a.status === 'published';
    if (section === 'drafts') return a.status === 'draft';
    if (section === 'scheduled') return a.status === 'scheduled';
    return true;
  });

  const maxDaily = Math.max(1, ...(data?.dailyViews || []).map((d) => d.views));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-line">
        <div>
          <p className="text-xs font-medium text-ink-muted">Writer&apos;s Studio</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold">Author Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(user.role === 'admin' || user.role === 'moderator') && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-accent text-accent text-xs font-medium hover:bg-soft"
            >
              Administration
            </Link>
          )}
          <button
            type="button"
            onClick={exportCsvReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <Link
            to="/write"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-fg text-xs font-medium"
          >
            <PenSquare className="w-3.5 h-3.5" /> New Essay
          </Link>
        </div>
      </div>

      {/* Sub-navigation */}
      <nav aria-label="Dashboard sections" className="py-4 flex flex-wrap gap-2 border-b border-line/70">
        {navItems.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              section === item.key
                ? 'bg-accent text-accent-fg'
                : 'text-ink-secondary hover:bg-soft'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {loading || !data ? (
        <div className="py-16 text-center text-sm text-ink-muted">Loading real-time dashboard metrics...</div>
      ) : (
        <div className="mt-8 space-y-10">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {[
              ['Published', data.stats.publishedCount],
              ['Drafts', data.stats.draftsCount],
              ['Total Views', data.stats.totalViews],
              ['Likes & Comments', data.stats.totalLikes + data.stats.totalComments],
              ['Followers', data.stats.followersCount],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="p-5 rounded-xl border border-line bg-surface"
              >
                <p className="text-xs text-ink-muted">{label}</p>
                <p className="mt-1 font-serif text-3xl font-semibold tabular-nums">{val}</p>
              </div>
            ))}
          </div>

          {/* Analytics Bar Chart */}
          {(section === 'overview' || section === 'analytics') && (
            <div className="p-6 rounded-xl border border-line bg-surface">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="font-serif text-xl font-semibold">14-Day Readership Views</h2>
                  <p className="text-xs text-ink-muted tabular-nums">
                    Unique viewers recorded: {data.stats.uniqueViewers}
                  </p>
                </div>
              </div>
              <div className="h-44 flex items-end gap-2">
                {data.dailyViews.map((d) => {
                  const pct = Math.max(4, Math.round((d.views / maxDaily) * 100));
                  return (
                    <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5">
                      <span className="text-[10px] font-mono tabular-nums text-ink-muted">{d.views}</span>
                      <div
                        className="w-full rounded-t bg-accent transition-all"
                        style={{ height: `${pct}%` }}
                        title={`${d.date}: ${d.views} views`}
                      />
                      <span className="text-[10px] font-mono text-ink-subtle">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Articles Table */}
          {['overview', 'articles', 'drafts', 'scheduled', 'analytics'].includes(section) && (
            <div className="rounded-xl border border-line bg-surface overflow-x-auto">
              <div className="px-6 py-4 border-b border-line flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold">Manuscripts ({filteredArticles.length})</h2>
              </div>
              {filteredArticles.length === 0 ? (
                <div className="p-8 text-center text-sm text-ink-muted">
                  No essays in this status yet.{' '}
                  <Link to="/write" className="text-accent hover:underline">
                    Start writing →
                  </Link>
                </div>
              ) : (
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="px-6 py-3 font-medium">Title</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Views</th>
                      <th className="px-4 py-3 font-medium">Likes</th>
                      <th className="px-4 py-3 font-medium">Updated</th>
                      <th className="px-6 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {filteredArticles.map((art) => (
                      <tr key={art.id}>
                        <td className="px-6 py-4">
                          <Link
                            to={art.status === 'published' ? `/blog/${art.slug}` : `/edit/${art.id}`}
                            className="font-medium hover:underline"
                          >
                            {art.title}
                          </Link>
                        </td>
                        <td className="px-4 py-4 capitalize text-xs text-ink-secondary">
                          {art.status} · {art.visibility}
                        </td>
                        <td className="px-4 py-4 tabular-nums font-mono text-xs">{art.viewsCount}</td>
                        <td className="px-4 py-4 tabular-nums font-mono text-xs">{art.likesCount}</td>
                        <td className="px-4 py-4 text-xs text-ink-muted">{formatEditorialDate(art.updatedAt)}</td>
                        <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                          <Link
                            to={`/edit/${art.id}`}
                            aria-label={`Edit ${art.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong text-xs hover:bg-soft"
                          >
                            <Edit3 className="w-3 h-3" /> Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(art.id)}
                            aria-label={`Duplicate ${art.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-line-strong text-xs hover:bg-soft"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(art)}
                            aria-label={`Delete ${art.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Comments View */}
          {section === 'comments' && (
            <div className="p-6 rounded-xl border border-line bg-surface space-y-4">
              <h2 className="font-serif text-xl font-semibold">Recent Reader Comments</h2>
              {data.comments.length === 0 ? (
                <p className="text-sm text-ink-muted">No comments on your articles yet.</p>
              ) : (
                data.comments.map((c) => (
                  <div key={c.id} className="pb-4 border-b border-line last:border-b-0">
                    <p className="text-xs text-ink-muted">
                      <span className="font-semibold text-ink">
                        {c.author?.displayName || 'Reader'}
                      </span>{' '}
                      on{' '}
                      {c.article && (
                        <Link to={`/blog/${c.article.slug}`} className="text-accent hover:underline">
                          {c.article.title}
                        </Link>
                      )}
                    </p>
                    <p className="mt-1 text-sm">{c.content}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Private Reader Feedback View */}
          {section === 'feedback' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  ['Total Responses', data.feedbackSummary?.total ?? 0],
                  ['Marked Helpful', data.feedbackSummary?.helpful ?? 0],
                  ['Needs Improvement', data.feedbackSummary?.notHelpful ?? 0],
                  ['With Private Notes', data.feedbackSummary?.withNotes ?? 0],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="p-5 rounded-xl border border-line bg-surface"
                  >
                    <p className="text-xs text-ink-muted">{label}</p>
                    <p className="mt-1 font-serif text-3xl font-semibold tabular-nums">{val}</p>
                  </div>
                ))}
              </div>

              <div className="p-6 rounded-xl border border-line bg-surface space-y-4">
                <div>
                  <h2 className="font-serif text-xl font-semibold">Private Reader Feedback</h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Only you can see these responses and notes sent from the end of your essays.
                  </p>
                </div>
                {!data.feedback || data.feedback.length === 0 ? (
                  <p className="text-sm text-ink-muted">No reader feedback received yet.</p>
                ) : (
                  <div className="divide-y divide-line/80">
                    {data.feedback.map((f) => (
                      <div key={f.id} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-semibold ${
                                f.isHelpful
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {f.isHelpful ? 'Helpful' : 'Not really'}
                            </span>
                            <span>·</span>
                            <span className="font-medium text-ink">
                              {f.sender?.displayName || 'Anonymous reader'}
                            </span>
                            {f.article && (
                              <>
                                <span>on</span>
                                <Link
                                  to={`/blog/${f.article.slug}`}
                                  className="text-accent hover:underline"
                                >
                                  {f.article.title}
                                </Link>
                              </>
                            )}
                          </div>
                          <span>{formatEditorialDate(f.createdAt)}</span>
                        </div>
                        {f.note ? (
                          <p className="text-sm leading-relaxed text-ink-body bg-canvas/60 border border-line/70 rounded-md px-3.5 py-2.5">
                            {f.note}
                          </p>
                        ) : (
                          <p className="text-xs italic text-ink-subtle">No note attached.</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Newsletter & Followers */}
          {section === 'newsletter' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 rounded-xl border border-line bg-surface">
                <h2 className="font-serif text-xl font-semibold mb-4">Newsletter Subscribers ({data.subscribers.length})</h2>
                {data.subscribers.length === 0 ? (
                  <p className="text-sm text-ink-muted">No subscribers yet.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {data.subscribers.map((s) => (
                      <li key={s.id} className="flex justify-between py-1.5 border-b border-line/70">
                        <span>{s.email}</span>
                        <span className="text-xs text-ink-muted capitalize">{s.frequency}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="p-6 rounded-xl border border-line bg-surface">
                <h2 className="font-serif text-xl font-semibold mb-4">Followers ({data.followers.length})</h2>
                {data.followers.length === 0 ? (
                  <p className="text-sm text-ink-muted">No followers yet.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {data.followers.map((f) => (
                      <li key={f.id}>
                        <Link to={`/author/${f.username}`} className="hover:underline font-medium">
                          {f.displayName} <span className="text-xs text-ink-muted">@{f.username}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog for Deleting Article */}
      {deleteTarget && (
        <DeleteArticleModal
          title={deleteTarget.title}
          deleting={deleting}
          error={deleteError}
          onCancel={() => {
            setDeleteError('');
            setDeleteTarget(null);
          }}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, Category, PublicUser } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatEditorialDate } from '../components/ArticleCard';

export function AdminPage({
  section = 'overview',
}: {
  section?: 'overview' | 'users' | 'articles' | 'categories' | 'tags' | 'comments' | 'reports' | 'settings' | 'analytics' | 'audit-logs';
}) {
  const { user, hasAdminAccount, refreshUser, setSessionTokenAndUser, openAuthPrompt } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [aiModNote, setAiModNote] = useState<Record<number, string>>({});
  const [siteTagline, setSiteTagline] = useState('');
  const [bannerText, setBannerText] = useState('');
  const [settingsSaved, setSettingsSaved] = useState('');

  const isPrivileged = user && (user.role === 'admin' || user.role === 'moderator');

  const loadAdmin = async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/overview');
      setOverview(data);
      setSiteTagline(data.settings?.tagline || '');
      setBannerText(data.settings?.announcementBanner || '');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isPrivileged) {
      setLoading(false);
      return;
    }
    loadAdmin();
  }, [isPrivileged]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError('');
    try {
      const res = await apiFetch<{ user: any; token: string }>('/api/auth/claim-admin', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setSessionTokenAndUser(res.token, res.user);
      await refreshUser();
    } catch (err: any) {
      setClaimError(err.message || 'Unable to claim admin access.');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Administration</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Administrator or moderator authentication is required to access this workspace.
        </p>
        <button
          type="button"
          onClick={() => openAuthPrompt('Sign in with an administrator account to continue.')}
          className="mt-5 px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (!isPrivileged) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="p-7 rounded-xl border border-line bg-surface">
          <h1 className="font-serif text-2xl font-semibold">Protected Administration Panel</h1>
          <p className="mt-2 text-sm text-ink-secondary">
            {hasAdminAccount
              ? 'Your account does not currently hold moderator or administrator permissions. Enter your configured server ADMIN_PASSCODE if authorized.'
              : 'No administrator has claimed this InkPress&Co instance yet. Claim initial administrator access below.'}
          </p>
          <form onSubmit={handleClaimAdmin} className="mt-5 space-y-3">
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={hasAdminAccount ? 'Server ADMIN_PASSCODE' : 'Optional ADMIN_PASSCODE'}
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
            {claimError && <p className="text-xs text-red-700 dark:text-red-400">{claimError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
            >
              Claim Administrator Access
            </button>
          </form>
        </div>
      </div>
    );
  }

  const updateUser = async (userId: number, patch: Record<string, unknown>) => {
    await apiFetch(`/api/admin/users/${userId}`, { method: 'PATCH', body: JSON.stringify(patch) });
    await loadAdmin();
  };

  const updateArticle = async (articleId: number, patch: Record<string, unknown>) => {
    await apiFetch(`/api/admin/articles/${articleId}`, { method: 'PATCH', body: JSON.stringify(patch) });
    await loadAdmin();
  };

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName, description: newCatDesc }),
    });
    setNewCatName('');
    setNewCatDesc('');
    await loadAdmin();
  };

  const deleteCategory = async (id: number) => {
    await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
    await loadAdmin();
  };

  const resolveReport = async (id: number, status: string) => {
    await apiFetch(`/api/admin/reports/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await loadAdmin();
  };

  const runAiModeration = async (reportId: number, text: string) => {
    try {
      const res = await apiFetch<{ riskLevel: string; recommendation: string }>('/api/ai/moderate', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setAiModNote((prev) => ({
        ...prev,
        [reportId]: `Risk: ${res.riskLevel} — ${res.recommendation}`,
      }));
    } catch (err: any) {
      setAiModNote((prev) => ({ ...prev, [reportId]: err.message || 'AI review unavailable.' }));
    }
  };

  const saveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        siteName: 'InkPress&Co',
        tagline: siteTagline,
        announcementBanner: bannerText,
      }),
    });
    setSettingsSaved('Site settings updated.');
  };

  const adminNav = [
    ['overview', '/admin', 'Overview'],
    ['users', '/admin/users', 'Users'],
    ['articles', '/admin/articles', 'Articles'],
    ['categories', '/admin/categories', 'Categories'],
    ['reports', '/admin/reports', 'Reports'],
    ['settings', '/admin/settings', 'Settings'],
    ['audit-logs', '/admin/audit-logs', 'Audit Logs'],
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="pb-6 border-b border-line">
        <p className="text-xs font-medium text-ink-muted">Editorial Governance ({user.role})</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">Administration Console</h1>
      </div>

      <nav className="py-4 flex flex-wrap gap-2 border-b border-line/70 text-xs font-medium">
        {adminNav.map(([k, to, label]) => (
          <Link
            key={k}
            to={to}
            className={`px-3.5 py-1.5 rounded-md ${
              section === k
                ? 'bg-accent text-accent-fg'
                : 'text-ink-secondary hover:bg-soft'
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {loading || !overview ? (
        <div className="py-16 text-center text-sm text-ink-muted">Loading governance records...</div>
      ) : (
        <div className="mt-8 space-y-10">
          {/* Overview Stats */}
          {(section === 'overview' || section === 'analytics') && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['Registered Users', overview.users.length],
                ['Total Articles', overview.articles.length],
                ['Open Reports', overview.reports.filter((r: any) => r.status === 'open').length],
                ['AI Requests Logged', overview.aiUsage.length],
              ].map(([label, val]) => (
                <div key={String(label)} className="p-5 rounded-xl border border-line bg-surface">
                  <p className="text-xs text-ink-muted">{label}</p>
                  <p className="mt-1 font-serif text-3xl font-semibold tabular-nums">{val}</p>
                </div>
              ))}
            </div>
          )}

          {/* Users Table */}
          {(section === 'overview' || section === 'users') && (
            <div className="rounded-xl border border-line bg-surface overflow-x-auto">
              <div className="px-6 py-4 border-b border-line">
                <h2 className="font-serif text-xl font-semibold">Community Members ({overview.users.length})</h2>
              </div>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th className="px-6 py-3">Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Verified Author</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {overview.users.map((u: PublicUser & { email: string }) => (
                    <tr key={u.id}>
                      <td className="px-6 py-3">
                        <p className="font-medium">{u.displayName}</p>
                        <p className="text-xs text-ink-muted">@{u.username} · {u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={user.role !== 'admin'}
                          value={u.role}
                          onChange={(e) => updateUser(u.id, { role: e.target.value })}
                          className="px-2 py-1 rounded border border-line-strong bg-surface text-xs"
                        >
                          <option value="reader">Reader</option>
                          <option value="author">Author</option>
                          <option value="moderator">Moderator</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 capitalize text-xs">{u.status}</td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          disabled={user.role !== 'admin'}
                          onClick={() => updateUser(u.id, { isVerifiedAuthor: !u.isVerifiedAuthor })}
                          className="underline text-accent"
                        >
                          {u.isVerifiedAuthor ? 'Verified' : 'Verify'}
                        </button>
                      </td>
                      <td className="px-6 py-3 text-right space-x-2 text-xs">
                        {u.status === 'active' ? (
                          <button
                            type="button"
                            disabled={user.role !== 'admin'}
                            onClick={() => updateUser(u.id, { status: 'suspended' })}
                            className="text-red-700 dark:text-red-400 hover:underline"
                          >
                            Suspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={user.role !== 'admin'}
                            onClick={() => updateUser(u.id, { status: 'active' })}
                            className="text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            Restore
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Articles Management */}
          {(section === 'overview' || section === 'articles') && (
            <div className="rounded-xl border border-line bg-surface overflow-x-auto">
              <div className="px-6 py-4 border-b border-line">
                <h2 className="font-serif text-xl font-semibold">Editorial Curation &amp; Articles</h2>
              </div>
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-line text-xs text-ink-muted">
                    <th className="px-6 py-3">Title</th>
                    <th className="px-4 py-3">Author</th>
                    <th className="px-4 py-3">Featured</th>
                    <th className="px-4 py-3">Editor&apos;s Pick</th>
                    <th className="px-6 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {overview.articles.map((a: Article) => (
                    <tr key={a.id}>
                      <td className="px-6 py-3">
                        <Link to={`/blog/${a.slug}`} className="font-medium hover:underline">{a.title}</Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted">{a.author?.displayName}</td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => updateArticle(a.id, { isFeatured: !a.isFeatured })}
                          className="underline text-accent"
                        >
                          {a.isFeatured ? 'Featured' : 'Set Featured'}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => updateArticle(a.id, { isEditorsPick: !a.isEditorsPick })}
                          className="underline text-accent"
                        >
                          {a.isEditorsPick ? "Editor's Pick" : 'Mark Pick'}
                        </button>
                      </td>
                      <td className="px-6 py-3 text-right text-xs">
                        <select
                          value={a.status}
                          onChange={(e) => updateArticle(a.id, { status: e.target.value })}
                          className="px-2 py-1 rounded border border-line-strong bg-surface text-xs"
                        >
                          <option value="published">Published</option>
                          <option value="draft">Draft</option>
                          <option value="archived">Archived</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Categories */}
          {section === 'categories' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={createCategory} className="p-6 rounded-xl border border-line bg-surface space-y-4 h-fit">
                <h2 className="font-serif text-xl font-semibold">Add Category</h2>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Category name"
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
                <textarea
                  rows={2}
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Editorial description..."
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-accent text-accent-fg text-xs font-medium">
                  Save Category
                </button>
              </form>

              <div className="p-6 rounded-xl border border-line bg-surface space-y-3">
                <h2 className="font-serif text-xl font-semibold">Existing Categories</h2>
                {overview.categories.map((c: Category) => (
                  <div key={c.id} className="flex items-center justify-between py-2 border-b border-line/70 text-sm">
                    <span>{c.name}</span>
                    {user.role === 'admin' && (
                      <button type="button" onClick={() => deleteCategory(c.id)} className="text-xs text-red-600 hover:underline">
                        Delete
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reports & AI Moderation Triage */}
          {section === 'reports' && (
            <div className="p-6 rounded-xl border border-line bg-surface space-y-4">
              <h2 className="font-serif text-xl font-semibold">Moderation Reports</h2>
              {overview.reports.length === 0 ? (
                <p className="text-sm text-ink-muted">No reports filed.</p>
              ) : (
                overview.reports.map((r: any) => (
                  <div key={r.id} className="p-4 rounded-lg border border-line space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">
                        {r.targetType} #{r.targetId} · {r.reason}
                      </span>
                      <span className="capitalize text-ink-muted">{r.status}</span>
                    </div>
                    {r.details && <p className="text-xs text-ink-secondary">{r.details}</p>}
                    {aiModNote[r.id] && (
                      <p className="text-xs text-accent">{aiModNote[r.id]}</p>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => runAiModeration(r.id, `${r.reason} ${r.details || ''}`)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded border border-line-strong text-xs"
                      >
                        <ShieldAlert className="w-3 h-3" /> AI Triage Note
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveReport(r.id, 'resolved')}
                        className="px-3 py-1 rounded bg-accent text-accent-fg text-xs"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveReport(r.id, 'dismissed')}
                        className="px-3 py-1 rounded border text-xs"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Site Settings */}
          {section === 'settings' && (
            <form onSubmit={saveSiteSettings} className="max-w-xl p-6 rounded-xl border border-line bg-surface space-y-4">
              <h2 className="font-serif text-xl font-semibold">Platform Configuration</h2>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Editorial Tagline</label>
                <input
                  type="text"
                  value={siteTagline}
                  onChange={(e) => setSiteTagline(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Announcement Banner (optional)</label>
                <input
                  type="text"
                  value={bannerText}
                  onChange={(e) => setBannerText(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
              </div>
              <button type="submit" className="px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium">
                Save Configuration
              </button>
              {settingsSaved && <p className="text-xs text-emerald-700 dark:text-emerald-400">{settingsSaved}</p>}
            </form>
          )}

          {/* Audit Logs */}
          {section === 'audit-logs' && (
            <div className="p-6 rounded-xl border border-line bg-surface space-y-3">
              <h2 className="font-serif text-xl font-semibold">System Audit Trail</h2>
              {overview.auditLogs.map((log: any) => (
                <div key={log.id} className="flex flex-wrap justify-between py-2 border-b border-line/70 text-xs">
                  <span>
                    <strong>{log.action}</strong> by {log.actorEmail} ({log.targetType} #{log.targetId})
                  </span>
                  <span className="text-ink-muted">{formatEditorialDate(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

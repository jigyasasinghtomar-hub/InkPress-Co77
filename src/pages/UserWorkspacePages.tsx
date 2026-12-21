import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, BellOff, CheckCheck, Download, Flag, Send } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  getActivePushSubscription,
  getNotificationPermission,
  isIosSafariNotStandalone,
  isPushSupported,
  sendTestDeviceNotification,
  subscribeToDeviceNotifications,
  unsubscribeFromDeviceNotifications,
} from '../lib/pushNotifications';
import type { MessageItem, NotificationItem, PublicUser } from '../types';
import { useAuth } from '../context/AuthContext';
import { formatEditorialDate } from '../components/ArticleCard';

export function NotificationsPage() {
  const { user, refreshUser, openAuthPrompt } = useAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [pushSupported] = useState(() => isPushSupported());
  const [iosNeedsInstall] = useState(() => isIosSafariNotStandalone());
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission(),
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [deviceCount, setDeviceCount] = useState(0);
  const [newPostsEnabled, setNewPostsEnabled] = useState(user?.notificationPrefs?.newPosts !== false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMsg, setPushMsg] = useState('');
  const [pushErr, setPushErr] = useState('');

  useEffect(() => {
    setNewPostsEnabled(user?.notificationPrefs?.newPosts !== false);
  }, [user?.notificationPrefs?.newPosts]);

  const refreshPushState = async () => {
    setPermission(getNotificationPermission());
    const sub = await getActivePushSubscription();
    setIsSubscribed(Boolean(sub));
    try {
      const status = await apiFetch<{ deviceCount: number }>('/api/push/status');
      setDeviceCount(status.deviceCount || 0);
    } catch {
      // Ignore transient status fetch errors
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ notifications: NotificationItem[] }>('/api/notifications')
      .then((res) => setItems(res.notifications))
      .finally(() => setLoading(false));
    void refreshPushState();
  }, [user]);

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await refreshUser();
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushMsg('');
    setPushErr('');
    try {
      const res = await subscribeToDeviceNotifications();
      if (res.ok) {
        setPushMsg('Notifications are now enabled on this device.');
      } else {
        setPushErr(res.error || 'Unable to enable notifications.');
      }
      await refreshPushState();
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setPushBusy(true);
    setPushMsg('');
    setPushErr('');
    try {
      await unsubscribeFromDeviceNotifications();
      setPushMsg('Notifications turned off on this device.');
      await refreshPushState();
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTest = async () => {
    setPushBusy(true);
    setPushMsg('');
    setPushErr('');
    try {
      await sendTestDeviceNotification();
      setPushMsg('Test notification sent. Check your phone or laptop notification tray.');
    } catch (err: any) {
      setPushErr(err?.message || 'Unable to send test notification.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleToggleNewPosts = async (next: boolean) => {
    setNewPostsEnabled(next);
    setPushMsg('');
    setPushErr('');
    try {
      await apiFetch('/api/notifications/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ newPosts: next }),
      });
      await refreshUser();
      setPushMsg(
        next
          ? 'You will receive alerts whenever someone publishes a new article.'
          : 'New article alerts paused for your account.',
      );
    } catch (err: any) {
      setNewPostsEnabled(!next);
      setPushErr(err?.message || 'Unable to save notification preference.');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Notifications</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Sign in free to receive updates when readers reply or someone publishes a new article.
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
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex items-center justify-between gap-4 pb-6 border-b border-line">
        <div>
          <p className="text-xs font-medium text-ink-muted">Activity Center</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold">Notifications</h1>
        </div>
        {items.some((i) => !i.isRead) && (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-line-strong text-xs font-medium"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
        )}
      </div>

      {/* Phone & Laptop Push Alerts Card */}
      <section className="mt-6 p-5 sm:p-6 rounded-xl border border-line bg-surface space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-lg font-semibold flex items-center gap-2 text-ink">
              {isSubscribed ? (
                <Bell className="w-4 h-4 text-accent" />
              ) : (
                <BellOff className="w-4 h-4 text-ink-muted" />
              )}
              Phone &amp; Laptop Alerts
            </h2>
            <p className="text-xs sm:text-sm text-ink-secondary">
              {iosNeedsInstall
                ? 'On iPhone or iPad, tap Share → Add to Home Screen first, then reopen InkPress&Co to turn on push alerts.'
                : !pushSupported
                  ? 'Your current browser does not support background push alerts.'
                  : permission === 'denied'
                    ? 'Notifications are blocked in your browser settings. Allow notifications for this site in your browser bar to receive alerts.'
                    : isSubscribed
                      ? `Enabled on this device${deviceCount > 1 ? ` (${deviceCount} devices linked)` : ''}.`
                      : 'Turn on alerts to be notified on this device whenever someone posts something new.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pushSupported && permission !== 'denied' && !iosNeedsInstall && (
              isSubscribed ? (
                <>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleSendTest}
                    className="px-3.5 py-1.5 rounded-md border border-line-strong text-xs font-medium hover:bg-soft disabled:opacity-60 transition-colors"
                  >
                    Send test alert
                  </button>
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleDisablePush}
                    className="px-3.5 py-1.5 rounded-md border border-line-strong text-xs font-medium text-ink-secondary hover:bg-soft disabled:opacity-60 transition-colors"
                  >
                    Turn off
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={handleEnablePush}
                  className="px-4 py-2 rounded-md bg-accent text-accent-fg text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {pushBusy ? 'Enabling...' : 'Enable on this device'}
                </button>
              )
            )}
          </div>
        </div>

        <label className="flex items-center gap-2.5 pt-3 border-t border-line text-sm text-ink-body cursor-pointer">
          <input
            type="checkbox"
            checked={newPostsEnabled}
            onChange={(e) => handleToggleNewPosts(e.target.checked)}
            className="accent-accent"
          />
          <span>Notify me whenever someone posts a new article</span>
        </label>

        {pushMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{pushMsg}</p>}
        {pushErr && <p className="text-xs text-red-700 dark:text-red-400">{pushErr}</p>}
      </section>

      {loading ? (
        <div className="py-14 text-center text-sm text-ink-muted">Loading notifications...</div>
      ) : items.length === 0 ? (
        <div className="py-14 text-center text-sm text-ink-muted">You are all caught up.</div>
      ) : (
        <div className="mt-4 divide-y divide-line">
          {items.map((n) => (
            <Link
              key={n.id}
              to={n.link || '/'}
              className={`block py-4 px-3 rounded-lg transition-colors hover:bg-soft/70 ${
                !n.isRead ? 'bg-soft/60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{n.title}</p>
                <span className="text-xs text-ink-muted">{formatEditorialDate(n.createdAt)}</span>
              </div>
              {n.body && <p className="mt-1 text-xs text-ink-secondary">{n.body}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessagesPage() {
  const { user, openAuthPrompt } = useAuth();
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [directory, setDirectory] = useState<PublicUser[]>([]);
  const [recipientId, setRecipientId] = useState<number>(0);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadMessages = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ messages: MessageItem[]; directory: PublicUser[] }>('/api/messages');
      setMessages(res.messages);
      setDirectory(res.directory);
      if (res.directory[0] && !recipientId) {
        setRecipientId(res.directory[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadMessages();
  }, [user]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const res = await apiFetch<{ message: MessageItem }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ recipientId, content }),
      });
      setMessages((prev) => [res.message, ...prev]);
      setContent('');
      setFeedback('Message delivered.');
    } catch (err: any) {
      setError(err.message || 'Unable to send message.');
    }
  };

  const handleReport = async (id: number) => {
    await apiFetch(`/api/messages/${id}/report`, { method: 'POST', body: JSON.stringify({}) });
    setFeedback('Message reported to moderation.');
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Direct Messages</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Sign in free to collaborate with co-authors and message community writers.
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      <div className="pb-6 border-b border-line">
        <p className="text-xs font-medium text-ink-muted">Writer Correspondence</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">Messages</h1>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSend}
          className="lg:col-span-5 p-6 rounded-xl border border-line bg-surface space-y-4 h-fit"
        >
          <h2 className="font-serif text-xl font-semibold">Compose Note</h2>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Recipient</label>
            <select
              value={recipientId}
              onChange={(e) => setRecipientId(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              {directory.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.displayName} (@{d.username})
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write a note to a fellow writer..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
          />
          {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
          {feedback && <p className="text-xs text-emerald-700 dark:text-emerald-400">{feedback}</p>}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            <Send className="w-4 h-4" /> Send Message
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-serif text-xl font-semibold">Recent Correspondence</h2>
          {loading ? (
            <p className="text-sm text-ink-muted">Loading correspondence...</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-ink-muted">No messages yet.</p>
          ) : (
            messages.map((m) => {
              const isIncoming = m.recipientId === user.id;
              return (
                <div
                  key={m.id}
                  className="p-5 rounded-xl border border-line bg-surface"
                >
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>
                      {isIncoming
                        ? `From ${m.sender?.displayName || 'Member'}`
                        : `To ${m.recipient?.displayName || 'Member'}`}
                    </span>
                    <div className="flex items-center gap-3">
                      <span>{formatEditorialDate(m.createdAt)}</span>
                      {isIncoming && (
                        <button
                          type="button"
                          onClick={() => handleReport(m.id)}
                          aria-label="Report message"
                          className="hover:text-red-600"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed">{m.content}</p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage({
  section,
}: {
  section: 'profile' | 'account' | 'privacy' | 'security';
}) {
  const { user, refreshUser, logout, openAuthPrompt } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [website, setWebsite] = useState(user?.socialLinks?.website || '');
  const [twitter, setTwitter] = useState(user?.socialLinks?.twitter || '');
  const [github, setGithub] = useState(user?.socialLinks?.github || '');

  const [showReadingHistory, setShowReadingHistory] = useState(user?.privacySettings?.showReadingHistory ?? true);
  const [allowMessages, setAllowMessages] = useState(user?.privacySettings?.allowMessages ?? true);
  const [profilePublic, setProfilePublic] = useState(user?.privacySettings?.profilePublic ?? true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(user?.twoFactorEnabled ?? false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setUsername(user.username);
    setBio(user.bio || '');
    setWebsite(user.socialLinks?.website || '');
    setTwitter(user.socialLinks?.twitter || '');
    setGithub(user.socialLinks?.github || '');
    setShowReadingHistory(user.privacySettings?.showReadingHistory ?? true);
    setAllowMessages(user.privacySettings?.allowMessages ?? true);
    setProfilePublic(user.privacySettings?.profilePublic ?? true);
    setTwoFactorEnabled(user.twoFactorEnabled);
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Account Settings</h1>
        <p className="mt-3 text-sm text-ink-secondary">Sign in to manage your settings.</p>
        <button
          type="button"
          onClick={() => openAuthPrompt()}
          className="mt-5 px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm"
        >
          Sign In
        </button>
      </div>
    );
  }

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiFetch('/api/auth/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName,
          username,
          bio,
          socialLinks: { website, twitter, github },
        }),
      });
      await refreshUser();
      setMsg('Profile updated.');
    } catch (error: any) {
      setErr(error.message || 'Unable to update profile.');
    }
  };

  const savePrivacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiFetch('/api/auth/settings/privacy', {
        method: 'PATCH',
        body: JSON.stringify({ showReadingHistory, allowMessages, profilePublic }),
      });
      await refreshUser();
      setMsg('Privacy preferences saved.');
    } catch (error: any) {
      setErr(error.message || 'Unable to update privacy preferences.');
    }
  };

  const saveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiFetch('/api/auth/settings/security', {
        method: 'PATCH',
        body: JSON.stringify({
          twoFactorEnabled,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      await refreshUser();
      setMsg('Security settings updated.');
    } catch (error: any) {
      setErr(error.message || 'Unable to update security settings.');
    }
  };

  const exportAccountData = async () => {
    const data = await apiFetch('/api/auth/settings/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inkpress-account-${user.username}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeactivate = async () => {
    await apiFetch('/api/auth/settings/deactivate', { method: 'POST' });
    await logout();
    navigate('/');
  };

  const handleDeleteAccount = async () => {
    await apiFetch('/api/auth/settings/account', { method: 'DELETE' });
    await logout();
    navigate('/');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="pb-6 border-b border-line">
        <p className="text-xs font-medium text-ink-muted">Account Management</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold">Settings</h1>
      </div>

      <nav className="py-4 flex flex-wrap gap-3 border-b border-line/70 text-xs font-medium">
        {[
          ['profile', '/settings/profile', 'Public Profile'],
          ['account', '/settings/account', 'Account & Data'],
          ['privacy', '/settings/privacy', 'Privacy'],
          ['security', '/settings/security', 'Security'],
        ].map(([k, to, label]) => (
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

      <div className="mt-8 p-6 sm:p-8 rounded-xl border border-line bg-surface">
        {section === 'profile' && (
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="font-serif text-xl font-semibold">Public Profile</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Biography</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <input
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="Website (https://...)"
                className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
              <input
                type="text"
                value={twitter}
                onChange={(e) => setTwitter(e.target.value)}
                placeholder="X / Twitter handle"
                className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
              <input
                type="text"
                value={github}
                onChange={(e) => setGithub(e.target.value)}
                placeholder="GitHub username"
                className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
            >
              Save Profile
            </button>
          </form>
        )}

        {section === 'privacy' && (
          <form onSubmit={savePrivacy} className="space-y-4">
            <h2 className="font-serif text-xl font-semibold">Privacy Controls</h2>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={profilePublic} onChange={(e) => setProfilePublic(e.target.checked)} />
              Keep my public author portfolio discoverable
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={allowMessages} onChange={(e) => setAllowMessages(e.target.checked)} />
              Allow direct messages from community members
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={showReadingHistory} onChange={(e) => setShowReadingHistory(e.target.checked)} />
              Record reading progress in personal history
            </label>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
            >
              Save Privacy Preferences
            </button>
          </form>
        )}

        {section === 'security' && (
          <form onSubmit={saveSecurity} className="space-y-4">
            <h2 className="font-serif text-xl font-semibold">Security &amp; Credentials</h2>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={twoFactorEnabled} onChange={(e) => setTwoFactorEnabled(e.target.checked)} />
              Enable two-factor security preference
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password (if set)"
                className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (8+ chars)"
                className="px-3.5 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
            >
              Update Security
            </button>
          </form>
        )}

        {section === 'account' && (
          <div className="space-y-6">
            <div>
              <h2 className="font-serif text-xl font-semibold">Account Details &amp; Data Export</h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Email: {user.email} · Role: {user.role} · Email verified: {user.emailVerified ? 'Yes' : 'No'}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={exportAccountData}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-line-strong text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" /> Export My Data (JSON)
                </button>
                {!user.emailVerified && (
                  <Link
                    to="/auth/verify-email"
                    className="px-4 py-2 rounded-lg border border-line-strong text-xs font-medium"
                  >
                    Verify Email Status
                  </Link>
                )}
              </div>
            </div>

            <div className="pt-6 border-t border-line space-y-3">
              <h3 className="font-serif text-lg font-semibold text-red-700 dark:text-red-400">Account Lifecycle</h3>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleDeactivate}
                  className="px-4 py-2 rounded-lg border border-line-strong text-xs font-medium"
                >
                  Deactivate Account
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-4 py-2 rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium"
                >
                  Delete Account Permanently
                </button>
              </div>
            </div>
          </div>
        )}

        {msg && <p className="mt-4 text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}
        {err && <p className="mt-4 text-xs text-red-700 dark:text-red-400">{err}</p>}
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="max-w-sm w-full p-6 rounded-xl bg-surface border border-line">
            <h2 className="font-serif text-xl font-semibold">Delete Account?</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              All your articles, bookmarks, and settings will be permanently removed.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="px-4 py-2 rounded border text-xs">
                Cancel
              </button>
              <button type="button" onClick={handleDeleteAccount} className="px-4 py-2 rounded bg-red-700 text-white text-xs">
                Confirm Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

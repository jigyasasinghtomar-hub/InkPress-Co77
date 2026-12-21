import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut } from 'firebase/auth';
import { Link } from 'react-router-dom';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setInMemoryAuthToken } from '../lib/api';
import {
  showLocalDeviceNotification,
  syncExistingPushSubscription,
  unsubscribeFromDeviceNotifications,
} from '../lib/pushNotifications';
import type { NotificationItem, SelfUser } from '../types';

interface AuthContextValue {
  user: SelfUser | null;
  loading: boolean;
  unreadNotifications: number;
  hasAdminAccount: boolean;
  authPromptOpen: boolean;
  authPromptReason: string;
  openAuthPrompt: (reason?: string) => void;
  closeAuthPrompt: () => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (input: {
    email: string;
    password: string;
    displayName: string;
    username: string;
  }) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setSessionTokenAndUser: (token: string | null, nextUser: SelfUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SelfUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [hasAdminAccount, setHasAdminAccount] = useState(true);
  const [authPromptOpen, setAuthPromptOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState(
    'Create your free account to publish articles, follow authors, save bookmarks and join the discussion.',
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: SelfUser | null;
        unreadNotifications: number;
        hasAdminAccount: boolean;
      }>('/api/auth/me');
      setUser(data.user);
      setUnreadNotifications(data.unreadNotifications || 0);
      setHasAdminAccount(Boolean(data.hasAdminAccount));
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const idToken = await fbUser.getIdToken();
          setInMemoryAuthToken(idToken);
        }
        if (active) {
          await refreshUser();
        }
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [refreshUser]);

  // Keep existing device push subscription linked to the signed-in account
  // and deliver foreground alerts for newly published articles when the tab is open.
  useEffect(() => {
    if (!user) return;
    const userId = user.id;
    const storageKey = `inkpress_last_notif_${userId}`;
    let cancelled = false;

    void syncExistingPushSubscription();

    const checkNotifications = async (isInitial: boolean) => {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
        if (cancelled) return;
        const list = res.notifications || [];
        const unreadCount = list.filter((n) => !n.isRead).length;
        setUnreadNotifications(unreadCount);

        const maxId = list.reduce((m, n) => (n.id > m ? n.id : m), 0);
        const storedRaw = localStorage.getItem(storageKey);
        const lastSeenId = storedRaw ? Number(storedRaw) : 0;

        if (isInitial && !storedRaw) {
          localStorage.setItem(storageKey, String(maxId));
          return;
        }

        if (maxId > lastSeenId) {
          const freshPosts = list.filter(
            (n) => !n.isRead && n.id > lastSeenId && n.type === 'new_article',
          );
          localStorage.setItem(storageKey, String(maxId));

          if (!isInitial && user.notificationPrefs?.newPosts !== false && freshPosts.length > 0) {
            const latest = freshPosts[0];
            const slugPart = (latest.link || '').replace(/^\/blog\//, '');
            void showLocalDeviceNotification({
              title: latest.title || 'New article on InkPress&Co',
              body: latest.body || 'Tap to read the latest publication.',
              url: latest.link || '/',
              tag: slugPart ? `notif-post-${slugPart}` : `notif-${latest.id}`,
            });
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    void checkNotifications(true);
    const interval = window.setInterval(() => {
      void checkNotifications(false);
    }, 30000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkNotifications(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user?.id, user?.notificationPrefs?.newPosts]);

  const setSessionTokenAndUser = (token: string | null, nextUser: SelfUser | null) => {
    setInMemoryAuthToken(token);
    setUser(nextUser);
  };

  const loginWithEmail = async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: SelfUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setInMemoryAuthToken(data.token);
    setUser(data.user);
    setAuthPromptOpen(false);
    await refreshUser();
  };

  const registerWithEmail = async (input: {
    email: string;
    password: string;
    displayName: string;
    username: string;
  }) => {
    const data = await apiFetch<{ token: string; user: SelfUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    setInMemoryAuthToken(data.token);
    setUser(data.user);
    setAuthPromptOpen(false);
    await refreshUser();
  };

  const loginWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    setInMemoryAuthToken(idToken);
    const data = await apiFetch<{ user: SelfUser }>('/api/auth/google', { method: 'POST' });
    setUser(data.user);
    setAuthPromptOpen(false);
    await refreshUser();
  };

  const logout = async () => {
    await unsubscribeFromDeviceNotifications();
    setInMemoryAuthToken(null);
    setUser(null);
    setUnreadNotifications(0);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    try {
      await fbSignOut(auth);
    } catch {
      // Ignore if signed in via email/password
    }
  };

  const openAuthPrompt = (reason?: string) => {
    if (reason) {
      setAuthPromptReason(reason);
    } else {
      setAuthPromptReason(
        'Create your free account to publish articles, follow authors, save bookmarks and join the discussion.',
      );
    }
    setAuthPromptOpen(true);
  };

  const closeAuthPrompt = () => setAuthPromptOpen(false);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadNotifications,
        hasAdminAccount,
        authPromptOpen,
        authPromptReason,
        openAuthPrompt,
        closeAuthPrompt,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        refreshUser,
        setSessionTokenAndUser,
      }}
    >
      {children}
      {authPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-auth-prompt-title"
        >
          <div className="w-full max-w-md border border-line bg-surface p-7 rounded-xl shadow-xl">
            <p className="text-xs font-medium text-ink-muted">
              Free Community Membership
            </p>
            <h2
              id="guest-auth-prompt-title"
              className="mt-2 font-serif text-2xl font-semibold text-ink"
            >
              Join InkPress&amp;Co
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              {authPromptReason}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Link
                to="/auth/sign-up"
                onClick={closeAuthPrompt}
                className="w-full text-center py-2.5 px-4 rounded-lg bg-accent text-accent-fg text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Create Free Account
              </Link>
              <Link
                to="/auth/sign-in"
                onClick={closeAuthPrompt}
                className="w-full text-center py-2.5 px-4 rounded-lg border border-line-strong text-sm font-medium text-ink hover:bg-soft transition-colors"
              >
                Sign In
              </Link>
              <button
                type="button"
                onClick={closeAuthPrompt}
                className="w-full text-center py-2 px-4 text-xs text-ink-muted hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors"
              >
                Continue Reading as Guest
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

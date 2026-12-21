import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export function SignInPage() {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    try {
      await loginWithGoogle();
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Google sign-in could not complete.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 rounded-xl border border-line bg-surface">
        <p className="text-xs font-medium text-ink-muted">InkPress&amp;Co</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">Sign In</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Access your writing desk, saved bookmarks, and community discussions.
        </p>

        <button
          type="button"
          onClick={handleGoogle}
          className="mt-6 w-full py-2.5 px-4 rounded-lg border border-line-strong text-sm font-medium hover:bg-soft transition-colors"
        >
          Continue with Google
        </button>

        <div className="my-6 flex items-center gap-3 text-xs text-ink-subtle">
          <span className="flex-1 h-px bg-line" />
          <span>or with email</span>
          <span className="flex-1 h-px bg-line" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="signin-email" className="block text-xs font-medium text-ink-secondary mb-1">
              Email Address
            </label>
            <input
              id="signin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="signin-password" className="text-xs font-medium text-ink-secondary">
                Password
              </label>
              <Link to="/auth/forgot-password" className="text-xs text-accent hover:underline">
                Forgot password?
              </Link>
            </div>
            <input
              id="signin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>

          {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-accent text-accent-fg text-sm font-medium disabled:opacity-60"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-line space-y-2 text-center text-xs text-ink-secondary">
          <p>
            New to InkPress&amp;Co?{' '}
            <Link to="/auth/sign-up" className="font-semibold text-accent hover:underline">
              Create your free account
            </Link>
          </p>
          <p>
            <Link to="/explore" className="hover:underline">
              Continue browsing as a guest →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function SignUpPage() {
  const { registerWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await registerWithEmail({ email, password, displayName, username });
      navigate('/write');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 rounded-xl border border-line bg-surface">
        <p className="text-xs font-medium text-ink-muted">InkPress&amp;Co</p>
        <h1 className="mt-2 font-serif text-3xl font-semibold">Create Account</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Publish essays, curate collections, and join reader discussions—always free.
        </p>

        <button
          type="button"
          onClick={async () => {
            try {
              await loginWithGoogle();
              navigate('/write');
            } catch (err: any) {
              setError(err.message || 'Google sign-in failed.');
            }
          }}
          className="mt-6 w-full py-2.5 px-4 rounded-lg border border-line-strong text-sm font-medium hover:bg-soft transition-colors"
        >
          Sign Up with Google
        </button>

        <div className="my-6 flex items-center gap-3 text-xs text-ink-subtle">
          <span className="flex-1 h-px bg-line" />
          <span>or register with email</span>
          <span className="flex-1 h-px bg-line" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-medium text-ink-secondary mb-1">
              Full Name / Pen Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div>
            <label htmlFor="signup-username" className="block text-xs font-medium text-ink-secondary mb-1">
              Username
            </label>
            <input
              id="signup-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. aaravmehta"
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div>
            <label htmlFor="signup-email" className="block text-xs font-medium text-ink-secondary mb-1">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div>
            <label htmlFor="signup-password" className="block text-xs font-medium text-ink-secondary mb-1">
              Password (8+ chars, letters &amp; numbers)
            </label>
            <input
              id="signup-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>

          {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-accent text-accent-fg text-sm font-medium disabled:opacity-60"
          >
            {submitting ? 'Creating Account...' : 'Create Free Account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-line space-y-2 text-center text-xs text-ink-secondary">
          <p>
            Already have an account?{' '}
            <Link to="/auth/sign-in" className="font-semibold text-accent hover:underline">
              Sign in
            </Link>
          </p>
          <p>
            <Link to="/explore" className="hover:underline">
              Continue browsing as a guest →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message || 'Unable to process request.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 rounded-xl border border-line bg-surface">
        <h1 className="font-serif text-2xl font-semibold">Forgot Password</h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Request a password reset token for your account.
        </p>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            Request Reset
          </button>
        </form>
        {message && <p className="mt-4 text-xs text-emerald-700 dark:text-emerald-400">{message}</p>}
        {error && <p className="mt-4 text-xs text-red-700 dark:text-red-400">{error}</p>}
        <div className="mt-5 text-xs text-center">
          <Link to="/auth/reset-password" className="text-accent hover:underline">
            Have a reset token? Reset password →
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage(res.message);
    } catch (err: any) {
      setError(err.message || 'Unable to reset password.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 rounded-xl border border-line bg-surface">
        <h1 className="font-serif text-2xl font-semibold">Reset Password</h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <input
            type="text"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste reset token"
            className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="New password"
            className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            Update Password
          </button>
        </form>
        {message && <p className="mt-4 text-xs text-emerald-700 dark:text-emerald-400">{message}</p>}
        {error && <p className="mt-4 text-xs text-red-700 dark:text-red-400">{error}</p>}
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const { user, refreshUser, openAuthPrompt } = useAuth();
  const [statusMsg, setStatusMsg] = useState('');

  const handleVerify = async () => {
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/verify-email', { method: 'POST' });
      setStatusMsg(res.message);
      await refreshUser();
    } catch (err: any) {
      setStatusMsg(err.message || 'Verification failed.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="p-8 rounded-xl border border-line bg-surface text-center">
        <h1 className="font-serif text-2xl font-semibold">Email Verification</h1>
        {!user ? (
          <>
            <p className="mt-3 text-sm text-ink-secondary">
              Sign in to verify your account email status.
            </p>
            <button
              type="button"
              onClick={() => openAuthPrompt()}
              className="mt-5 px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm"
            >
              Sign In
            </button>
          </>
        ) : user.emailVerified ? (
          <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">
            Your email ({user.email}) is verified.
          </p>
        ) : (
          <>
            <p className="mt-3 text-sm text-ink-secondary">
              Confirm ownership of {user.email} to complete verification.
            </p>
            <button
              type="button"
              onClick={handleVerify}
              className="mt-5 px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
            >
              Confirm Verification
            </button>
            {statusMsg && <p className="mt-3 text-xs text-ink-muted">{statusMsg}</p>}
          </>
        )}
      </div>
    </div>
  );
}

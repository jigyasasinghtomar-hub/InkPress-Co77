import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { EDITORIAL_SECTIONS } from '../lib/editorialSections';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { buildBreadcrumbJsonLd, usePageSeo } from '../lib/seo';

export function AboutPage() {
  usePageSeo({
    title: 'About InkPress&Co | Independent Publishing Community',
    description: 'Learn about InkPress&Co, an independent open-access digital publication for essays, journalism, literary criticism, philosophy, culture, interviews, and opinions.',
    path: '/about',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ]),
  });
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'About' }]} />
      <header className="space-y-4">
        <p className="text-xs font-medium text-ink-muted">About the Publication</p>
        <h1 className="font-serif text-4xl font-semibold">About InkPress&amp;Co</h1>
        <p className="text-base leading-relaxed text-ink-body">
          InkPress&amp;Co is an independent, open-access digital publication and writing platform built for thoughtful writers, researchers, and curious readers. We believe essays, reporting, and criticism belong in calm typographic spaces—never gated behind paywalls or cluttered with intrusive advertising.
        </p>
        <p className="text-base leading-relaxed text-ink-body">
          Anyone can browse and read public articles without creating an account. Registered contributors write, revise, schedule, and publish original work directly through the editorial studio, retaining ownership of their manuscripts.
        </p>
      </header>

      <section className="pt-6 border-t border-line space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Editorial Focus</h2>
        <p className="text-sm leading-relaxed text-ink-secondary">
          Our archive is organized around eight core desks alongside interdisciplinary topics such as science, history, technology, and art:
        </p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {EDITORIAL_SECTIONS.map((sec) => (
            <li key={sec.slug} className="p-4 rounded-md border border-line bg-surface">
              <Link to={`/categories/${sec.slug}`} className="font-serif text-lg font-semibold text-ink hover:text-accent hover:underline">
                {sec.name}
              </Link>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{sec.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="pt-6 border-t border-line space-y-3">
        <h2 className="font-serif text-2xl font-semibold">Transparency &amp; Standards</h2>
        <p className="text-sm leading-relaxed text-ink-body">
          Read our publishing standards and reader-trust policies below. Contributors are identifiable through public{' '}
          <Link to="/authors" className="text-accent hover:underline">author profiles</Link>.
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-accent">
          <Link to="/editorial-policy" className="hover:underline">Editorial Policy</Link>
          <Link to="/corrections" className="hover:underline">Corrections Policy</Link>
          <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
          <Link to="/terms" className="hover:underline">Terms &amp; Licensing</Link>
        </div>
      </section>

      <div className="pt-4 flex flex-wrap gap-4">
        <Link to="/explore" className="px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium">
          Explore the Archive
        </Link>
        <Link to="/contact" className="px-5 py-2.5 rounded-lg border border-line-strong text-sm font-medium">
          Contact Editorial Desk
        </Link>
      </div>
    </div>
  );
}

export function EditorialPolicyPage() {
  usePageSeo({
    title: 'Editorial Policy & Publishing Standards | InkPress&Co',
    description: 'Read InkPress&Co editorial standards covering independence, attribution, AI assistance disclosure, author responsibility, and community moderation.',
    path: '/editorial-policy',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Editorial Policy', path: '/editorial-policy' },
    ]),
  });
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Editorial Policy' }]} />
      <header className="space-y-3">
        <p className="text-xs font-medium text-ink-muted">Standards &amp; Trust</p>
        <h1 className="font-serif text-4xl font-semibold">Editorial Policy</h1>
        <p className="text-base leading-relaxed text-ink-secondary">
          How writing is published, attributed, reviewed, and maintained on InkPress&amp;Co.
        </p>
      </header>

      <section className="p-6 rounded-md border border-line bg-surface space-y-5 text-sm leading-relaxed text-ink-body">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">1. Editorial Independence</h2>
          <p className="mt-2">
            InkPress&amp;Co is an independent, ad-free publishing platform. We do not accept paid placements, undisclosed sponsorships, or pay-to-publish editorial endorsements. Public articles remain open-access to all readers.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">2. Authorship &amp; Attribution</h2>
          <p className="mt-2">
            Every published piece is attributed to its submitting contributor with a link to their public{' '}
            <Link to="/authors" className="text-accent hover:underline">author profile</Link>, along with its original publication date. Opinions and perspectives represent the views of the named author. Contributors must publish original work and credit sources, quotations, and references honestly using the article&apos;s inline links or References &amp; Citations section.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">3. Accuracy &amp; Good-Faith Reporting</h2>
          <p className="mt-2">
            Articles filed under journalism, reporting, literary criticism, or intellectual essays should distinguish verifiable facts from interpretation or opinion. Fabricated quotes, invented sources, plagiarism, and impersonation are strictly prohibited. When an error is identified, it is handled according to our{' '}
            <Link to="/corrections" className="text-accent hover:underline">Corrections Policy</Link>.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">4. Use of AI Writing Tools</h2>
          <p className="mt-2">
            InkPress&amp;Co offers optional server-side AI drafting, outlining, grammar, translation, and summarization tools. AI tools never publish articles automatically or overwrite a writer&apos;s draft without explicit action. Authors remain fully responsible for verifying the accuracy, originality, and integrity of every sentence they choose to publish.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">5. Moderation &amp; Reader Feedback</h2>
          <p className="mt-2">
            Readers can submit private article feedback directly to authors or flag content that violates community standards. Reports of spam, plagiarism, harassment, or factual errors are reviewed through human moderation with audit logging.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-4 text-sm font-medium">
        <Link to="/corrections" className="text-accent hover:underline">Read Corrections Policy →</Link>
        <Link to="/contact" className="text-accent hover:underline">Contact the Editorial Desk →</Link>
      </div>
    </div>
  );
}

export function CorrectionsPolicyPage() {
  usePageSeo({
    title: 'Corrections Policy | InkPress&Co',
    description: 'Learn how InkPress&Co handles factual errors, updates, clarifications, and reader-submitted corrections.',
    path: '/corrections',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Corrections Policy', path: '/corrections' },
    ]),
  });
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Corrections Policy' }]} />
      <header className="space-y-3">
        <p className="text-xs font-medium text-ink-muted">Accountability &amp; Accuracy</p>
        <h1 className="font-serif text-4xl font-semibold">Corrections Policy</h1>
        <p className="text-base leading-relaxed text-ink-secondary">
          InkPress&amp;Co is committed to correcting factual errors promptly and transparently.
        </p>
      </header>

      <section className="p-6 rounded-md border border-line bg-surface space-y-5 text-sm leading-relaxed text-ink-body">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">How to Report an Error</h2>
          <p className="mt-2">
            If you spot a factual inaccuracy, broken citation, misattribution, or misrepresentation in any published article, please send a note through our{' '}
            <Link to="/contact" className="text-accent hover:underline">Contact form</Link>. Include the article URL, the passage in question, and a verifiable source or explanation so the claim can be reviewed quickly.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">Minor Edits vs. Substantive Corrections</h2>
          <ul className="mt-2 list-disc pl-5 space-y-2">
            <li>
              <strong>Minor copyedits:</strong> Typographical errors, punctuation, or formatting fixes that do not alter meaning may be corrected without changing the substance of the piece.
            </li>
            <li>
              <strong>Substantive updates &amp; corrections:</strong> When published facts, quotations, dates, or arguments are materially revised after publication, the article displays both its original publication date and its genuine updated date. Authors are encouraged to note material corrections briefly at the bottom of the article.
            </li>
            <li>
              <strong>Revision history:</strong> The platform preserves saved article revisions so authors can trace edits over time.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">Disputes &amp; Moderation</h2>
          <p className="mt-2">
            For plagiarism claims, defamation concerns, or impersonation reports, readers may also use the Report button on any article or comment in addition to contacting us directly.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-4">
        <Link to="/contact" className="px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium">
          Submit a Correction Notice
        </Link>
        <Link to="/editorial-policy" className="px-5 py-2.5 rounded-lg border border-line-strong text-sm font-medium">
          Editorial Policy
        </Link>
      </div>
    </div>
  );
}

export function ContactPage() {
  usePageSeo({
    title: 'Contact Editorial Desk | InkPress&Co',
    description: 'Get in touch with InkPress&Co for editorial inquiries, correction requests, community moderation, collaborations, or accessibility feedback.',
    path: '/contact',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ]),
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setError('');
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setStatusMsg(res.message);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err: any) {
      setError(err.message || 'Unable to send message.');
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-12">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Contact' }]} className="mb-5" />
      <p className="text-xs font-medium text-ink-muted">Editorial Correspondence</p>
      <h1 className="mt-1 font-serif text-4xl font-semibold">Contact Us</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        Use this form for editorial inquiries, collaborations, accessibility feedback, moderation questions, or{' '}
        <Link to="/corrections" className="text-accent hover:underline">correction requests</Link>.
      </p>
      <form onSubmit={handleSubmit} className="mt-8 p-6 rounded-xl border border-line bg-surface space-y-4">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
        />
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
        />
        <input
          type="text"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject"
          className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
        />
        <textarea
          required
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Your message..."
          className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
        />
        {statusMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{statusMsg}</p>}
        {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
        <button type="submit" className="px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium">
          Send Inquiry
        </button>
      </form>
    </div>
  );
}

export function PrivacyPage() {
  usePageSeo({
    title: 'Privacy Policy & Account Deletion | InkPress&Co',
    description: 'Read how InkPress&Co handles personal data, privacy controls, data exports, and permanent account deletion.',
    path: '/privacy',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ]),
  });
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [deletedMsg, setDeletedMsg] = useState('');

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Please type DELETE to confirm permanent account deletion.');
      return;
    }
    setError('');
    setDeleting(true);
    try {
      await apiFetch('/api/auth/settings/account', { method: 'DELETE' });
      await logout();
      setDeletedMsg('Your account has been permanently deleted.');
      setConfirming(false);
      setConfirmText('');
      setTimeout(() => navigate('/'), 1200);
    } catch (err: any) {
      setError(err.message || 'Unable to delete account. Please try again.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Privacy Policy' }]} />
      <div>
        <p className="text-xs font-medium text-ink-muted">Legal &amp; Trust</p>
        <h1 className="mt-1 font-serif text-4xl font-semibold">Privacy Policy</h1>
      </div>

      <div className="p-6 rounded-md border border-line bg-surface space-y-4">
        <p className="text-sm leading-relaxed text-ink-body">
          InkPress&amp;Co collects only the account information needed to authenticate you, attribute your published work, and preserve your personal reading lists and bookmarks. We do not sell personal data, serve third-party behavioral advertising, or track guest readers across external websites.
        </p>
        <p className="text-sm leading-relaxed text-ink-body">
          You can export your account record as JSON, adjust visibility settings, deactivate your account, or permanently delete your data at any time. When using optional Gemini AI features, only the specific draft or prompt you submit is transmitted over server-side APIs—private drafts and direct messages are never automatically shared.
        </p>
      </div>

      <section
        id="delete-account"
        className="p-6 rounded-md border border-red-300 dark:border-red-900/60 bg-surface space-y-4"
      >
        <div>
          <h2 className="font-serif text-2xl font-semibold text-red-800 dark:text-red-300">
            Delete My Account
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
            Permanently remove your InkPress&amp;Co account along with your profile, published articles, drafts, comments, bookmarks, collections, and reading history. This action cannot be undone.
          </p>
        </div>

        {deletedMsg && (
          <div className="p-3 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-800 dark:text-emerald-300">
            {deletedMsg}
          </div>
        )}

        {!user && !deletedMsg ? (
          <div className="pt-1 flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink-secondary">
              Sign in to delete your account.
            </p>
            <Link
              to="/auth/sign-in"
              className="px-4 py-2 rounded-md bg-accent text-accent-fg text-sm font-medium hover:opacity-90"
            >
              Sign In
            </Link>
          </div>
        ) : user && !confirming ? (
          <div className="pt-1 space-y-3">
            <p className="text-xs text-ink-muted">
              Signed in as <span className="font-semibold text-ink">{user.displayName}</span> ({user.email})
            </p>
            <button
              type="button"
              onClick={() => {
                setConfirming(true);
                setError('');
              }}
              className="px-4 py-2 rounded-md bg-red-700 hover:bg-red-800 text-white text-sm font-medium transition-colors"
            >
              Delete My Account
            </button>
          </div>
        ) : user && confirming ? (
          <form onSubmit={handleDeleteAccount} className="pt-2 space-y-3 border-t border-red-200 dark:border-red-900/50">
            <label
              htmlFor="confirm-delete-account"
              className="block text-sm font-medium text-ink"
            >
              Type <span className="font-mono font-semibold text-red-700 dark:text-red-400">DELETE</span> to permanently delete your account ({user.email}):
            </label>
            <input
              id="confirm-delete-account"
              type="text"
              autoFocus
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full max-w-xs px-3.5 py-2 rounded-md border border-red-300 dark:border-red-800 bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-red-400/40"
            />
            {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={deleting}
                className="px-4 py-2 rounded-md bg-red-700 hover:bg-red-800 text-white text-sm font-medium disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Permanently Delete Account'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirming(false);
                  setConfirmText('');
                  setError('');
                }}
                className="px-4 py-2 rounded-md border border-line-strong text-sm font-medium hover:bg-hover"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}

export function TermsPage() {
  usePageSeo({
    title: 'Terms & Licensing | InkPress&Co',
    description: 'Review InkPress&Co publication standards, author copyright terms, licensing options, and community guidelines.',
    path: '/terms',
    robots: 'index, follow',
    jsonLd: buildBreadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Terms & Licensing', path: '/terms' },
    ]),
  });
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Terms & Licensing' }]} />
      <p className="text-xs font-medium text-ink-muted">Publication Standards</p>
      <h1 className="font-serif text-4xl font-semibold">Terms &amp; Licensing</h1>
      <p className="text-sm leading-relaxed text-ink-body">
        InkPress&amp;Co is free for readers and writers. Authors retain copyright and moral ownership of their manuscripts and may choose Creative Commons or All Rights Reserved licensing per article.
      </p>
      <p className="text-sm leading-relaxed text-ink-body">
        By participating in discussions, you agree to refrain from spam, harassment, plagiarism, or impersonation. Reported content is reviewed by human moderators with full audit logging. See also our{' '}
        <Link to="/editorial-policy" className="text-accent hover:underline">Editorial Policy</Link> and{' '}
        <Link to="/corrections" className="text-accent hover:underline">Corrections Policy</Link>.
      </p>
    </div>
  );
}

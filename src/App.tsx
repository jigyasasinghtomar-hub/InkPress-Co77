/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { applyPageSeo } from './lib/seo';
import { HomePage } from './pages/HomePage';
import {
  BookmarksAndHistoryPage,
  CategoriesPage,
  CollectionsPage,
  ExplorePage,
  TaxonomyDetailPage,
} from './pages/ExplorePage';
import { ArticleDetailPage } from './pages/ArticleDetailPage';
import { AuthorProfilePage, AuthorsDirectoryPage } from './pages/AuthorProfilePage';
import {
  ForgotPasswordPage,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
  VerifyEmailPage,
} from './pages/AuthPages';
import { EditorPage } from './pages/EditorPage';
import { DashboardPage } from './pages/DashboardPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { MessagesPage, NotificationsPage, SettingsPage } from './pages/UserWorkspacePages';
import { AdminPage } from './pages/AdminPage';
import {
  AboutPage,
  ContactPage,
  CorrectionsPolicyPage,
  EditorialPolicyPage,
  PrivacyPage,
  TermsPage,
} from './pages/StaticPages';

const PRIVATE_ROUTE_TITLES: Array<{ match: (p: string) => boolean; title: string; description: string }> = [
  { match: (p) => p === '/auth/sign-in', title: 'Sign In | InkPress&Co', description: 'Sign in to your InkPress&Co reader or author account.' },
  { match: (p) => p === '/auth/sign-up', title: 'Create Account | InkPress&Co', description: 'Create a free InkPress&Co account to read, bookmark, and publish essays.' },
  { match: (p) => p.startsWith('/auth/'), title: 'Account Access | InkPress&Co', description: 'Manage access to your InkPress&Co account.' },
  { match: (p) => p.startsWith('/dashboard'), title: 'Author Dashboard | InkPress&Co', description: 'Private author workspace for drafts, analytics, comments, and reader feedback.' },
  { match: (p) => p.startsWith('/settings'), title: 'Account Settings | InkPress&Co', description: 'Private account, privacy, profile, and security settings on InkPress&Co.' },
  { match: (p) => p.startsWith('/admin'), title: 'Administration | InkPress&Co', description: 'Private administration workspace for InkPress&Co.' },
  { match: (p) => p.startsWith('/write') || p.startsWith('/edit/'), title: 'Editorial Studio | InkPress&Co', description: 'Private writing and editing studio on InkPress&Co.' },
  { match: (p) => p === '/notifications', title: 'Notifications | InkPress&Co', description: 'Your private notifications on InkPress&Co.' },
  { match: (p) => p === '/messages', title: 'Messages | InkPress&Co', description: 'Your private messages on InkPress&Co.' },
];

function RouteSeoGuard() {
  const { pathname } = useLocation();
  useEffect(() => {
    const privateRule = PRIVATE_ROUTE_TITLES.find((r) => r.match(pathname));
    if (privateRule) {
      applyPageSeo({
        title: privateRule.title,
        description: privateRule.description,
        robots: 'noindex, nofollow',
      });
    }
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <RouteSeoGuard />
        <AuthProvider>
          <Layout>
            <Routes>
              {/* Public Discovery & Editorial Pages */}
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage mode="explore" />} />
              <Route path="/trending" element={<ExplorePage mode="trending" />} />
              <Route path="/latest" element={<ExplorePage mode="latest" />} />
              <Route path="/featured" element={<ExplorePage mode="featured" />} />
              <Route path="/search" element={<ExplorePage mode="search" />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/categories/:slug" element={<TaxonomyDetailPage kind="category" />} />
              <Route path="/tags/:slug" element={<TaxonomyDetailPage kind="tag" />} />
              <Route path="/blog/:slug" element={<ArticleDetailPage />} />
              <Route path="/authors" element={<AuthorsDirectoryPage />} />
              <Route path="/author/:username" element={<AuthorProfilePage />} />
              <Route path="/collections" element={<CollectionsPage personal={false} />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/editorial-policy" element={<EditorialPolicyPage />} />
              <Route path="/corrections" element={<CorrectionsPolicyPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/terms" element={<TermsPage />} />

              {/* Authentication */}
              <Route path="/auth/sign-in" element={<SignInPage />} />
              <Route path="/auth/sign-up" element={<SignUpPage />} />
              <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
              <Route path="/auth/verify-email" element={<VerifyEmailPage />} />

              {/* User Workspace */}
              <Route path="/following" element={<ExplorePage mode="following" />} />
              <Route path="/bookmarks" element={<BookmarksAndHistoryPage mode="bookmarks" />} />
              <Route path="/reading-history" element={<BookmarksAndHistoryPage mode="history" />} />
              <Route path="/collections/my" element={<CollectionsPage personal />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/messages" element={<MessagesPage />} />
              <Route path="/settings/profile" element={<SettingsPage section="profile" />} />
              <Route path="/settings/account" element={<SettingsPage section="account" />} />
              <Route path="/settings/privacy" element={<SettingsPage section="privacy" />} />
              <Route path="/settings/security" element={<SettingsPage section="security" />} />

              {/* Author Studio & Dashboard */}
              <Route path="/write" element={<EditorPage />} />
              <Route path="/write/preview" element={<EditorPage initialPreview />} />
              <Route path="/edit/:id" element={<EditorPage />} />
              <Route path="/dashboard" element={<DashboardPage section="overview" />} />
              <Route path="/dashboard/articles" element={<DashboardPage section="articles" />} />
              <Route path="/dashboard/drafts" element={<DashboardPage section="drafts" />} />
              <Route path="/dashboard/scheduled" element={<DashboardPage section="scheduled" />} />
              <Route path="/dashboard/analytics" element={<DashboardPage section="analytics" />} />
              <Route path="/dashboard/comments" element={<DashboardPage section="comments" />} />
              <Route path="/dashboard/feedback" element={<DashboardPage section="feedback" />} />
              <Route path="/dashboard/newsletter" element={<DashboardPage section="newsletter" />} />

              {/* AI Editorial Studio */}
              <Route path="/ai-assistant" element={<AiAssistantPage defaultTab="chat" />} />
              <Route path="/ai-assistant/writing" element={<AiAssistantPage defaultTab="writing" />} />
              <Route path="/ai-assistant/seo" element={<AiAssistantPage defaultTab="seo" />} />
              <Route path="/ai-assistant/translation" element={<AiAssistantPage defaultTab="translation" />} />
              <Route path="/ai-assistant/research" element={<AiAssistantPage defaultTab="research" />} />
              <Route path="/ai-assistant/chat" element={<AiAssistantPage defaultTab="chat" />} />

              {/* Administration */}
              <Route path="/admin" element={<AdminPage section="overview" />} />
              <Route path="/admin/users" element={<AdminPage section="users" />} />
              <Route path="/admin/articles" element={<AdminPage section="articles" />} />
              <Route path="/admin/categories" element={<AdminPage section="categories" />} />
              <Route path="/admin/tags" element={<AdminPage section="categories" />} />
              <Route path="/admin/comments" element={<AdminPage section="reports" />} />
              <Route path="/admin/reports" element={<AdminPage section="reports" />} />
              <Route path="/admin/settings" element={<AdminPage section="settings" />} />
              <Route path="/admin/analytics" element={<AdminPage section="analytics" />} />
              <Route path="/admin/audit-logs" element={<AdminPage section="audit-logs" />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

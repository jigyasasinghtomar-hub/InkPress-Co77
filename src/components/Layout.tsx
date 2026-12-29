import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookMarked,
  Check,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Palette,
  PenSquare,
  Search,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { THEME_OPTIONS, useTheme } from '../context/ThemeContext';
import { apiFetch } from '../lib/api';
import { EDITORIAL_SECTIONS } from '../lib/editorialSections';
import { ResilientImage } from './ResilientImage';
import { DeviceNotificationPrompt } from './DeviceNotificationPrompt';

interface SearchSuggestions {
  articles: Array<{ id: number; title: string; slug: string }>;
  categories: Array<{ id: number; name: string; slug: string }>;
  tags: Array<{ id: number; name: string; slug: string }>;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, unreadNotifications, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestions | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setUserMenuOpen(false);
    setThemeMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
        setThemeMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setUserMenuOpen(false);
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<SearchSuggestions>(
          `/api/search/suggestions?q=${encodeURIComponent(trimmed)}`,
        );
        setSuggestions(res);
      } catch {
        setSuggestions(null);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const navLinks = [
    { label: 'Archive', to: '/explore' },
    { label: 'Topics', to: '/categories' },
    { label: 'Authors', to: '/authors' },
    { label: 'Gemini Assistant', to: '/ai-assistant' },
    { label: 'Write', to: '/write' },
  ];

  const isActive = (to: string) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(to));

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Single-Row WordPress-style Editorial Header */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-t-4 border-t-accent border-b border-line no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Publication Wordmark */}
          <Link
            to="/"
            className="font-serif text-[22px] sm:text-2xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
          >
            InkPress&amp;Co
          </Link>

          {/* Zone 2: Clean primary navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-ink-secondary"
          >
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-ink  ${
                  isActive(link.to)
                    ? 'text-ink underline underline-offset-8 decoration-accent decoration-2'
                    : ''
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          {/* Zone 3: Search, Theme, Account */}
          <div className="flex items-center gap-2 shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label={searchOpen ? 'Close search' : 'Search archive'}
              aria-expanded={searchOpen}
              className="p-2 rounded-md text-ink-secondary hover:text-ink hover:bg-soft transition-colors"
            >
              {searchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setThemeMenuOpen((prev) => !prev);
                  setUserMenuOpen(false);
                }}
                aria-label="Choose color theme"
                aria-expanded={themeMenuOpen}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md text-ink-secondary hover:text-ink hover:bg-soft transition-colors"
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-line-strong shrink-0"
                  style={{ background: THEME_OPTIONS.find((t) => t.id === theme)?.bgSwatch || '#FCF6C4' }}
                />
                <Palette className="w-[17px] h-[17px]" />
              </button>

              {themeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Color themes"
                  className="absolute right-0 top-full mt-2 w-56 rounded-md border border-line bg-surface shadow-lg py-2 z-50"
                >
                  <p className="px-3.5 pb-1.5 mb-1 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Color Theme (9)
                  </p>
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          setTheme(opt.id);
                          setThemeMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2 text-sm text-left transition-colors ${
                          active ? 'bg-soft font-semibold text-ink' : 'text-ink-body hover:bg-hover'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-4 h-4 rounded-full border shrink-0 flex items-center justify-center"
                            style={{ backgroundColor: opt.bgSwatch, borderColor: opt.borderSwatch }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: opt.accentSwatch }}
                            />
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-accent shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {user ? (
              <div className="relative flex items-center gap-1">
                <Link
                  to="/notifications"
                  aria-label="Notifications"
                  className="hidden sm:inline-flex p-2 rounded-md text-ink-secondary hover:text-ink hover:bg-soft transition-colors relative"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {unreadNotifications > 0 && (
                    <span className="ml-0.5 text-[11px] font-mono tabular-nums text-accent">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-label="Open account menu"
                  className="flex items-center gap-2 py-1 pl-1 pr-2.5 rounded-md border border-line bg-surface text-sm font-medium hover:bg-hover transition-colors whitespace-nowrap shrink-0"
                >
                  <ResilientImage
                    src={user.avatarUrl}
                    alt={user.displayName}
                    fallbackTitle={user.displayName}
                    isAvatar
                    className="w-6 h-6 rounded-sm object-cover text-[10px]"
                  />
                  <span className="hidden sm:inline max-w-[110px] truncate">{user.displayName}</span>
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-60 rounded-md border border-line bg-surface shadow-lg py-1.5 z-50">
                    <div className="px-4 py-2.5 border-b border-line">
                      <p className="text-sm font-semibold truncate">{user.displayName}</p>
                      <p className="text-xs text-ink-muted truncate">@{user.username}</p>
                    </div>
                    <Link
                      to="/write"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <PenSquare className="w-4 h-4 text-ink-muted" /> Write New Article
                    </Link>
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <LayoutDashboard className="w-4 h-4 text-ink-muted" /> Author Dashboard
                    </Link>
                    <Link
                      to={`/author/${user.username}`}
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <BookMarked className="w-4 h-4 text-ink-muted" /> Public Profile
                    </Link>
                    <Link
                      to="/bookmarks"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <BookMarked className="w-4 h-4 text-ink-muted" /> Bookmarks &amp; Lists
                    </Link>
                    <Link
                      to="/notifications"
                      className="flex items-center justify-between px-4 py-2 text-sm hover:bg-hover"
                    >
                      <span className="flex items-center gap-2.5">
                        <Bell className="w-4 h-4 text-ink-muted" /> Notifications
                      </span>
                      {unreadNotifications > 0 && (
                        <span className="text-xs font-mono tabular-nums text-accent">
                          {unreadNotifications}
                        </span>
                      )}
                    </Link>
                    <Link
                      to="/messages"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <MessageSquare className="w-4 h-4 text-ink-muted" /> Messages
                    </Link>
                    <Link
                      to="/settings/profile"
                      className="flex items-center gap-2.5 px-4 py-2 text-sm hover:bg-hover"
                    >
                      <Settings className="w-4 h-4 text-ink-muted" /> Settings
                    </Link>
                    {(user.role === 'admin' || user.role === 'moderator') && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2.5 px-4 py-2 text-sm text-accent font-medium hover:bg-hover"
                      >
                        <ShieldCheck className="w-4 h-4" /> Administration
                      </Link>
                    )}
                    <div className="my-1 border-t border-line" />
                    <button
                      type="button"
                      onClick={() => logout()}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-left text-red-700 dark:text-red-400 hover:bg-hover"
                    >
                      <LogOut className="w-4 h-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/auth/sign-in"
                className="px-4 py-2 rounded-md bg-accent text-accent-fg text-sm font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-md border border-line"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Editorial Desk Sections Strip */}
        <nav
          aria-label="Editorial sections"
          className="border-t border-line/80 bg-surface/90 overflow-x-auto"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 h-9 flex items-center gap-5 sm:gap-6 text-xs font-medium text-ink-secondary whitespace-nowrap">
            {EDITORIAL_SECTIONS.map((sec) => {
              const active = location.pathname === `/categories/${sec.slug}`;
              return (
                <Link
                  key={sec.slug}
                  to={`/categories/${sec.slug}`}
                  className={`shrink-0 py-1 transition-colors hover:text-accent ${
                    active ? 'text-accent font-semibold underline underline-offset-8 decoration-accent decoration-2' : ''
                  }`}
                >
                  {sec.navLabel}
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Clean Expandable Search Bar (desktop & mobile, zero clipping) */}
        {searchOpen && (
          <div className="border-t border-line bg-soft">
            <div className="max-w-3xl mx-auto px-4 sm:px-8 py-4">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-subtle" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search articles, topics, or authors"
                    aria-label="Global article search"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-md border border-line-strong bg-surface text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium shrink-0"
                >
                  Search
                </button>
              </form>

              {suggestions && (suggestions.articles.length > 0 || suggestions.categories.length > 0) && (
                <div className="mt-4 pt-3 border-t border-line space-y-3">
                  {suggestions.articles.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-ink-muted mb-1.5">Articles</p>
                      <div className="space-y-1">
                        {suggestions.articles.map((a) => (
                          <Link
                            key={a.id}
                            to={`/blog/${a.slug}`}
                            className="block py-1 text-sm font-serif hover:text-accent truncate"
                          >
                            {a.title}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                  {suggestions.categories.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-ink-muted mb-1.5">Topics</p>
                      <div className="flex flex-wrap gap-4">
                        {suggestions.categories.map((c) => (
                          <Link
                            key={c.id}
                            to={`/categories/${c.slug}`}
                            className="text-sm text-accent hover:underline"
                          >
                            {c.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-line bg-surface px-4 py-4 space-y-1"
          >
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="block py-2.5 text-sm font-medium border-b border-line last:border-b-0"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-2 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted pt-1 pb-1">
                Editorial Sections
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 pb-2 border-b border-line">
                {EDITORIAL_SECTIONS.map((sec) => (
                  <Link
                    key={sec.slug}
                    to={`/categories/${sec.slug}`}
                    className="py-1.5 text-sm text-ink-secondary hover:text-accent"
                  >
                    {sec.navLabel}
                  </Link>
                ))}
              </div>
              <Link to="/trending" className="block py-2 text-sm text-ink-secondary">Trending</Link>
              <Link to="/collections" className="block py-2 text-sm text-ink-secondary">Collections</Link>
              {user && (
                <>
                  <Link to="/dashboard" className="block py-2 text-sm text-ink-secondary">Author Dashboard</Link>
                  <Link to="/bookmarks" className="block py-2 text-sm text-ink-secondary">Bookmarks</Link>
                  <Link to="/notifications" className="block py-2 text-sm text-ink-secondary">Notifications</Link>
                  <Link to="/settings/profile" className="block py-2 text-sm text-ink-secondary">Settings</Link>
                  {(user.role === 'admin' || user.role === 'moderator') && (
                    <Link to="/admin" className="block py-2 text-sm font-medium text-accent">
                      Administration
                    </Link>
                  )}
                </>
              )}
            </div>
            <div className="pt-3 mt-2 border-t border-line">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2">
                Color Theme
              </p>
              <div className="grid grid-cols-3 gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTheme(opt.id)}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border text-[11px] font-medium truncate ${
                        active ? 'border-accent bg-soft text-ink' : 'border-line bg-surface text-ink-secondary'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border shrink-0"
                        style={{ backgroundColor: opt.bgSwatch, borderColor: opt.borderSwatch }}
                      />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        )}
      </header>

      <DeviceNotificationPrompt />

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Crisp Editorial Footer */}
      <footer className="mt-24 border-t border-accent bg-footer no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <Link to="/" className="font-serif text-xl font-bold tracking-tight text-ink">
              InkPress&amp;Co
            </Link>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              Independent publishing for essays, reporting, and thoughtful criticism. Open access for readers and writers.
            </p>
          </div>

          <div>
            <h3 className="font-sans text-xs font-semibold tracking-wide text-ink">
              Sections
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-secondary">
              <li><Link to="/explore" className="hover:text-ink ">Archive</Link></li>
              <li><Link to="/trending" className="hover:text-ink ">Trending</Link></li>
              <li><Link to="/latest" className="hover:text-ink ">Latest</Link></li>
              <li><Link to="/categories" className="hover:text-ink ">Topics</Link></li>
              <li><Link to="/collections" className="hover:text-ink ">Collections</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-sans text-xs font-semibold tracking-wide text-ink">
              Contributors
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-secondary">
              <li><Link to="/write" className="hover:text-ink ">Submit an Essay</Link></li>
              <li><Link to="/dashboard" className="hover:text-ink ">Author Dashboard</Link></li>
              <li><Link to="/ai-assistant" className="hover:text-ink ">Gemini Assistant</Link></li>
              <li><Link to="/authors" className="hover:text-ink ">Authors Directory</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="font-sans text-xs font-semibold tracking-wide text-ink">
              Publication
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-ink-secondary">
              <li><Link to="/about" className="hover:text-ink">About</Link></li>
              <li><Link to="/editorial-policy" className="hover:text-ink">Editorial Policy</Link></li>
              <li><Link to="/corrections" className="hover:text-ink">Corrections Policy</Link></li>
              <li><Link to="/contact" className="hover:text-ink">Contact</Link></li>
              <li><Link to="/privacy" className="hover:text-ink">Privacy</Link></li>
              <li><Link to="/terms" className="hover:text-ink">Terms</Link></li>
              <li>
                <a href="/rss.xml" className="hover:text-ink">RSS</a>
                <span className="mx-2 text-ink-subtle">/</span>
                <a href="/sitemap.xml" className="hover:text-ink">Sitemap</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-line py-5 px-4 sm:px-8 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} InkPress&amp;Co. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

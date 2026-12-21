import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Copy,
  Edit3,
  Flag,
  FolderPlus,
  Heart,
  Highlighter,
  Maximize2,
  Minimize2,
  Printer,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Article, Collection, CommentItem } from '../types';
import { extractTableOfContents } from '../utils/editorial';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { ResilientImage } from '../components/ResilientImage';
import { ArticleCard, formatEditorialDate } from '../components/ArticleCard';
import { ReaderFeedbackPrompt } from '../components/ReaderFeedbackPrompt';
import { DeleteArticleModal } from '../components/DeleteArticleModal';
import { useAuth } from '../context/AuthContext';
import { Breadcrumbs } from '../components/Breadcrumbs';
import {
  buildBreadcrumbJsonLd,
  isGenuinelyUpdated,
  SITE_NAME,
  SITE_URL,
  toAbsoluteUrl,
  usePageSeo,
} from '../lib/seo';

export function ArticleDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, openAuthPrompt } = useAuth();

  const [article, setArticle] = useState<Article | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [related, setRelated] = useState<Article[]>([]);
  const [isFollowingAuthor, setIsFollowingAuthor] = useState(false);
  const [highlights, setHighlights] = useState<Array<{ id: number; quoteText: string; note: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Reading preferences
  const [distractionFree, setDistractionFree] = useState(false);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [fontFamily, setFontFamily] = useState<'sans' | 'serif'>('serif');
  const [readingWidth, setReadingWidth] = useState<'narrow' | 'standard' | 'wide'>('standard');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Interactions
  const [commentText, setCommentText] = useState('');
  const [replyParentId, setReplyParentId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [highlightQuote, setHighlightQuote] = useState('');
  const [highlightNote, setHighlightNote] = useState('');
  const [showHighlightBox, setShowHighlightBox] = useState(false);
  const [myCollections, setMyCollections] = useState<Collection[]>([]);
  const [showCollectionMenu, setShowCollectionMenu] = useState(false);
  const [collectionFeedback, setCollectionFeedback] = useState('');

  // AI Reader Companion
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTask, setAiTask] = useState<'summary' | 'explain' | 'faq' | 'study' | 'translate'>('summary');
  const [translateLang, setTranslateLang] = useState('Hindi');
  const [aiOutput, setAiOutput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError('');
    setAiOutput('');
    apiFetch<{
      article: Article;
      comments: CommentItem[];
      isFollowingAuthor: boolean;
      highlights: Array<{ id: number; quoteText: string; note: string }>;
      related: Article[];
    }>(`/api/articles/${slug}`)
      .then((res) => {
        setArticle(res.article);
        setComments(res.comments);
        setIsFollowingAuthor(res.isFollowingAuthor);
        setHighlights(res.highlights || []);
        setRelated(res.related || []);
      })
      .catch((err) => setError(err.message || 'Unable to load article.'))
      .finally(() => setLoading(false));

    return () => {
      window.speechSynthesis?.cancel();
    };
  }, [slug]);

  useEffect(() => {
    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / docHeight) * 100)));
      setScrollProgress(pct);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!user || !article || scrollProgress < 20) return;
    const timer = setTimeout(() => {
      apiFetch(`/api/articles/${article.id}/progress`, {
        method: 'POST',
        body: JSON.stringify({ progressPercent: scrollProgress }),
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [scrollProgress, user, article?.id]);

  const toc = useMemo(() => (article ? extractTableOfContents(article.content) : []), [article]);

  const handleReact = async (reactionType: 'like' | 'insightful' | 'inspiring') => {
    if (!user) {
      openAuthPrompt('Sign in free to react to essays and support independent writers.');
      return;
    }
    if (!article) return;
    const res = await apiFetch<{ likesCount: number; viewerReactions: string[] }>(
      `/api/articles/${article.id}/like`,
      { method: 'POST', body: JSON.stringify({ reactionType }) },
    );
    setArticle({ ...article, likesCount: res.likesCount, viewerReactions: res.viewerReactions });
  };

  const handleClap = async () => {
    if (!user) {
      openAuthPrompt('Sign in free to applaud essays.');
      return;
    }
    if (!article) return;
    const res = await apiFetch<{ clapsCount: number }>(`/api/articles/${article.id}/clap`, { method: 'POST' });
    setArticle({ ...article, clapsCount: res.clapsCount });
  };

  const handleBookmark = async () => {
    if (!user) {
      openAuthPrompt('Create a free account to bookmark articles.');
      return;
    }
    if (!article) return;
    const res = await apiFetch<{ bookmarked: boolean }>(`/api/articles/${article.id}/bookmark`, { method: 'POST' });
    setArticle({ ...article, isBookmarked: res.bookmarked });
  };

  const handleFollowAuthor = async () => {
    if (!user) {
      openAuthPrompt('Sign in free to follow authors.');
      return;
    }
    if (!article?.author) return;
    const res = await apiFetch<{ following: boolean }>(`/api/authors/${article.author.id}/follow`, {
      method: 'POST',
    });
    setIsFollowingAuthor(res.following);
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const toggleSpeech = () => {
    if (!article || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(`${article.title}. ${article.subtitle}. ${article.content}`);
    utterance.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  };

  const handlePostComment = async (e: React.FormEvent, parentId: number | null = null) => {
    e.preventDefault();
    if (!user) {
      openAuthPrompt('Sign in free to join the discussion and reply to comments.');
      return;
    }
    if (!article) return;
    const text = parentId ? replyText : commentText;
    if (!text.trim()) return;

    const res = await apiFetch<{ comment: CommentItem }>(`/api/articles/${article.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: text, parentId }),
    });
    setComments((prev) => [...prev, res.comment]);
    setArticle({ ...article, commentsCount: article.commentsCount + 1 });
    if (parentId) {
      setReplyParentId(null);
      setReplyText('');
    } else {
      setCommentText('');
    }
  };

  const handleSaveCommentEdit = async (commentId: number) => {
    const res = await apiFetch<{ comment: CommentItem }>(`/api/articles/comments/${commentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content: editingCommentText }),
    });
    setComments((prev) => prev.map((c) => (c.id === commentId ? res.comment : c)));
    setEditingCommentId(null);
  };

  const handleDeleteComment = async (commentId: number) => {
    await apiFetch(`/api/articles/comments/${commentId}`, { method: 'DELETE' });
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  };

  const handleConfirmDeleteArticle = async () => {
    if (!article) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiFetch(`/api/articles/${article.id}`, { method: 'DELETE' });
      setDeleteOpen(false);
      navigate('/dashboard/articles');
    } catch (err: any) {
      setDeleteError(err?.message || 'Unable to delete article.');
    } finally {
      setDeleting(false);
    }
  };

  const handleReport = async (targetType: 'article' | 'comment', targetId: number) => {
    if (!user) {
      openAuthPrompt('Sign in to report inappropriate content.');
      return;
    }
    await apiFetch('/api/articles/reports', {
      method: 'POST',
      body: JSON.stringify({ targetType, targetId, reason: 'Community moderation review requested' }),
    });
    setCollectionFeedback('Report submitted for human moderation review.');
    setTimeout(() => setCollectionFeedback(''), 3000);
  };

  const handleAddHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !article || !highlightQuote.trim()) return;
    const res = await apiFetch<{ highlight: { id: number; quoteText: string; note: string } }>(
      `/api/articles/${article.id}/highlight`,
      { method: 'POST', body: JSON.stringify({ quoteText: highlightQuote, note: highlightNote }) },
    );
    setHighlights((prev) => [res.highlight, ...prev]);
    setHighlightQuote('');
    setHighlightNote('');
    setShowHighlightBox(false);
  };

  const handleOpenCollections = async () => {
    if (!user) {
      openAuthPrompt('Sign in free to save articles to reading collections.');
      return;
    }
    setShowCollectionMenu((prev) => !prev);
    const res = await apiFetch<{ collections: Collection[] }>('/api/collections/my');
    setMyCollections(res.collections);
  };

  const handleAddToCollection = async (collectionId: number) => {
    if (!article) return;
    await apiFetch(`/api/collections/${collectionId}/articles`, {
      method: 'POST',
      body: JSON.stringify({ articleId: article.id }),
    });
    setShowCollectionMenu(false);
    setCollectionFeedback('Added to reading collection.');
    setTimeout(() => setCollectionFeedback(''), 2500);
  };

  const runAiCompanion = async (taskOverride?: typeof aiTask) => {
    if (!article) return;
    const currentTask = taskOverride || aiTask;
    setAiLoading(true);
    setAiError('');
    try {
      if (currentTask === 'translate') {
        const res = await apiFetch<{ translatedText: string }>('/api/ai/translate', {
          method: 'POST',
          body: JSON.stringify({ text: article.content, targetLanguage: translateLang }),
        });
        setAiOutput(res.translatedText);
      } else {
        const res = await apiFetch<{ output: string }>('/api/ai/summarise', {
          method: 'POST',
          body: JSON.stringify({ text: article.content, task: currentTask }),
        });
        setAiOutput(res.output);
      }
    } catch (err: any) {
      setAiError(err.message || 'AI assistance is temporarily unavailable. Please try again later.');
    } finally {
      setAiLoading(false);
    }
  };

  const canonicalPath = article ? `/blog/${article.slug}` : `/blog/${slug || ''}`;
  const isIndexableArticle = Boolean(
    article && article.status === 'published' && article.visibility === 'public',
  );
  const articleDescription = article
    ? (article.seoDescription || article.excerpt || article.subtitle || `Read "${article.title}" on InkPress&Co.`).replace(/\s+/g, ' ').trim()
    : 'Read original essays and criticism on InkPress&Co.';
  const articleImage = article?.coverImage ? toAbsoluteUrl(article.coverImage) : undefined;
  const genuinelyUpdated = article
    ? isGenuinelyUpdated(article.publishedAt || article.createdAt, article.updatedAt)
    : false;
  const primaryCategory = article?.categories?.[0] || null;
  const breadcrumbItems = article
    ? [
        { name: 'Home', path: '/' },
        ...(primaryCategory ? [{ name: primaryCategory.name, path: `/categories/${primaryCategory.slug}` }] : [{ name: 'Archive', path: '/explore' }]),
        { name: article.title, path: canonicalPath },
      ]
    : [];
  const articleJsonLd =
    article && isIndexableArticle
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: article.seoTitle || article.title,
            description: articleDescription,
            mainEntityOfPage: {
              '@type': 'WebPage',
              '@id': `${SITE_URL}${canonicalPath}`,
            },
            url: `${SITE_URL}${canonicalPath}`,
            image: articleImage ? [articleImage] : undefined,
            datePublished: article.publishedAt || article.createdAt,
            dateModified: genuinelyUpdated ? article.updatedAt : article.publishedAt || article.createdAt,
            wordCount: article.wordCount || undefined,
            articleSection: primaryCategory?.name || undefined,
            author: article.author
              ? {
                  '@type': 'Person',
                  name: article.author.displayName,
                  url: `${SITE_URL}/author/${article.author.username}`,
                }
              : undefined,
            publisher: {
              '@type': 'Organization',
              name: SITE_NAME,
              url: `${SITE_URL}/`,
              logo: {
                '@type': 'ImageObject',
                url: `${SITE_URL}/favicon.ico`,
              },
            },
          },
          buildBreadcrumbJsonLd(breadcrumbItems),
        ]
      : null;

  usePageSeo(
    article
      ? {
          title: `${article.seoTitle || article.title} | InkPress&Co`,
          description: articleDescription,
          path: canonicalPath,
          robots: isIndexableArticle ? 'index, follow' : 'noindex, nofollow',
          image: articleImage,
          imageAlt: article.coverAlt || `${article.title} — featured cover image`,
          ogType: 'article',
          publishedTime: article.publishedAt || article.createdAt,
          modifiedTime: genuinelyUpdated ? article.updatedAt : article.publishedAt || article.createdAt,
          authorName: article.author?.displayName || null,
          section: primaryCategory?.name || null,
          jsonLd: articleJsonLd,
        }
      : !loading
        ? {
            title: 'Essay Unavailable | InkPress&Co',
            description: 'The requested essay could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
          }
        : null,
  );

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 py-20 text-center text-sm text-ink-muted">Loading essay...</div>;
  }

  if (error || !article) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <h1 className="font-serif text-3xl font-semibold">Essay Unavailable</h1>
        <p className="mt-3 text-sm text-ink-secondary">{error || 'This essay could not be found.'}</p>
        <Link to="/explore" className="inline-block mt-5 text-sm font-medium text-accent hover:underline">
          Return to Archive
        </Link>
      </div>
    );
  }

  const canManageArticle = Boolean(
    user && (user.id === article.authorId || user.role === 'admin'),
  );

  const widthClass =
    readingWidth === 'narrow' ? 'max-w-xl' : readingWidth === 'wide' ? 'max-w-4xl' : 'max-w-2xl';

  const topLevelComments = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<number, CommentItem[]>();
  for (const c of comments) {
    if (c.parentId) {
      const arr = repliesByParent.get(c.parentId) || [];
      arr.push(c);
      repliesByParent.set(c.parentId, arr);
    }
  }

  return (
    <div>
      {/* Reading Progress Bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-transparent no-print">
        <div
          className="h-full bg-accent transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      <article className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-16">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            primaryCategory
              ? { label: primaryCategory.name, to: `/categories/${primaryCategory.slug}` }
              : { label: 'Archive', to: '/explore' },
            { label: article.title },
          ]}
          className="max-w-3xl mx-auto mb-6 flex justify-center"
        />

        {/* Article Header */}
        <header className="max-w-3xl mx-auto text-center">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-ink-muted">
            {article.categories.map((cat, idx) => (
              <React.Fragment key={cat.id}>
                {idx > 0 && <span aria-hidden="true">/</span>}
                <Link to={`/categories/${cat.slug}`} className="font-medium text-accent hover:underline">
                  {cat.name}
                </Link>
              </React.Fragment>
            ))}
            {article.categories.length > 0 && <span aria-hidden="true">·</span>}
            <span>
              Published{' '}
              <time dateTime={article.publishedAt || article.createdAt}>
                {formatEditorialDate(article.publishedAt || article.createdAt)}
              </time>
            </span>
            {genuinelyUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Updated{' '}
                  <time dateTime={article.updatedAt}>
                    {formatEditorialDate(article.updatedAt)}
                  </time>
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.readingTimeMinutes} min read</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{article.viewsCount} views</span>
          </div>

          <h1 className="mt-4 font-serif text-3xl sm:text-5xl font-semibold leading-tight text-ink">
            {article.title}
          </h1>

          {article.subtitle && (
            <p className="mt-4 text-lg sm:text-xl leading-relaxed text-ink-secondary">
              {article.subtitle}
            </p>
          )}

          {/* Author Byline & Actions */}
          <div className="mt-8 pt-6 border-t border-line flex flex-wrap items-center justify-between gap-4 text-left">
            {article.author && (
              <div className="flex items-center gap-3">
                <Link to={`/author/${article.author.username}`}>
                  <ResilientImage
                    src={article.author.avatarUrl}
                    alt={`Portrait of ${article.author.displayName}`}
                    fallbackTitle={article.author.displayName}
                    isAvatar
                    className="w-11 h-11 rounded-full object-cover"
                  />
                </Link>
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/author/${article.author.username}`}
                      rel="author"
                      className="text-sm font-semibold hover:underline"
                    >
                      {article.author.displayName}
                    </Link>
                    {article.author.isVerifiedAuthor && (
                      <span className="text-xs text-accent">· Verified Author</span>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted">@{article.author.username}</p>
                </div>
                {user?.id !== article.author.id && (
                  <button
                    type="button"
                    onClick={handleFollowAuthor}
                    className={`ml-2 px-3 py-1 rounded-md text-xs font-medium border transition-colors ${
                      isFollowingAuthor
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-line-strong hover:bg-soft'
                    }`}
                  >
                    {isFollowingAuthor ? 'Following' : 'Follow'}
                  </button>
                )}
                {canManageArticle && (
                  <div className="ml-2 flex items-center gap-1.5 no-print">
                    <Link
                      to={`/edit/${article.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-line-strong text-xs font-medium hover:bg-soft transition-colors"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setDeleteOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Reading Preferences Strip */}
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => setFontFamily((f) => (f === 'serif' ? 'sans' : 'serif'))}
                className="px-2.5 py-1.5 rounded-md border border-line text-xs hover:bg-soft"
              >
                {fontFamily === 'serif' ? 'Serif' : 'Sans'}
              </button>
              <button
                type="button"
                onClick={() => setFontSize((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))}
                className="px-2.5 py-1.5 rounded-md border border-line text-xs hover:bg-soft"
              >
                Text: {fontSize.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setReadingWidth((w) => (w === 'narrow' ? 'standard' : w === 'standard' ? 'wide' : 'narrow'))}
                className="px-2.5 py-1.5 rounded-md border border-line text-xs hover:bg-soft"
              >
                Width: {readingWidth}
              </button>
              <button
                type="button"
                onClick={toggleSpeech}
                aria-label={speaking ? 'Stop text to speech' : 'Listen to article'}
                className="p-1.5 rounded-md border border-line hover:bg-soft"
              >
                {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Print or save PDF"
                className="p-1.5 rounded-md border border-line hover:bg-soft"
              >
                <Printer className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDistractionFree((d) => !d)}
                aria-label={distractionFree ? 'Exit distraction-free mode' : 'Distraction-free reading mode'}
                className="p-1.5 rounded-md border border-line hover:bg-soft"
              >
                {distractionFree ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Cover Image */}
        {article.coverImage && (
          <figure className="max-w-4xl mx-auto mt-10">
            <ResilientImage
              src={article.coverImage}
              alt={article.coverAlt || `${article.title} — featured cover image`}
              fallbackTitle={article.title}
              loading="eager"
              fetchPriority="high"
              className="w-full max-h-[540px] object-cover rounded-xl border border-line"
            />
            {article.coverCaption && (
              <figcaption className="mt-2.5 text-xs font-serif italic text-ink-muted text-center">
                {article.coverCaption}
              </figcaption>
            )}
          </figure>
        )}

        {/* Audio / Video Media Player if configured */}
        {article.mediaUrl && article.mediaType === 'audio' && (
          <div className="max-w-2xl mx-auto mt-8 p-4 rounded-xl border border-line bg-surface">
            <p className="text-xs uppercase tracking-wider text-ink-muted mb-2">Audio Edition</p>
            <audio controls src={article.mediaUrl} className="w-full" />
          </div>
        )}

        {/* Body & Margin TOC */}
        <div className={`mt-12 mx-auto ${distractionFree ? widthClass : 'max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-12'}`}>
          {!distractionFree && (
            <aside className="hidden lg:block lg:col-span-3 no-print">
              <div className="sticky top-24 space-y-8">
                {toc.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-ink-muted mb-3">
                      Contents
                    </p>
                    <ul className="space-y-2 text-sm border-t border-line pt-3">
                      {toc.map((h) => (
                        <li key={h.id} className={h.level === 3 ? 'pl-4 text-xs' : h.level === 2 ? 'pl-2' : ''}>
                          <a
                            href={`#${h.id}`}
                            className="text-ink-secondary hover:text-accent transition-colors line-clamp-1"
                          >
                            {h.text}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pt-4 border-t border-line space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setAiOpen((o) => !o)}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> AI Reader Companion
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) return openAuthPrompt('Sign in free to save personal highlights.');
                      setShowHighlightBox((b) => !b);
                    }}
                    className="w-full flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft transition-colors"
                  >
                    <Highlighter className="w-3.5 h-3.5" /> Highlight Passage
                  </button>
                </div>
              </div>
            </aside>
          )}

          {/* Main Reading Column */}
          <div className={distractionFree ? '' : 'lg:col-span-9'}>
            <div className={`${widthClass} mx-auto`}>
              {/* AI Companion Panel */}
              {aiOpen && (
                <div className="mb-8 p-6 rounded-xl border border-line bg-soft/80 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
                    <div>
                      <h2 className="font-serif text-lg font-semibold">AI Reader Companion</h2>
                      <p className="text-xs text-ink-muted">
                        Summaries, clarifications, study questions, and multilingual translations via Gemini.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiOpen(false)}
                      className="text-xs text-ink-muted hover:underline"
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {(
                      [
                        ['summary', 'Key Takeaways'],
                        ['explain', 'Explain Simply'],
                        ['faq', 'Generate FAQs'],
                        ['study', 'Study Questions'],
                        ['translate', 'Translate'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setAiTask(key);
                          if (key !== 'translate') runAiCompanion(key);
                        }}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                          aiTask === key
                            ? 'bg-accent text-accent-fg border-transparent'
                            : 'border-line-strong bg-surface'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {aiTask === 'translate' && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        value={translateLang}
                        onChange={(e) => setTranslateLang(e.target.value)}
                        aria-label="Target translation language"
                        className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs"
                      >
                        {['Hindi', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'Spanish', 'French', 'German', 'Japanese'].map((lang) => (
                          <option key={lang} value={lang}>{lang}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => runAiCompanion('translate')}
                        className="px-3.5 py-1.5 rounded-md bg-accent text-accent-fg text-xs font-medium"
                      >
                        Translate Essay
                      </button>
                    </div>
                  )}

                  {aiLoading && <p className="mt-4 text-xs text-ink-muted">Generating editorial notes...</p>}
                  {aiError && <p className="mt-4 text-xs text-red-700 dark:text-red-400">{aiError}</p>}
                  {aiOutput && (
                    <div className="mt-4 pt-4 border-t border-line text-sm">
                      {aiTask === 'translate' && (
                        <p className="text-xs uppercase tracking-wider text-ink-muted mb-2">
                          Translated Edition ({translateLang}) — AI-assisted draft
                        </p>
                      )}
                      <MarkdownRenderer content={aiOutput} fontSize="sm" />
                    </div>
                  )}
                </div>
              )}

              {/* Highlight Saver */}
              {showHighlightBox && (
                <form
                  onSubmit={handleAddHighlight}
                  className="mb-8 p-5 rounded-xl border border-line bg-surface space-y-3 no-print"
                >
                  <p className="text-xs uppercase tracking-wider text-ink-muted">Save Passage Highlight</p>
                  <textarea
                    required
                    rows={2}
                    value={highlightQuote}
                    onChange={(e) => setHighlightQuote(e.target.value)}
                    placeholder="Paste or type a memorable sentence from the essay..."
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                  />
                  <input
                    type="text"
                    value={highlightNote}
                    onChange={(e) => setHighlightNote(e.target.value)}
                    placeholder="Optional margin note..."
                    className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-accent text-accent-fg text-xs font-medium"
                    >
                      Save Highlight
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHighlightBox(false)}
                      className="px-4 py-1.5 rounded-lg border border-line-strong text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Essay Content */}
              <MarkdownRenderer
                content={article.content}
                fontSize={fontSize}
                fontFamily={fontFamily}
                dropCap
              />

              {/* Personal Highlights */}
              {highlights.length > 0 && (
                <div className="mt-10 pt-6 border-t border-line">
                  <h3 className="font-serif text-lg font-semibold mb-3">Your Margin Highlights</h3>
                  <div className="space-y-3">
                    {highlights.map((h) => (
                      <div key={h.id} className="p-4 rounded-lg bg-soft text-sm">
                        <p className="font-serif italic">&ldquo;{h.quoteText}&rdquo;</p>
                        {h.note && <p className="mt-1 text-xs text-ink-muted">Note: {h.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* References & Citations */}
              {article.referencesList && article.referencesList.length > 0 && (
                <section className="mt-10 pt-6 border-t border-line">
                  <h3 className="font-serif text-lg font-semibold mb-3">References &amp; Citations</h3>
                  <ol className="list-decimal pl-5 space-y-2 text-sm text-ink-secondary">
                    {article.referencesList.map((ref, idx) => (
                      <li key={idx}>
                        <span className="font-medium text-ink">{ref.title}</span>
                        {ref.note && <span className="text-ink-muted"> — {ref.note}</span>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Tags, Standards & License */}
              <div className="mt-10 pt-6 border-t border-line space-y-3 text-xs text-ink-muted">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap gap-3">
                    {article.tags.map((t) => (
                      <Link key={t.id} to={`/tags/${t.slug}`} className="hover:text-accent hover:underline">
                        #{t.name}
                      </Link>
                    ))}
                  </div>
                  <span>License: {article.license}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/60">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link to="/editorial-policy" className="hover:text-accent hover:underline">
                      Editorial Policy
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link to="/corrections" className="hover:text-accent hover:underline">
                      Report a Correction
                    </Link>
                  </div>
                  {primaryCategory && (
                    <Link to={`/categories/${primaryCategory.slug}`} className="text-accent hover:underline font-medium">
                      More in {primaryCategory.name} →
                    </Link>
                  )}
                </div>
              </div>

              {/* Engagement Action Bar */}
              <div className="mt-6 py-4 border-y border-line flex flex-wrap items-center justify-between gap-3 no-print">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReact('like')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      article.viewerReactions.includes('like')
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-line-strong hover:bg-soft'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" fill={article.viewerReactions.includes('like') ? 'currentColor' : 'none'} />
                    <span className="tabular-nums">Like ({article.likesCount})</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClap}
                    className="px-3 py-1.5 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft tabular-nums"
                  >
                    Applaud ({article.clapsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReact('insightful')}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                      article.viewerReactions.includes('insightful')
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-line-strong'
                    }`}
                  >
                    Insightful
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 relative">
                  <button
                    type="button"
                    onClick={handleBookmark}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={article.isBookmarked ? 'currentColor' : 'none'} />
                    {article.isBookmarked ? 'Saved' : 'Bookmark'}
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenCollections}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
                  >
                    <FolderPlus className="w-3.5 h-3.5" /> Save to List
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'Copied' : 'Share'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReport('article', article.id)}
                    aria-label="Report article"
                    className="p-1.5 rounded-lg border border-line-strong text-ink-muted hover:text-red-600"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>

                  {showCollectionMenu && (
                    <div className="absolute right-0 bottom-11 w-60 rounded-xl border border-line bg-surface shadow-lg p-3 z-30">
                      <p className="text-xs font-semibold mb-2">Add to Collection</p>
                      {myCollections.length === 0 ? (
                        <Link to="/collections/my" className="text-xs text-accent hover:underline">
                          Create your first collection →
                        </Link>
                      ) : (
                        myCollections.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleAddToCollection(c.id)}
                            className="w-full text-left py-1.5 px-2 text-xs rounded hover:bg-soft truncate"
                          >
                            {c.title}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              {collectionFeedback && (
                <p className="mt-3 text-xs text-emerald-800 dark:text-emerald-400">{collectionFeedback}</p>
              )}

              <ReaderFeedbackPrompt
                articleId={article.id}
                authorName={article.author?.displayName}
              />

              {/* Comments Section */}
              <section className="mt-12 no-print">
                <h2 className="font-serif text-2xl font-semibold">
                  Reader Discussion ({comments.length})
                </h2>

                {user ? (
                  <form onSubmit={(e) => handlePostComment(e, null)} className="mt-5 space-y-3">
                    <textarea
                      required
                      rows={3}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="Add a thoughtful response to this essay..."
                      aria-label="Write a comment"
                      className="w-full px-4 py-3 rounded-xl border border-line-strong bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
                    />
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-accent text-accent-fg text-sm font-medium"
                    >
                      Post Response
                    </button>
                  </form>
                ) : (
                  <div className="mt-4 p-5 rounded-xl border border-line bg-soft/60 flex flex-wrap items-center justify-between gap-4">
                    <p className="text-sm text-ink-secondary">
                      Sign in with a free account to post responses and reply to readers.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthPrompt()}
                      className="px-4 py-2 rounded-lg bg-accent text-accent-fg text-xs font-medium"
                    >
                      Sign In to Respond
                    </button>
                  </div>
                )}

                <div className="mt-8 space-y-6">
                  {topLevelComments.map((comment) => {
                    const replies = repliesByParent.get(comment.id) || [];
                    const isMine = user && (user.id === comment.userId || user.role === 'admin');
                    return (
                      <div key={comment.id} className="pb-6 border-b border-line last:border-b-0">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <ResilientImage
                              src={comment.author?.avatarUrl}
                              alt={comment.author?.displayName || 'Reader'}
                              fallbackTitle={comment.author?.displayName || 'Reader'}
                              isAvatar
                              className="w-8 h-8 rounded-full object-cover text-xs"
                            />
                            <div>
                              <span className="text-sm font-semibold">
                                {comment.author?.displayName || 'Reader'}
                              </span>
                              <span className="ml-2 text-xs text-ink-muted">
                                {formatEditorialDate(comment.createdAt)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-xs text-ink-muted">
                            <button
                              type="button"
                              onClick={() => {
                                if (!user) return openAuthPrompt();
                                setReplyParentId(replyParentId === comment.id ? null : comment.id);
                              }}
                              className="hover:underline"
                            >
                              Reply
                            </button>
                            {isMine && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommentId(comment.id);
                                    setEditingCommentText(comment.content);
                                  }}
                                  className="hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment.id)}
                                  className="text-red-600 hover:underline"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleReport('comment', comment.id)}
                              className="hover:text-red-600"
                            >
                              Report
                            </button>
                          </div>
                        </div>

                        {editingCommentId === comment.id ? (
                          <div className="mt-3 space-y-2">
                            <textarea
                              rows={2}
                              value={editingCommentText}
                              onChange={(e) => setEditingCommentText(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleSaveCommentEdit(comment.id)}
                                className="px-3 py-1 rounded bg-accent text-accent-fg text-xs"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="px-3 py-1 rounded border text-xs"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-sm leading-relaxed text-ink-body">
                            {comment.content}
                          </p>
                        )}

                        {replyParentId === comment.id && (
                          <form onSubmit={(e) => handlePostComment(e, comment.id)} className="mt-3 pl-6 space-y-2">
                            <textarea
                              required
                              rows={2}
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              placeholder="Write your reply..."
                              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
                            />
                            <button
                              type="submit"
                              className="px-3.5 py-1.5 rounded-md bg-accent text-accent-fg text-xs font-medium"
                            >
                              Post Reply
                            </button>
                          </form>
                        )}

                        {replies.length > 0 && (
                          <div className="mt-4 pl-6 space-y-4 border-t border-line/60 pt-4">
                            {replies.map((reply) => (
                              <div key={reply.id} className="text-sm">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold">
                                    {reply.author?.displayName || 'Reader'}{' '}
                                    <span className="font-normal text-xs text-ink-muted">
                                      · {formatEditorialDate(reply.createdAt)}
                                    </span>
                                  </span>
                                  {user && (user.id === reply.userId || user.role === 'admin') && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteComment(reply.id)}
                                      className="text-xs text-red-600 hover:underline"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                                <p className="mt-1 text-ink-body">{reply.content}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      </article>

      {/* Related Essays */}
      {related.length > 0 && !distractionFree && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 border-t border-line no-print">
          <h2 className="font-serif text-2xl font-semibold mb-6">Further Reading</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {related.map((r) => (
              <ArticleCard key={r.id} article={r} />
            ))}
          </div>
        </section>
      )}

      {deleteOpen && (
        <DeleteArticleModal
          title={article.title}
          deleting={deleting}
          error={deleteError}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={handleConfirmDeleteArticle}
        />
      )}
    </div>
  );
}

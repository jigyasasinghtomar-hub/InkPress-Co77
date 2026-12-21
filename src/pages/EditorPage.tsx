import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Copy,
  Download,
  Eye,
  History,
  ImagePlus,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { uploadImageFromGallery } from '../lib/imageUpload';
import type { Article, ArticleReference, Category } from '../types';
import { calculateReadingStats, MAX_ARTICLE_WORDS, slugify } from '../utils/editorial';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { DeleteArticleModal } from '../components/DeleteArticleModal';
import { useAuth } from '../context/AuthContext';

const PRESET_COVERS = [
  {
    label: 'Reading Room Architecture',
    url: '/src/assets/images/editorial_lead_architecture_1795503615465.jpg',
  },
  {
    label: 'Glass Prism & Light',
    url: '/src/assets/images/editorial_ai_reasoning_1795503615679.jpg',
  },
  {
    label: 'Fountain Pen & Manuscript',
    url: '/src/assets/images/editorial_literature_ink_1795503615755.jpg',
  },
  {
    label: 'Brass Observatory & Charts',
    url: '/src/assets/images/editorial_science_observatory_1795503616965.jpg',
  },
];

const AUTOSAVE_KEY = 'inkpress_editor_autosave_v1';

export function EditorPage({ initialPreview = false }: { initialPreview?: boolean }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, openAuthPrompt } = useAuth();

  const [articleId, setArticleId] = useState<number | null>(id ? Number(id) : null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [slug, setSlug] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [coverImage, setCoverImage] = useState(PRESET_COVERS[0].url);
  const [coverAlt, setCoverAlt] = useState('');
  const [coverCaption, setCoverCaption] = useState('');
  const [mediaType, setMediaType] = useState<'article' | 'audio' | 'video'>('article');
  const [mediaUrl, setMediaUrl] = useState('');
  const [status, setStatus] = useState<'draft' | 'scheduled' | 'published' | 'private' | 'unlisted' | 'archived'>('draft');
  const [visibility, setVisibility] = useState<'public' | 'private' | 'unlisted'>('public');
  const [scheduledAt, setScheduledAt] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [tagsText, setTagsText] = useState('');
  const [seriesName, setSeriesName] = useState('');
  const [license, setLicense] = useState('CC BY-SA 4.0');
  const [referencesList, setReferencesList] = useState<ArticleReference[]>([]);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [seoKeywords, setSeoKeywords] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [viewMode, setViewMode] = useState<'write' | 'split' | 'preview'>(initialPreview ? 'preview' : 'split');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [hasRecovery, setHasRecovery] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');

  // Revisions
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [revisions, setRevisions] = useState<Array<{ id: number; title: string; summary: string; createdAt: string }>>([]);

  // Contextual AI Editorial Panel
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<'standard' | 'deep'>('standard');
  const [aiSuggestion, setAiSuggestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    apiFetch<{ categories: Category[] }>('/api/categories').then((r) => setCategories(r.categories)).catch(() => {});
  }, []);

  useEffect(() => {
    if (id && user) {
      apiFetch<{ article: Article }>(`/api/articles/by-id/${id}`)
        .then((res) => {
          const a = res.article;
          setArticleId(a.id);
          setTitle(a.title);
          setSubtitle(a.subtitle || '');
          setSlug(a.slug);
          setExcerpt(a.excerpt || '');
          setContent(a.content);
          setCoverImage(a.coverImage || '');
          setCoverAlt(a.coverAlt || '');
          setCoverCaption(a.coverCaption || '');
          setMediaType(a.mediaType || 'article');
          setMediaUrl(a.mediaUrl || '');
          setStatus(a.status);
          setVisibility(a.visibility);
          setScheduledAt(a.scheduledAt ? new Date(a.scheduledAt).toISOString().slice(0, 16) : '');
          setSelectedCategories(a.categories.map((c) => c.id));
          setTagsText(a.tags.map((t) => t.name).join(', '));
          setSeriesName(a.seriesName || '');
          setLicense(a.license || 'CC BY-SA 4.0');
          setReferencesList(a.referencesList || []);
          setSeoTitle(a.seoTitle || '');
          setSeoDescription(a.seoDescription || '');
          setSeoKeywords(a.seoKeywords || '');
        })
        .catch((err) => setError(err.message || 'Unable to load draft.'));
    } else if (!id) {
      try {
        const saved = localStorage.getItem(AUTOSAVE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.title || parsed.content) setHasRecovery(true);
        }
      } catch {
        // Ignore
      }
    }
  }, [id, user]);

  // Reliable local autosave every 2s when typing
  useEffect(() => {
    if (id) return;
    const timer = setTimeout(() => {
      if (!title && !content) return;
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ title, subtitle, content, excerpt }));
      } catch {
        // Ignore
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [id, title, subtitle, content, excerpt]);

  const restoreAutosave = () => {
    try {
      const saved = localStorage.getItem(AUTOSAVE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setTitle(parsed.title || '');
        setSubtitle(parsed.subtitle || '');
        setContent(parsed.content || '');
        setExcerpt(parsed.excerpt || '');
      }
    } catch {
      // Ignore
    }
    setHasRecovery(false);
  };

  const stats = calculateReadingStats(content);

  const insertSnippet = (snippet: string) => {
    setContent((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n\n' : ''}${snippet}`);
  };

  const handleSave = async (targetStatus?: typeof status) => {
    if (!user) {
      openAuthPrompt('Sign in with a free account to save drafts and publish articles.');
      return;
    }
    setError('');
    setFeedback('');
    const finalStatus = targetStatus || status;

    if (!title.trim() || !content.trim()) {
      setError('Both an article title and body content are required.');
      return;
    }

    if (stats.wordCount > MAX_ARTICLE_WORDS) {
      setError(`Writing limit reached: maximum ${MAX_ARTICLE_WORDS.toLocaleString()} words (currently ${stats.wordCount.toLocaleString()} words).`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        subtitle,
        slug: slug || slugify(title),
        excerpt,
        content,
        coverImage,
        coverAlt,
        coverCaption,
        mediaType,
        mediaUrl,
        status: finalStatus,
        visibility,
        scheduledAt: finalStatus === 'scheduled' && scheduledAt ? scheduledAt : null,
        categoryIds: selectedCategories,
        tagNames: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        seriesName,
        license,
        referencesList,
        seoTitle,
        seoDescription,
        seoKeywords,
      };

      let savedArticle: Article;
      if (articleId) {
        const res = await apiFetch<{ article: Article }>(`/api/articles/${articleId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        savedArticle = res.article;
      } else {
        const res = await apiFetch<{ article: Article }>('/api/articles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedArticle = res.article;
        setArticleId(savedArticle.id);
        try {
          localStorage.removeItem(AUTOSAVE_KEY);
        } catch {
          // Ignore
        }
      }

      setStatus(savedArticle.status);
      setSlug(savedArticle.slug);
      setFeedback(
        finalStatus === 'published'
          ? 'Essay published!'
          : finalStatus === 'scheduled'
            ? 'Essay scheduled for publication.'
            : 'Draft saved to your dashboard.',
      );

      if (finalStatus === 'published' && savedArticle.visibility === 'public') {
        setTimeout(() => navigate(`/blog/${savedArticle.slug}`), 700);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to save article.');
    } finally {
      setSaving(false);
    }
  };

  const loadRevisions = async () => {
    if (!articleId) return;
    setRevisionsOpen((prev) => !prev);
    const res = await apiFetch<{ revisions: typeof revisions }>(`/api/articles/${articleId}/revisions`);
    setRevisions(res.revisions);
  };

  const handleRestoreRevision = async (revId: number) => {
    if (!articleId) return;
    const res = await apiFetch<{ article: Article }>(`/api/articles/${articleId}/revisions/${revId}/restore`, {
      method: 'POST',
    });
    setTitle(res.article.title);
    setContent(res.article.content);
    setRevisionsOpen(false);
    setFeedback('Revision restored into editor.');
  };

  const handleConfirmDelete = async () => {
    if (!articleId) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiFetch(`/api/articles/${articleId}`, { method: 'DELETE' });
      try {
        localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        // Ignore
      }
      setDeleteOpen(false);
      navigate('/dashboard');
    } catch (err: any) {
      setDeleteError(err?.message || 'Unable to delete article.');
    } finally {
      setDeleting(false);
    }
  };

  const handleCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;
    if (!user) {
      openAuthPrompt('Sign in with a free account to upload a cover image from your gallery.');
      return;
    }
    setUploadingCover(true);
    setCoverUploadError('');
    try {
      const uploaded = await uploadImageFromGallery(file);
      setCoverImage(uploaded.url);
      if (!coverAlt.trim() && title.trim()) {
        setCoverAlt(`${title.trim()} — cover image`);
      }
      setFeedback('Cover image uploaded from gallery.');
    } catch (err: any) {
      setCoverUploadError(err?.message || 'Unable to upload image from gallery.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleImportMarkdown = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const firstHeading = /^#\s+(.+)$/m.exec(text);
      if (firstHeading && !title) setTitle(firstHeading[1].trim());
      setContent(text);
    };
    reader.readAsText(file);
  };

  const handleExportMarkdown = () => {
    const blob = new Blob([`# ${title}\n\n${subtitle ? `> ${subtitle}\n\n` : ''}${content}`], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || slugify(title || 'draft')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runContextualAi = async (kind: 'titles' | 'outline' | 'improve' | 'intro' | 'grammar' | 'seo') => {
    setAiLoading(true);
    setAiError('');
    try {
      if (kind === 'titles') {
        const res = await apiFetch<{ titles: string[] }>('/api/ai/generate-title', {
          method: 'POST',
          body: JSON.stringify({ topic: `${title}\n${content.slice(0, 16000)}`, mode: aiMode }),
        });
        setAiSuggestion(res.titles.map((t, i) => `${i + 1}. ${t}`).join('\n'));
      } else if (kind === 'outline') {
        const res = await apiFetch<{ outline: string }>('/api/ai/generate-outline', {
          method: 'POST',
          body: JSON.stringify({ topic: title || content.slice(0, 16000), mode: aiMode }),
        });
        setAiSuggestion(res.outline);
      } else if (kind === 'improve' || kind === 'intro') {
        const res = await apiFetch<{ suggestion: string }>('/api/ai/rewrite', {
          method: 'POST',
          body: JSON.stringify({
            text: content || title,
            action: kind === 'intro' ? 'intro' : 'improve',
            mode: aiMode,
          }),
        });
        setAiSuggestion(res.suggestion);
      } else if (kind === 'grammar') {
        const res = await apiFetch<{ correctedText: string; notes: string[]; readabilityTips: string[] }>(
          '/api/ai/grammar',
          { method: 'POST', body: JSON.stringify({ text: content, mode: aiMode }) },
        );
        setAiSuggestion(
          `Notes:\n- ${res.notes.join('\n- ')}\n\nReadability:\n- ${res.readabilityTips.join('\n- ')}\n\nEdited Prose:\n${res.correctedText}`,
        );
      } else if (kind === 'seo') {
        const res = await apiFetch<{
          seoTitle: string;
          metaDescription: string;
          suggestedSlug: string;
          keywords: string[];
          tags: string[];
        }>('/api/ai/seo', { method: 'POST', body: JSON.stringify({ title, content, mode: aiMode }) });
        setSeoTitle(res.seoTitle);
        setSeoDescription(res.metaDescription);
        setSeoKeywords(res.keywords.join(', '));
        if (!tagsText) setTagsText(res.tags.join(', '));
        setAiSuggestion(
          `SEO Title: ${res.seoTitle}\nMeta Description: ${res.metaDescription}\nSlug: ${res.suggestedSlug}\nKeywords: ${res.keywords.join(', ')}`,
        );
      }
    } catch (err: any) {
      setAiError(err.message || 'AI assistance is temporarily unavailable. Please try again later.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-semibold">Writer&apos;s Desk</h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Sign in with a free InkPress&amp;Co account to write, autosave drafts, manage revisions, and publish articles.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/auth/sign-up"
            className="px-5 py-2.5 rounded-lg bg-accent text-accent-fg text-sm font-medium"
          >
            Create Free Account
          </Link>
          <Link
            to="/auth/sign-in"
            className="px-5 py-2.5 rounded-lg border border-line-strong text-sm font-medium"
          >
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Editor Top Action Bar */}
      <div className="pb-5 border-b border-line flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            {articleId ? 'Editing Manuscript' : 'New Manuscript'} ·{' '}
            <span
              className={`font-mono tabular-nums ${
                stats.wordCount > MAX_ARTICLE_WORDS
                  ? 'text-red-700 dark:text-red-400 font-semibold'
                  : stats.wordCount >= 1800
                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                    : ''
              }`}
            >
              {stats.wordCount.toLocaleString()} / {MAX_ARTICLE_WORDS.toLocaleString()} words · {stats.readingTimeMinutes} min read
            </span>
          </p>
          <h1 className="mt-1 font-serif text-2xl font-semibold">Editorial Workspace</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-lg bg-soft border border-line">
            {(['write', 'split', 'preview'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                  viewMode === m ? 'bg-surface shadow-xs' : 'text-ink-muted'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
          >
            <Sparkles className="w-3.5 h-3.5" /> AI Editor
          </button>

          {articleId && (
            <>
              <button
                type="button"
                onClick={loadRevisions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
              >
                <History className="w-3.5 h-3.5" /> Revisions
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError('');
                  setDeleteOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </>
          )}

          <button
            type="button"
            disabled={saving || stats.wordCount > MAX_ARTICLE_WORDS}
            onClick={() => handleSave('draft')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>

          <button
            type="button"
            disabled={saving || stats.wordCount > MAX_ARTICLE_WORDS}
            onClick={() => handleSave('published')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-accent text-accent-fg text-xs font-medium hover:opacity-90 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Publish Now
          </button>
        </div>
      </div>

      {hasRecovery && (
        <div className="mt-4 p-4 rounded-xl border border-line-strong bg-soft flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>We found an unsaved local draft from your previous session.</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={restoreAutosave}
              className="px-3 py-1 rounded bg-accent text-accent-fg text-xs font-medium"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(AUTOSAVE_KEY);
                setHasRecovery(false);
              }}
              className="px-3 py-1 rounded border text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="mt-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Revisions Drawer */}
      {revisionsOpen && (
        <div className="mt-4 p-5 rounded-xl border border-line bg-surface">
          <h2 className="font-serif text-lg font-semibold mb-3">Revision History</h2>
          {revisions.length === 0 ? (
            <p className="text-xs text-ink-muted">No saved revisions yet.</p>
          ) : (
            <div className="space-y-2">
              {revisions.map((r) => (
                <div key={r.id} className="flex items-center justify-between text-xs py-2 border-b border-line/70 last:border-b-0">
                  <div>
                    <span className="font-medium">{r.title}</span>
                    <span className="ml-2 text-ink-muted">
                      · {r.summary} · {new Date(r.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreRevision(r.id)}
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AI Contextual Assistant Drawer */}
      {aiOpen && (
        <div className="mt-4 p-6 rounded-xl border border-line bg-soft/80">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
            <div>
              <h2 className="font-serif text-lg font-semibold">AI Editorial Assistant</h2>
              <p className="text-xs text-ink-muted">
                Suggestions open below for your review—your original draft is never overwritten automatically.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs text-ink-secondary">Depth:</label>
              <select
                value={aiMode}
                onChange={(e) => setAiMode(e.target.value as 'standard' | 'deep')}
                aria-label="Gemini response depth"
                className="px-2.5 py-1 rounded border border-line-strong bg-surface text-xs"
              >
                <option value="standard">Standard</option>
                <option value="deep">Thorough</option>
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => runContextualAi('titles')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Suggest 5 Titles
            </button>
            <button type="button" onClick={() => runContextualAi('outline')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Generate Outline
            </button>
            <button type="button" onClick={() => runContextualAi('intro')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Generate Intro
            </button>
            <button type="button" onClick={() => runContextualAi('improve')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Improve Prose
            </button>
            <button type="button" onClick={() => runContextualAi('grammar')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Grammar &amp; Readability
            </button>
            <button type="button" onClick={() => runContextualAi('seo')} className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium">
              Generate SEO Metadata
            </button>
          </div>

          {aiLoading && <p className="mt-4 text-xs text-ink-muted">Thinking through your draft...</p>}
          {aiError && <p className="mt-4 text-xs text-red-700 dark:text-red-400">{aiError}</p>}
          {aiSuggestion && (
            <div className="mt-4 space-y-2">
              <textarea
                rows={6}
                value={aiSuggestion}
                onChange={(e) => setAiSuggestion(e.target.value)}
                aria-label="Editable AI suggestion"
                className="w-full px-3.5 py-2.5 rounded-lg border border-line-strong bg-surface text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => insertSnippet(aiSuggestion)}
                  className="px-3.5 py-1.5 rounded-md bg-accent text-accent-fg text-xs font-medium"
                >
                  Insert into Draft
                </button>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(aiSuggestion)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-line-strong text-xs"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Editor + Preview */}
      <div className={`mt-6 grid gap-8 ${viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {viewMode !== 'preview' && (
          <div className="space-y-4">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!articleId) setSlug(slugify(e.target.value));
              }}
              placeholder="Essay Title"
              aria-label="Article title"
              className="w-full px-4 py-3 rounded-xl border border-line bg-surface font-serif text-2xl sm:text-3xl font-semibold focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Concise deck or subtitle..."
              aria-label="Article subtitle"
              className="w-full px-4 py-2.5 rounded-xl border border-line bg-surface text-base"
            />

            {/* Markdown Formatting Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg border border-line bg-soft/80 text-xs">
              <button type="button" onClick={() => insertSnippet('## Section Heading')} className="px-2.5 py-1 rounded hover:bg-surface">H2</button>
              <button type="button" onClick={() => insertSnippet('### Subheading')} className="px-2.5 py-1 rounded hover:bg-surface">H3</button>
              <button type="button" onClick={() => insertSnippet('**bold text**')} className="px-2.5 py-1 rounded hover:bg-surface font-bold">B</button>
              <button type="button" onClick={() => insertSnippet('*italic text*')} className="px-2.5 py-1 rounded hover:bg-surface italic">I</button>
              <button type="button" onClick={() => insertSnippet('> Editorial pull quote...')} className="px-2.5 py-1 rounded hover:bg-surface">Quote</button>
              <button type="button" onClick={() => insertSnippet('```ts\n// Code snippet\n```')} className="px-2.5 py-1 rounded hover:bg-surface font-mono">Code</button>
              <button type="button" onClick={() => insertSnippet('| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |')} className="px-2.5 py-1 rounded hover:bg-surface">Table</button>
              <button type="button" onClick={() => insertSnippet('[Link text](https://example.org)')} className="px-2.5 py-1 rounded hover:bg-surface">Link</button>
              <button type="button" onClick={() => insertSnippet('![Image alt text](/src/assets/images/editorial_literature_ink_1795503615755.jpg "Fig. 1 — Caption")')} className="px-2.5 py-1 rounded hover:bg-surface">Image</button>
              <label className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded hover:bg-surface cursor-pointer">
                <Upload className="w-3 h-3" /> Import .md
                <input type="file" accept=".md,.txt" onChange={handleImportMarkdown} className="hidden" />
              </label>
              <button type="button" onClick={handleExportMarkdown} className="inline-flex items-center gap-1 px-2.5 py-1 rounded hover:bg-surface">
                <Download className="w-3 h-3" /> Export .md
              </button>
            </div>

            <textarea
              rows={18}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your essay in Markdown (up to 2,000 words)..."
              aria-label="Article body Markdown editor"
              className={`w-full px-4 py-3.5 rounded-xl border bg-surface font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 ${
                stats.wordCount > MAX_ARTICLE_WORDS
                  ? 'border-red-500 focus:ring-red-400/40'
                  : 'border-line focus:ring-accent/30'
              }`}
            />
            <div className="flex items-center justify-between text-xs px-1">
              <span className={stats.wordCount > MAX_ARTICLE_WORDS ? 'text-red-700 dark:text-red-400 font-medium' : 'text-ink-muted'}>
                {stats.wordCount > MAX_ARTICLE_WORDS
                  ? `Exceeds the ${MAX_ARTICLE_WORDS.toLocaleString()}-word limit by ${(stats.wordCount - MAX_ARTICLE_WORDS).toLocaleString()} words.`
                  : `Up to ${MAX_ARTICLE_WORDS.toLocaleString()} words allowed.`}
              </span>
              <span
                className={`font-mono tabular-nums ${
                  stats.wordCount > MAX_ARTICLE_WORDS
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : stats.wordCount >= 1800
                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                      : 'text-ink-muted'
                }`}
              >
                {stats.wordCount.toLocaleString()} / {MAX_ARTICLE_WORDS.toLocaleString()} words
              </span>
            </div>
          </div>
        )}

        {viewMode !== 'write' && (
          <div className="p-6 sm:p-8 rounded-xl border border-line bg-surface overflow-y-auto max-h-[820px]">
            <p className="text-xs font-medium text-ink-subtle mb-3 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" /> Live Reader Preview
            </p>
            <h2 className="font-serif text-3xl font-semibold">{title || 'Untitled Manuscript'}</h2>
            {subtitle && <p className="mt-2 text-base text-ink-secondary">{subtitle}</p>}
            <hr className="my-6 border-line" />
            <MarkdownRenderer content={content || '*Your formatted essay preview will appear here as you write.*'} dropCap />
          </div>
        )}
      </div>

      {/* Publishing Controls & Metadata */}
      <div className="mt-10 p-6 rounded-xl border border-line bg-surface grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="space-y-3">
          <h3 className="font-serif text-lg font-semibold">Taxonomy &amp; Visibility</h3>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Categories</label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setSelectedCategories((prev) =>
                        active ? prev.filter((x) => x !== cat.id) : [...prev, cat.id],
                      )
                    }
                    className={`px-2.5 py-1 rounded text-xs border ${
                      active
                        ? 'bg-accent text-accent-fg border-transparent'
                        : 'border-line-strong'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Tags (comma-separated)</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="long-form, systems-design, craft"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Visibility</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Format</label>
              <select
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
              >
                <option value="article">Written Essay</option>
                <option value="audio">Audio Blog</option>
                <option value="video">Video Essay</option>
              </select>
            </div>
          </div>
          {mediaType !== 'article' && (
            <input
              type="url"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="Audio MP3 or Video URL (https://...)"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
          )}
        </div>

        <div className="space-y-3">
          <h3 className="font-serif text-lg font-semibold">Cover Media &amp; Scheduling</h3>

          {/* Upload directly from phone gallery or computer */}
          <div className="space-y-2.5">
            {coverImage && (
              <div className="relative overflow-hidden rounded-lg border border-line bg-soft">
                <img
                  src={coverImage}
                  alt={coverAlt || 'Selected cover preview'}
                  className="w-full h-36 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  aria-label="Remove cover image"
                  className="absolute top-2 right-2 p-1 rounded-full bg-surface/90 border border-line text-ink hover:text-red-700 shadow-xs"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <label className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-accent text-accent-fg text-xs font-medium cursor-pointer hover:opacity-90 transition-opacity ${uploadingCover ? 'opacity-60 pointer-events-none' : ''}`}>
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploadingCover ? 'Uploading...' : coverImage ? 'Change from Gallery' : 'Choose from Gallery'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingCover}
                  onChange={handleCoverFileSelect}
                  className="hidden"
                />
              </label>
              {coverImage && (
                <button
                  type="button"
                  onClick={() => setCoverImage('')}
                  className="px-3 py-2 rounded-lg border border-line-strong text-xs font-medium hover:bg-soft"
                >
                  Remove
                </button>
              )}
            </div>
            {coverUploadError && (
              <p className="text-xs text-red-700 dark:text-red-400">{coverUploadError}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Or pick an editorial cover</label>
            <select
              value={PRESET_COVERS.some((c) => c.url === coverImage) ? coverImage : coverImage ? '__custom__' : ''}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  setCoverImage(e.target.value);
                  setCoverUploadError('');
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            >
              {coverImage && !PRESET_COVERS.some((c) => c.url === coverImage) && (
                <option value="__custom__">Uploaded from gallery</option>
              )}
              {PRESET_COVERS.map((c) => (
                <option key={c.url} value={c.url}>{c.label}</option>
              ))}
              <option value="">No Cover Image</option>
            </select>
          </div>
          <input
            type="text"
            value={coverAlt}
            onChange={(e) => setCoverAlt(e.target.value)}
            placeholder="Accessible cover image alt text (describe the image)"
            aria-label="Accessible cover image alt text"
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
          />
          <input
            type="text"
            value={coverCaption}
            onChange={(e) => setCoverCaption(e.target.value)}
            placeholder="Figure caption (e.g. Fig. 1 — Morning light)"
            aria-label="Cover image caption"
            className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
          />
          <div className="pt-2">
            <label className="block text-xs font-medium text-ink-muted mb-1">Schedule Publication (optional)</label>
            <div className="flex gap-2">
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-line-strong bg-surface text-xs"
              />
              <button
                type="button"
                disabled={!scheduledAt || saving}
                onClick={() => handleSave('scheduled')}
                className="px-3 py-2 rounded-lg border border-line-strong text-xs font-medium disabled:opacity-50"
              >
                Schedule
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-serif text-lg font-semibold">SEO, Series &amp; References</h3>
          <div>
            <label className="block text-[11px] font-medium text-ink-muted mb-1">
              Article URL slug
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              placeholder="url-slug"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm font-mono"
            />
            <p className="mt-1 text-[11px] text-ink-subtle truncate">
              Canonical: https://inkpress-co.ai.studio/blog/{slug || 'your-article-slug'}
            </p>
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] text-ink-muted mb-1">
              <label>Custom SEO title</label>
              <span className="font-mono tabular-nums">{seoTitle.length}/60</span>
            </div>
            <input
              type="text"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              placeholder="Custom SEO meta title"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px] text-ink-muted mb-1">
              <label>Meta description</label>
              <span className="font-mono tabular-nums">{seoDescription.length}/160</span>
            </div>
            <textarea
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              placeholder="Concise summary for search results (140-160 chars)"
              className="w-full px-3 py-2 rounded-lg border border-line-strong bg-surface text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={seriesName}
              onChange={(e) => setSeriesName(e.target.value)}
              placeholder="Series name"
              className="px-3 py-2 rounded-lg border border-line-strong bg-surface text-xs"
            />
            <select
              value={license}
              onChange={(e) => setLicense(e.target.value)}
              className="px-3 py-2 rounded-lg border border-line-strong bg-surface text-xs"
            >
              <option value="CC BY-SA 4.0">CC BY-SA 4.0</option>
              <option value="CC BY 4.0">CC BY 4.0</option>
              <option value="All Rights Reserved">All Rights Reserved</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => setReferencesList((prev) => [...prev, { title: '', note: '' }])}
            className="text-xs text-accent hover:underline"
          >
            + Add Citation / Reference
          </button>
          {referencesList.map((ref, idx) => (
            <div key={idx} className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={ref.title}
                onChange={(e) =>
                  setReferencesList((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                  )
                }
                placeholder="Source title"
                className="px-2.5 py-1.5 rounded border border-line-strong bg-surface text-xs"
              />
              <input
                type="text"
                value={ref.note || ''}
                onChange={(e) =>
                  setReferencesList((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, note: e.target.value } : item)),
                  )
                }
                placeholder="Author / Year"
                className="px-2.5 py-1.5 rounded border border-line-strong bg-surface text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {deleteOpen && articleId && (
        <DeleteArticleModal
          title={title || 'Untitled Manuscript'}
          deleting={deleting}
          error={deleteError}
          onCancel={() => setDeleteOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}
    </div>
  );
}

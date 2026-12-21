import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Copy, FileText, Globe, MessageSquare, PenLine, Search, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useAuth } from '../context/AuthContext';
import { calculateReadingStats, MAX_ARTICLE_WORDS } from '../utils/editorial';
import { usePageSeo } from '../lib/seo';

export type AiTab = 'writing' | 'seo' | 'translation' | 'research' | 'chat';

export function AiAssistantPage({ defaultTab = 'chat' }: { defaultTab?: AiTab }) {
  const { user, openAuthPrompt } = useAuth();
  const location = useLocation();
  const isCanonicalRoot = location.pathname === '/ai-assistant';

  usePageSeo({
    title: 'Editorial Assistant | InkPress&Co',
    description: 'Draft outlines, check grammar, explore topics, translate essays, and refine headlines with the InkPress&Co editorial assistant.',
    path: '/ai-assistant',
    robots: isCanonicalRoot ? 'index, follow' : 'noindex, follow',
  });

  const [tab, setTab] = useState<AiTab>(defaultTab);
  const [mode, setMode] = useState<'standard' | 'deep'>('standard');

  const [inputTitle, setInputTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [writingAction, setWritingAction] = useState<'titles' | 'outline' | 'improve' | 'expand' | 'continue' | 'grammar'>('improve');
  const [language, setLanguage] = useState('Hindi');
  const [chatQuery, setChatQuery] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOutput('');

    if (tab !== 'chat' && !user) {
      openAuthPrompt('Sign in to use Google Gemini writing, SEO, translation, and research tools.');
      return;
    }

    if (tab !== 'chat' && calculateReadingStats(inputText).wordCount > MAX_ARTICLE_WORDS) {
      setError(`Draft text is limited to ${MAX_ARTICLE_WORDS.toLocaleString()} words.`);
      return;
    }

    setLoading(true);
    try {
      if (tab === 'chat') {
        const q = chatQuery.trim();
        if (!q) return;
        const prior = chatHistory.slice(-6);
        setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
        setChatQuery('');
        const res = await apiFetch<{ reply: string }>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({ query: q, mode, history: prior }),
        });
        setChatHistory((prev) => [...prev, { role: 'assistant', text: res.reply }]);
      } else if (tab === 'writing') {
        if (writingAction === 'titles') {
          const res = await apiFetch<{ titles: string[] }>('/api/ai/generate-title', {
            method: 'POST',
            body: JSON.stringify({ topic: `${inputTitle}\n${inputText}`, mode }),
          });
          setOutput(res.titles.map((t, i) => `${i + 1}. ${t}`).join('\n'));
        } else if (writingAction === 'outline') {
          const res = await apiFetch<{ outline: string }>('/api/ai/generate-outline', {
            method: 'POST',
            body: JSON.stringify({ topic: `${inputTitle}\n${inputText}`, mode }),
          });
          setOutput(res.outline);
        } else if (writingAction === 'grammar') {
          const res = await apiFetch<{
            correctedText: string;
            notes: string[];
            readabilityTips: string[];
          }>('/api/ai/grammar', { method: 'POST', body: JSON.stringify({ text: inputText, mode }) });
          setOutput(
            `### Grammar & Clarity Notes\n${res.notes.map((n) => `- ${n}`).join('\n')}\n\n### Readability Tips\n${res.readabilityTips.map((t) => `- ${t}`).join('\n')}\n\n### Revised Draft\n${res.correctedText}`,
          );
        } else {
          const res = await apiFetch<{ suggestion: string }>('/api/ai/rewrite', {
            method: 'POST',
            body: JSON.stringify({ text: inputText, action: writingAction, mode }),
          });
          setOutput(res.suggestion);
        }
      } else if (tab === 'seo') {
        const res = await apiFetch<{
          seoTitle: string;
          metaDescription: string;
          suggestedSlug: string;
          keywords: string[];
          tags: string[];
          titleFeedback: string;
          internalLinkIdeas: string[];
        }>('/api/ai/seo', {
          method: 'POST',
          body: JSON.stringify({ title: inputTitle, content: inputText, mode }),
        });
        setOutput(
          `**SEO Title:** ${res.seoTitle}\n\n**Meta Description:** ${res.metaDescription}\n\n**Recommended Slug:** \`${res.suggestedSlug}\`\n\n**Title Critique:** ${res.titleFeedback}\n\n**Keywords:** ${res.keywords.join(', ')}\n\n**Tags:** ${res.tags.join(', ')}\n\n**Internal Link Suggestions:**\n${res.internalLinkIdeas.map((l) => `- ${l}`).join('\n')}`,
        );
      } else if (tab === 'translation') {
        const res = await apiFetch<{ translatedText: string }>('/api/ai/translate', {
          method: 'POST',
          body: JSON.stringify({ text: inputText, targetLanguage: language, mode }),
        });
        setOutput(res.translatedText);
      } else if (tab === 'research') {
        const res = await apiFetch<{ analysis: string }>('/api/ai/research', {
          method: 'POST',
          body: JSON.stringify({ notes: inputText, mode }),
        });
        setOutput(res.analysis);
      }
    } catch (err: any) {
      setError(err.message || 'Google Gemini is temporarily unavailable. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  const tabs: Array<{ key: AiTab; label: string; to: string; icon: React.ReactNode }> = [
    { key: 'chat', label: 'Assistant', to: '/ai-assistant/chat', icon: <MessageSquare className="w-4 h-4" /> },
    { key: 'writing', label: 'Writing & Editing', to: '/ai-assistant/writing', icon: <PenLine className="w-4 h-4" /> },
    { key: 'seo', label: 'SEO', to: '/ai-assistant/seo', icon: <Search className="w-4 h-4" /> },
    { key: 'translation', label: 'Translation', to: '/ai-assistant/translation', icon: <Globe className="w-4 h-4" /> },
    { key: 'research', label: 'Research Notes', to: '/ai-assistant/research', icon: <BookOpen className="w-4 h-4" /> },
  ];

  const suggestedPrompts = [
    'Outline a 1,500-word essay on why deep reading matters in the digital era.',
    'Help me sharpen the opening paragraph of my next article.',
    'What articles are currently published on InkPress&Co?',
    'Explain how to structure a persuasive opinion column.',
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10">
      <div className="pb-6 border-b-2 border-accent flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">Powered by Google Gemini</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-bold tracking-tight">Gemini Assistant</h1>
          <p className="mt-2 text-sm text-ink-secondary max-w-2xl">
            Ask questions, brainstorm topics, outline essays, tighten prose, translate drafts, and discover published articles.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="ai-mode-select" className="text-xs font-medium text-ink-secondary">
            Depth
          </label>
          <select
            id="ai-mode-select"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'standard' | 'deep')}
            className="px-3 py-1.5 rounded-md border border-line-strong bg-surface text-xs font-medium"
          >
            <option value="standard">Standard</option>
            <option value="deep">Thorough</option>
          </select>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="py-4 flex flex-wrap gap-6 border-b border-line">
        {tabs.map((t) => (
          <Link
            key={t.key}
            to={t.to}
            onClick={() => {
              setTab(t.key);
              setError('');
              setOutput('');
            }}
            className={`inline-flex items-center gap-2 pb-1.5 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'text-accent border-b-2 border-accent'
                : 'text-ink-muted hover:text-ink '
            }`}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </div>

      {tab === 'chat' ? (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8 flex flex-col border border-line rounded-md bg-surface min-h-[460px]">
            <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold">Conversation</h2>
              {chatHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setChatHistory([]);
                    setError('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-ink "
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              )}
            </div>

            <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[500px]">
              {chatHistory.length === 0 ? (
                <div className="py-8 text-sm text-ink-muted space-y-2">
                  <p className="font-serif text-lg text-ink">How can I help with your reading or writing?</p>
                  <p>Ask anything about essay structure, research topics, editing, or articles published on InkPress&amp;Co.</p>
                </div>
              ) : (
                chatHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-md text-sm ${
                      m.role === 'user'
                        ? 'bg-soft ml-8'
                        : 'border border-line mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-xs font-semibold text-ink-muted">
                        {m.role === 'user' ? 'You' : 'Google Gemini'}
                      </p>
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(m.text)}
                          className="inline-flex items-center gap-1 text-xs text-ink-subtle hover:text-accent"
                        >
                          <Copy className="w-3 h-3" /> Copy
                        </button>
                      )}
                    </div>
                    <MarkdownRenderer content={m.text} fontSize="sm" />
                  </div>
                ))
              )}
              {loading && (
                <p className="text-xs text-ink-muted">Gemini is drafting a response...</p>
              )}
            </div>

            {error && (
              <div className="mx-5 mb-3 px-4 py-2.5 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleRun} className="p-4 border-t border-line flex gap-2.5">
              <input
                type="text"
                required
                value={chatQuery}
                onChange={(e) => setChatQuery(e.target.value)}
                placeholder="Ask Google Gemini a question or paste a draft idea..."
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-md border border-line-strong bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
              />
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-md bg-accent text-accent-fg text-sm font-medium disabled:opacity-50 shrink-0"
              >
                {loading ? 'Sending...' : 'Send'}
              </button>
            </form>
          </div>

          <aside className="lg:col-span-4 space-y-3">
            <h3 className="font-serif text-lg font-semibold pb-2 border-b border-line">
              Try Asking
            </h3>
            <div className="divide-y divide-line">
              {suggestedPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setChatQuery(prompt)}
                  className="w-full text-left py-3 text-sm text-ink-body hover:text-accent transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </aside>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <form onSubmit={handleRun} className="p-6 rounded-md border border-line bg-surface space-y-4">
            {tab === 'writing' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Task</label>
                <select
                  value={writingAction}
                  onChange={(e) => setWritingAction(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-md border border-line-strong bg-surface text-sm"
                >
                  <option value="improve">Improve Clarity &amp; Structure</option>
                  <option value="titles">Generate 5 Editorial Titles</option>
                  <option value="outline">Generate Article Outline</option>
                  <option value="expand">Expand Paragraph</option>
                  <option value="continue">Continue Draft</option>
                  <option value="grammar">Grammar &amp; Readability Review</option>
                </select>
              </div>
            )}

            {tab === 'translation' && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Target Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-md border border-line-strong bg-surface text-sm"
                >
                  {['Hindi', 'English', 'Bengali', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Kannada', 'Malayalam', 'Punjabi', 'Urdu', 'French', 'Spanish', 'German'].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            )}

            {(tab === 'writing' || tab === 'seo') && (
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1">Working Title or Topic</label>
                <input
                  type="text"
                  value={inputTitle}
                  onChange={(e) => setInputTitle(e.target.value)}
                  placeholder="Enter working title or topic..."
                  className="w-full px-3.5 py-2 rounded-md border border-line-strong bg-surface text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                {tab === 'research' ? 'Research Notes / Source Text' : 'Draft Text'}
              </label>
              <textarea
                required={tab !== 'writing' || writingAction !== 'titles'}
                rows={10}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Paste your draft, paragraph, or notes here (up to 2,000 words)..."
                className="w-full px-3.5 py-2.5 rounded-md border border-line-strong bg-surface text-sm"
              />
              {(() => {
                const wc = calculateReadingStats(inputText).wordCount;
                return (
                  <p
                    className={`mt-1 text-right text-xs font-mono tabular-nums ${
                      wc > MAX_ARTICLE_WORDS
                        ? 'text-red-700 dark:text-red-400 font-semibold'
                        : wc >= 1800
                          ? 'text-amber-700 dark:text-amber-400 font-semibold'
                          : 'text-ink-muted'
                    }`}
                  >
                    {wc.toLocaleString()} / {MAX_ARTICLE_WORDS.toLocaleString()} words
                  </p>
                );
              })()}
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-400">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-5 rounded-md bg-accent text-accent-fg text-sm font-medium disabled:opacity-50"
            >
              {loading ? 'Working with Gemini...' : 'Run Assistant'}
            </button>
          </form>

          <div className="p-6 rounded-md border border-line bg-surface flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-line">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-ink-muted" />
                <h2 className="font-serif text-lg font-semibold">Output</h2>
              </div>
              {output && (
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(output)}
                  className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
              )}
            </div>
            <div className="mt-4 flex-1">
              {output ? (
                <MarkdownRenderer content={output} fontSize="sm" />
              ) : (
                <p className="text-sm text-ink-muted">
                  Suggestions, translations, metadata, and syntheses from Google Gemini will appear here for review before you publish.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

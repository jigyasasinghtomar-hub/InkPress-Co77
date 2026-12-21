import React, { useEffect, useState } from 'react';
import { Check, Lock, ThumbsDown, ThumbsUp } from 'lucide-react';
import { apiFetch } from '../lib/api';

const STORAGE_KEY = 'inkpress_article_feedback_v1';

interface SavedFeedback {
  isHelpful: boolean;
  hasNote: boolean;
  savedAt: string;
}

function loadSavedFeedback(articleId: number): SavedFeedback | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SavedFeedback>;
    return map[String(articleId)] || null;
  } catch {
    return null;
  }
}

function saveFeedbackLocal(articleId: number, entry: SavedFeedback) {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SavedFeedback>) : {};
    map[String(articleId)] = entry;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function ReaderFeedbackPrompt({
  articleId,
  authorName,
}: {
  articleId: number;
  authorName?: string;
}) {
  const [selected, setSelected] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<SavedFeedback | null>(null);

  useEffect(() => {
    setSelected(null);
    setNote('');
    setError('');
    setSubmitted(loadSavedFeedback(articleId));
  }, [articleId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selected === null) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        feedback: { id: number; isHelpful: boolean; hasNote: boolean };
        message: string;
      }>(`/api/articles/${articleId}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ isHelpful: selected, note: note.trim() }),
      });
      const entry: SavedFeedback = {
        isHelpful: res.feedback.isHelpful,
        hasNote: res.feedback.hasNote,
        savedAt: new Date().toISOString(),
      };
      saveFeedbackLocal(articleId, entry);
      setSubmitted(entry);
      setNote('');
    } catch (err: any) {
      setError(err.message || 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setSubmitted(null);
    setSelected(null);
    setNote('');
    setError('');
  };

  const authorLabel = authorName ? authorName : 'the author';

  return (
    <section
      aria-label="Reader feedback"
      className="mt-8 p-5 rounded-md border border-line bg-surface no-print"
    >
      {submitted ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-ink-body">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
            </span>
            <span>
              Thank you for sharing feedback with {authorLabel}
              {submitted.hasNote ? ' — your private note has been delivered.' : '.'}
            </span>
          </div>
          <button
            type="button"
            onClick={resetForm}
            className="text-xs font-medium text-accent hover:underline"
          >
            Send another note
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-serif text-lg font-semibold text-ink">
                Was this essay helpful?
              </p>
              <p className="text-xs text-ink-muted">
                Your response stays private — no public comment required.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelected(true);
                  setError('');
                }}
                aria-pressed={selected === true}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-medium transition-colors ${
                  selected === true
                    ? 'border-accent bg-accent text-accent-fg'
                    : 'border-line-strong text-ink-body hover:bg-soft'
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                Yes
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelected(false);
                  setError('');
                }}
                aria-pressed={selected === false}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-medium transition-colors ${
                  selected === false
                    ? 'border-accent bg-accent text-accent-fg'
                    : 'border-line-strong text-ink-body hover:bg-soft'
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                Not really
              </button>
            </div>
          </div>

          {selected !== null && (
            <form
              onSubmit={handleSubmit}
              className="pt-3 border-t border-line/80 space-y-3"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor={`reader-feedback-note-${articleId}`}
                  className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
                >
                  <Lock className="w-3 h-3 text-ink-subtle" />
                  {selected
                    ? `Leave an optional private note for ${authorLabel}`
                    : `Share what could be clearer or improved (private to ${authorLabel})`}
                </label>
                <textarea
                  id={`reader-feedback-note-${articleId}`}
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional — only the author can read this note."
                  className="w-full px-3.5 py-2 rounded-md border border-line-strong bg-canvas/50 text-sm focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
                <div className="flex justify-end text-[11px] text-ink-subtle tabular-nums">
                  {note.length}/1000
                </div>
              </div>

              {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-md bg-accent text-accent-fg text-xs font-medium hover:opacity-90 disabled:opacity-60"
                >
                  {submitting ? 'Sending...' : note.trim() ? 'Send Feedback' : 'Save Response'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setSelected(null);
                    setNote('');
                    setError('');
                  }}
                  className="px-3.5 py-2 rounded-md border border-line-strong text-xs font-medium hover:bg-soft"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}

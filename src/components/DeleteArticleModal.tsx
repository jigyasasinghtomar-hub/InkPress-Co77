import React, { useEffect } from 'react';

interface DeleteArticleModalProps {
  title: string;
  deleting?: boolean;
  error?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteArticleModal({
  title,
  deleting = false,
  error = '',
  onCancel,
  onConfirm,
}: DeleteArticleModalProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [deleting, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-article-modal-title"
    >
      <div className="max-w-sm w-full p-6 rounded-xl bg-surface border border-line shadow-xl">
        <h2 id="delete-article-modal-title" className="font-serif text-xl font-semibold text-ink">
          Delete Article?
        </h2>
        <p className="mt-2 text-sm text-ink-secondary">
          Are you sure you want to permanently delete &ldquo;{title}&rdquo;? This cannot be undone.
        </p>
        {error && (
          <p className="mt-3 text-xs text-red-700 dark:text-red-400">{error}</p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-line-strong text-xs font-medium text-ink hover:bg-soft disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-medium hover:bg-red-800 disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  );
}

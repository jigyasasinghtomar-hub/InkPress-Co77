import React from 'react';
import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import type { Article } from '../types';
import { ResilientImage } from './ResilientImage';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

interface ArticleCardProps {
  article: Article;
  variant?: 'standard' | 'compact';
  onBookmarkChanged?: (articleId: number, bookmarked: boolean) => void;
}

export function formatEditorialDate(dateStr: string | null) {
  if (!dateStr) return 'Draft';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ArticleCard({ article, variant = 'standard', onBookmarkChanged }: ArticleCardProps) {
  const { user, openAuthPrompt } = useAuth();
  const primaryCategory = article.categories?.[0];

  const handleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      openAuthPrompt('Sign in to save articles to your reading list and collections.');
      return;
    }
    try {
      const data = await apiFetch<{ bookmarked: boolean }>(`/api/articles/${article.id}/bookmark`, {
        method: 'POST',
      });
      onBookmarkChanged?.(article.id, data.bookmarked);
    } catch {
      // Ignore transient error
    }
  };

  if (variant === 'compact') {
    return (
      <article className="group py-4 border-b border-line last:border-b-0 flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
            {primaryCategory && (
              <>
                <Link
                  to={`/categories/${primaryCategory.slug}`}
                  className="font-semibold text-accent hover:underline"
                >
                  {primaryCategory.name}
                </Link>
                <span aria-hidden="true">·</span>
              </>
            )}
            <time dateTime={article.publishedAt || article.createdAt}>
              {formatEditorialDate(article.publishedAt || article.createdAt)}
            </time>
          </div>
          <Link to={`/blog/${article.slug}`} className="block mt-1">
            <h3 className="font-serif text-[17px] font-semibold leading-snug text-ink group-hover:text-accent transition-colors line-clamp-2">
              {article.title}
            </h3>
          </Link>
          {article.author && (
            <p className="mt-1 text-xs text-ink-secondary">
              <Link to={`/author/${article.author.username}`} className="hover:underline">
                {article.author.displayName}
              </Link>
              <span className="mx-1.5 text-ink-subtle">·</span>
              <span className="tabular-nums">{article.readingTimeMinutes} min read</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleBookmark}
          aria-label={article.isBookmarked ? `Remove bookmark for ${article.title}` : `Bookmark ${article.title}`}
          className="p-1.5 rounded text-ink-subtle hover:text-accent transition-colors shrink-0"
        >
          <Bookmark
            className="w-4 h-4"
            fill={article.isBookmarked ? 'currentColor' : 'none'}
            strokeWidth={1.6}
          />
        </button>
      </article>
    );
  }

  return (
    <article className="group flex flex-col justify-between p-5 rounded-md bg-surface border border-line shadow-xs">
      <div>
        <Link
          to={`/blog/${article.slug}`}
          className="block aspect-[16/10] overflow-hidden bg-footer rounded-sm"
        >
          <ResilientImage
            src={article.coverImage}
            alt={article.coverAlt || `${article.title} — cover image`}
            fallbackTitle={article.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </Link>

        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
          {primaryCategory && (
            <>
              <Link
                to={`/categories/${primaryCategory.slug}`}
                className="font-semibold text-accent hover:underline"
              >
                {primaryCategory.name}
              </Link>
              <span aria-hidden="true">·</span>
            </>
          )}
          <time dateTime={article.publishedAt || article.createdAt}>
            {formatEditorialDate(article.publishedAt || article.createdAt)}
          </time>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{article.readingTimeMinutes} min read</span>
        </div>

        <Link to={`/blog/${article.slug}`} className="block mt-2">
          <h3 className="font-serif text-[22px] font-semibold leading-snug text-ink group-hover:text-accent transition-colors line-clamp-2">
            {article.title}
          </h3>
        </Link>

        <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary line-clamp-2">
          {article.excerpt || article.subtitle}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        {article.author ? (
          <Link
            to={`/author/${article.author.username}`}
            className="flex items-center gap-2 min-w-0 group/author"
          >
            <ResilientImage
              src={article.author.avatarUrl}
              alt={`Portrait of ${article.author.displayName}`}
              fallbackTitle={article.author.displayName}
              isAvatar
              className="w-6 h-6 rounded-sm object-cover shrink-0 text-[10px]"
            />
            <span className="text-xs font-medium text-ink-body truncate group-hover/author:underline">
              {article.author.displayName}
            </span>
          </Link>
        ) : (
          <span className="text-xs text-ink-muted">Staff Writer</span>
        )}

        <button
          type="button"
          onClick={handleBookmark}
          aria-label={article.isBookmarked ? `Remove bookmark for ${article.title}` : `Bookmark ${article.title}`}
          className="p-1.5 rounded text-ink-subtle hover:text-accent transition-colors shrink-0"
        >
          <Bookmark
            className="w-4 h-4"
            fill={article.isBookmarked ? 'currentColor' : 'none'}
            strokeWidth={1.6}
          />
        </button>
      </div>
    </article>
  );
}

import React, { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  isAvatar?: boolean;
  loading?: 'lazy' | 'eager';
  decoding?: 'async' | 'auto' | 'sync';
  fetchPriority?: 'high' | 'low' | 'auto';
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  isAvatar = false,
  loading = 'lazy',
  decoding = 'async',
  fetchPriority,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    if (isAvatar) {
      const initials = (fallbackTitle || alt || 'I')
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
      return (
        <div
          role="img"
          aria-label={alt}
          className={`flex items-center justify-center bg-soft text-accent border border-line font-serif font-semibold select-none ${className}`}
        >
          {initials || 'I'}
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-footer text-ink-muted p-6 text-center ${className}`}
      >
        <BookOpen className="w-6 h-6 opacity-50 mb-2" strokeWidth={1.5} aria-hidden="true" />
        {fallbackTitle && (
          <span className="font-serif text-sm italic max-w-xs line-clamp-2 opacity-80">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding={decoding}
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

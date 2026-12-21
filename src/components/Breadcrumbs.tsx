import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items, className = '' }: { items: BreadcrumbItem[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb" className={`text-xs text-ink-muted no-print ${className}`}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5 min-w-0">
              {idx > 0 && <ChevronRight className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />}
              {item.to && !isLast ? (
                <Link to={item.to} className="hover:text-accent hover:underline truncate">
                  {item.label}
                </Link>
              ) : (
                <span
                  className={isLast ? 'text-ink-secondary font-medium truncate max-w-[260px] sm:max-w-[420px]' : 'truncate'}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

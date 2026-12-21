import { useEffect } from 'react';

export const SITE_URL = 'https://inkpress-co.ai.studio';
export const SITE_NAME = 'InkPress&Co';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.jpg`;
export const DEFAULT_OG_IMAGE_ALT = 'Reader studying open books in a sunlit library — InkPress&Co';
export const HOME_TITLE = 'InkPress&Co | Independent Essays, Journalism & Literary Criticism';
export const HOME_DESCRIPTION =
  'Discover thoughtful essays, independent journalism, literary criticism, cultural commentary and original perspectives on InkPress&Co.';

export interface PageSeoOptions {
  title: string;
  description: string;
  path?: string;
  robots?: string;
  image?: string;
  imageAlt?: string;
  ogType?: 'website' | 'article' | 'profile';
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authorName?: string | null;
  section?: string | null;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null;
}

export function toAbsoluteUrl(urlOrPath?: string | null): string {
  if (!urlOrPath) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const cleanPath = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${SITE_URL}${cleanPath}`;
}

export function buildCanonicalUrl(path?: string): string {
  if (!path || path === '/') return `${SITE_URL}/`;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${clean}`;
}

export function buildOrganizationJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/favicon.ico`,
    },
    description: HOME_DESCRIPTION,
  };
}

export function buildWebSiteJsonLd(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: HOME_DESCRIPTION,
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${SITE_URL}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  };
}

/**
 * Returns true only when updatedAt is genuinely later than publishedAt (> 1 hour),
 * preventing publish-timestamp jitter from displaying misleading "Updated" labels.
 */
export function isGenuinelyUpdated(
  publishedAt?: string | Date | null,
  updatedAt?: string | Date | null,
): boolean {
  if (!publishedAt || !updatedAt) return false;
  const pubMs = new Date(publishedAt).getTime();
  const updMs = new Date(updatedAt).getTime();
  if (!Number.isFinite(pubMs) || !Number.isFinite(updMs)) return false;
  return updMs - pubMs > 60 * 60 * 1000;
}

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

function removeMeta(selector: string) {
  document.head.querySelectorAll(selector).forEach((el) => el.remove());
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function upsertJsonLd(data: PageSeoOptions['jsonLd']) {
  const id = 'inkpress-jsonld';
  let script = document.getElementById(id) as HTMLScriptElement | null;
  if (!data) {
    if (script) script.remove();
    return;
  }
  if (!script) {
    script = document.createElement('script');
    script.id = id;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

export function applyPageSeo(options: PageSeoOptions) {
  const {
    title,
    description,
    path,
    robots = 'index, follow',
    image,
    imageAlt,
    ogType = 'website',
    publishedTime,
    modifiedTime,
    authorName,
    section,
    jsonLd,
  } = options;

  const cleanDesc = description.replace(/\s+/g, ' ').trim().slice(0, 300);
  const canonicalUrl = buildCanonicalUrl(path ?? window.location.pathname);
  const resolvedImage = toAbsoluteUrl(image || DEFAULT_OG_IMAGE);
  const resolvedImageAlt = imageAlt || (image ? title : DEFAULT_OG_IMAGE_ALT);

  document.title = title;

  upsertMeta('meta[name="description"]', { name: 'description', content: cleanDesc });
  upsertMeta('meta[name="robots"]', { name: 'robots', content: robots });

  if (!robots.toLowerCase().includes('noindex') || path) {
    upsertCanonical(canonicalUrl);
  } else {
    document.head.querySelector('link[rel="canonical"]')?.remove();
  }

  // Open Graph
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME });
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: ogType });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: cleanDesc });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: resolvedImage });
  upsertMeta('meta[property="og:image:alt"]', { property: 'og:image:alt', content: resolvedImageAlt });
  if (resolvedImage === DEFAULT_OG_IMAGE) {
    upsertMeta('meta[property="og:image:width"]', { property: 'og:image:width', content: '1200' });
    upsertMeta('meta[property="og:image:height"]', { property: 'og:image:height', content: '630' });
  } else {
    removeMeta('meta[property="og:image:width"]');
    removeMeta('meta[property="og:image:height"]');
  }

  // Clean article-specific OG tags before setting
  removeMeta('meta[property="article:published_time"]');
  removeMeta('meta[property="article:modified_time"]');
  removeMeta('meta[property="article:author"]');
  removeMeta('meta[property="article:section"]');
  if (ogType === 'article') {
    if (publishedTime) {
      upsertMeta('meta[property="article:published_time"]', {
        property: 'article:published_time',
        content: publishedTime,
      });
    }
    if (modifiedTime) {
      upsertMeta('meta[property="article:modified_time"]', {
        property: 'article:modified_time',
        content: modifiedTime,
      });
    }
    if (authorName) {
      upsertMeta('meta[property="article:author"]', {
        property: 'article:author',
        content: authorName,
      });
    }
    if (section) {
      upsertMeta('meta[property="article:section"]', {
        property: 'article:section',
        content: section,
      });
    }
  }

  // Twitter / X Card
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: cleanDesc });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: resolvedImage });
  upsertMeta('meta[name="twitter:image:alt"]', { name: 'twitter:image:alt', content: resolvedImageAlt });

  upsertJsonLd(jsonLd ?? null);
}

export function usePageSeo(options: PageSeoOptions | null) {
  const key = options ? JSON.stringify(options) : '';
  useEffect(() => {
    if (!options) return;
    applyPageSeo(options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

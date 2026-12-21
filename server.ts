import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { articleCategories, articles, articleTags, categories, tags, users } from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import authRoutes from './src/server/routes/auth.ts';
import articleRoutes from './src/server/routes/articles.ts';
import communityRoutes from './src/server/routes/community.ts';
import dashboardRoutes from './src/server/routes/dashboard.ts';
import aiRoutes from './src/server/routes/ai.ts';
import uploadRoutes from './src/server/routes/uploads.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  // Mount uploads before the global 2mb JSON limit so gallery photos can upload up to 4MB decoded
  app.use('/api/uploads', uploadRoutes);
  app.use(express.json({ limit: '2mb' }));

  // Basic security headers (no X-Frame-Options so AI Studio preview iframe works cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/sw.js', async (_req, res) => {
    try {
      const swPath = path.resolve(process.cwd(), isProd ? 'dist/sw.js' : 'public/sw.js');
      const content = await fs.readFile(swPath, 'utf-8');
      res
        .setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
        .setHeader('Service-Worker-Allowed', '/')
        .type('application/javascript; charset=utf-8')
        .send(content);
    } catch {
      res.status(404).type('text/plain').send('Service worker not found.');
    }
  });

  const canonicalBaseUrl = (process.env.CANONICAL_SITE_URL || 'https://inkpress-co.ai.studio').replace(/\/$/, '');
  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const disallowPaths = [
    '/admin',
    '/auth',
    '/dashboard',
    '/settings',
    '/write',
    '/edit',
    '/bookmarks',
    '/reading-history',
    '/following',
    '/collections/my',
    '/notifications',
    '/messages',
    '/search',
    '/api',
  ];

  // SEO endpoints (canonical HTTPS URLs matching https://inkpress-co.ai.studio)
  app.get('/robots.txt', (_req, res) => {
    const disallowLines = disallowPaths.map((p) => `Disallow: ${p}`).join('\n');
    const body = [
      'User-agent: *',
      'Allow: /',
      disallowLines,
      '',
      'User-agent: Googlebot',
      'Allow: /',
      disallowLines,
      '',
      `Sitemap: ${canonicalBaseUrl}/sitemap.xml`,
      '',
    ].join('\n');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain; charset=utf-8').send(body);
  });

  app.get('/sitemap.xml', async (_req, res) => {
    try {
      await ensureSeeded();

      const pubArticles = await db
        .select({ id: articles.id, slug: articles.slug, updatedAt: articles.updatedAt })
        .from(articles)
        .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')))
        .orderBy(desc(articles.updatedAt))
        .limit(500);

      const pubArticleIds = pubArticles.map((a) => a.id);

      const [usedCats, usedTags, activeUsers] = await Promise.all([
        pubArticleIds.length > 0
          ? db
              .select({ slug: categories.slug })
              .from(articleCategories)
              .innerJoin(categories, eq(articleCategories.categoryId, categories.id))
              .where(inArray(articleCategories.articleId, pubArticleIds))
          : Promise.resolve([]),
        pubArticleIds.length > 0
          ? db
              .select({ slug: tags.slug })
              .from(articleTags)
              .innerJoin(tags, eq(articleTags.tagId, tags.id))
              .where(inArray(articleTags.articleId, pubArticleIds))
          : Promise.resolve([]),
        db
          .select({ username: users.username, privacySettings: users.privacySettings })
          .from(users)
          .where(eq(users.status, 'active')),
      ]);

      const staticEntries: Array<{ path: string; changefreq: string; priority: string }> = [
        { path: '/', changefreq: 'daily', priority: '1.0' },
        { path: '/explore', changefreq: 'daily', priority: '0.9' },
        { path: '/trending', changefreq: 'daily', priority: '0.8' },
        { path: '/latest', changefreq: 'daily', priority: '0.8' },
        { path: '/featured', changefreq: 'weekly', priority: '0.8' },
        { path: '/categories', changefreq: 'weekly', priority: '0.8' },
        { path: '/authors', changefreq: 'weekly', priority: '0.7' },
        { path: '/collections', changefreq: 'weekly', priority: '0.7' },
        { path: '/ai-assistant', changefreq: 'monthly', priority: '0.7' },
        { path: '/about', changefreq: 'monthly', priority: '0.6' },
        { path: '/editorial-policy', changefreq: 'yearly', priority: '0.5' },
        { path: '/corrections', changefreq: 'yearly', priority: '0.5' },
        { path: '/contact', changefreq: 'monthly', priority: '0.5' },
        { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
        { path: '/terms', changefreq: 'yearly', priority: '0.3' },
      ];

      const seen = new Set<string>();
      const urlBlocks: string[] = [];

      const pushUrl = (urlPath: string, opts: { lastmod?: string; changefreq?: string; priority?: string } = {}) => {
        const loc = `${canonicalBaseUrl}${urlPath}`;
        if (seen.has(loc)) return;
        seen.add(loc);
        const parts = [`    <loc>${escapeXml(loc)}</loc>`];
        if (opts.lastmod) parts.push(`    <lastmod>${escapeXml(opts.lastmod)}</lastmod>`);
        if (opts.changefreq) parts.push(`    <changefreq>${opts.changefreq}</changefreq>`);
        if (opts.priority) parts.push(`    <priority>${opts.priority}</priority>`);
        urlBlocks.push(`  <url>\n${parts.join('\n')}\n  </url>`);
      };

      for (const s of staticEntries) {
        pushUrl(s.path, { changefreq: s.changefreq, priority: s.priority });
      }

      for (const a of pubArticles) {
        const lastmod = new Date(a.updatedAt).toISOString().slice(0, 10);
        pushUrl(`/blog/${encodeURIComponent(a.slug)}`, { lastmod, changefreq: 'monthly', priority: '0.9' });
      }

      const uniqueCatSlugs = [...new Set(usedCats.map((c) => c.slug))].sort();
      for (const slug of uniqueCatSlugs) {
        pushUrl(`/categories/${encodeURIComponent(slug)}`, { changefreq: 'weekly', priority: '0.6' });
      }

      const uniqueTagSlugs = [...new Set(usedTags.map((t) => t.slug))].sort();
      for (const slug of uniqueTagSlugs) {
        pushUrl(`/tags/${encodeURIComponent(slug)}`, { changefreq: 'weekly', priority: '0.5' });
      }

      const publicAuthors = activeUsers
        .filter((u) => u.privacySettings?.profilePublic !== false)
        .map((u) => u.username)
        .sort();
      for (const username of publicAuthors) {
        pushUrl(`/author/${encodeURIComponent(username)}`, { changefreq: 'weekly', priority: '0.6' });
      }

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urlBlocks,
        '</urlset>',
        '',
      ].join('\n');

      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('application/xml; charset=utf-8').send(xml);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate sitemap.');
    }
  });

  app.get('/rss.xml', async (_req, res) => {
    try {
      await ensureSeeded();
      const pubArticles = await db
        .select()
        .from(articles)
        .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')))
        .orderBy(desc(articles.publishedAt))
        .limit(25);

      const items = pubArticles
        .map(
          (a) =>
            `<item><title><![CDATA[${a.title}]]></title><link>${escapeXml(`${canonicalBaseUrl}/blog/${encodeURIComponent(a.slug)}`)}</link><description><![CDATA[${a.excerpt || ''}]]></description><pubDate>${new Date(a.publishedAt || a.createdAt).toUTCString()}</pubDate></item>`,
        )
        .join('');

      res
        .type('application/rss+xml; charset=utf-8')
        .send(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>InkPress&amp;Co</title><link>${escapeXml(canonicalBaseUrl)}</link><description>Independent Editorial Publishing</description>${items}</channel></rss>`);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate RSS feed.');
    }
  });

  // Mount API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/articles', articleRoutes);
  app.use('/api', communityRoutes);
  app.use('/api', dashboardRoutes);
  app.use('/api/ai', aiRoutes);

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeJsonLd = (data: Record<string, unknown> | Array<Record<string, unknown>>) =>
    JSON.stringify(data).replace(/</g, '\\u003c');

  const SITE_NAME = 'InkPress&Co';
  const HOME_TITLE = 'InkPress&Co | Independent Essays, Journalism & Literary Criticism';
  const HOME_DESCRIPTION =
    'Discover thoughtful essays, independent journalism, literary criticism, cultural commentary and original perspectives on InkPress&Co.';
  const DEFAULT_OG_IMAGE = `${canonicalBaseUrl}/og-image.jpg`;
  const DEFAULT_OG_IMAGE_ALT = 'Reader studying open books in a sunlit library — InkPress&Co';

  const toAbsoluteUrl = (urlOrPath?: string | null) => {
    if (!urlOrPath) return DEFAULT_OG_IMAGE;
    if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
    return `${canonicalBaseUrl}${urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`}`;
  };

  const baseOrganizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: `${canonicalBaseUrl}/`,
    logo: { '@type': 'ImageObject', url: `${canonicalBaseUrl}/favicon.ico` },
    description: HOME_DESCRIPTION,
  };

  const baseWebSiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${canonicalBaseUrl}/`,
    description: HOME_DESCRIPTION,
    publisher: { '@type': 'Organization', name: SITE_NAME, url: `${canonicalBaseUrl}/` },
    potentialAction: {
      '@type': 'SearchAction',
      target: `${canonicalBaseUrl}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  interface RouteSeoMeta {
    status: number;
    title: string;
    description: string;
    robots: string;
    canonical?: string;
    ogType?: 'website' | 'article' | 'profile';
    image?: string;
    imageAlt?: string;
    isDefaultOgImage?: boolean;
    publishedTime?: string;
    modifiedTime?: string;
    authorName?: string;
    section?: string;
    jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null;
    bodyHtml?: string;
  }

  const buildBreadcrumbLd = (items: Array<{ name: string; path: string }>) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.path === '/' ? `${canonicalBaseUrl}/` : `${canonicalBaseUrl}${item.path.startsWith('/') ? item.path : `/${item.path}`}`,
    })),
  });

  const safeHref = (rawUrl: string): string => {
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('/')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '#';
  };

  /**
   * Minimal XSS-safe Markdown-to-HTML serializer for server-side initial HTML crawlability.
   * Escapes all raw input before applying inline/block formatting.
   */
  const renderSafeMarkdownHtml = (md: string): string => {
    const inline = (line: string) => {
      let s = escapeHtml(line);
      s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, url) => {
        const href = safeHref(url);
        return `<a href="${escapeHtml(href)}">${label}</a>`;
      });
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return s;
    };

    const lines = md.replace(/\r\n/g, '\n').split('\n');
    const out: string[] = [];
    let inList = false;
    const closeList = () => {
      if (inList) {
        out.push('</ul>');
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }
      if (/^###\s+/.test(line)) {
        closeList();
        out.push(`<h3>${inline(line.replace(/^###\s+/, ''))}</h3>`);
      } else if (/^##\s+/.test(line) || /^#\s+/.test(line)) {
        closeList();
        // Demote body H1 to H2 so the article title remains the single clear H1
        out.push(`<h2>${inline(line.replace(/^#{1,2}\s+/, ''))}</h2>`);
      } else if (/^>\s+/.test(line)) {
        closeList();
        out.push(`<blockquote>${inline(line.replace(/^>\s+/, ''))}</blockquote>`);
      } else if (/^[-*]\s+/.test(line)) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
      } else {
        closeList();
        out.push(`<p>${inline(line)}</p>`);
      }
    }
    closeList();
    return out.join('\n');
  };

  const EDITORIAL_DESKS = [
    { name: 'Essays', slug: 'essays' },
    { name: 'Journalism', slug: 'journalism' },
    { name: 'Literature', slug: 'literature' },
    { name: 'Literary Criticism', slug: 'literary-criticism' },
    { name: 'Philosophy', slug: 'philosophy' },
    { name: 'Culture', slug: 'culture' },
    { name: 'Interviews', slug: 'interviews' },
    { name: 'Opinions', slug: 'opinions' },
  ];

  const isGenuinelyUpdatedDate = (published?: Date | string | null, updated?: Date | string | null) => {
    if (!published || !updated) return false;
    return new Date(updated).getTime() - new Date(published).getTime() > 60 * 60 * 1000;
  };

  const STATIC_PAGE_SEO: Record<string, Omit<RouteSeoMeta, 'status'>> = {
    '/': {
      title: HOME_TITLE,
      description: HOME_DESCRIPTION,
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/`,
      ogType: 'website',
      isDefaultOgImage: true,
      jsonLd: [baseOrganizationJsonLd, baseWebSiteJsonLd],
    },
    '/explore': {
      title: 'Explore Archive | InkPress&Co',
      description: 'Browse essays, journalism, literary criticism, and commentary across InkPress&Co.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/explore`,
      isDefaultOgImage: true,
    },
    '/trending': {
      title: 'Trending Essays | InkPress&Co',
      description: 'Discover the most-read and discussed essays currently trending on InkPress&Co.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/trending`,
      isDefaultOgImage: true,
    },
    '/latest': {
      title: 'Latest Published Essays | InkPress&Co',
      description: 'Read the newest independent essays, reporting, and commentary published on InkPress&Co.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/latest`,
      isDefaultOgImage: true,
    },
    '/featured': {
      title: 'Featured Editorial Picks | InkPress&Co',
      description: 'Curated editorial selections and featured writing from InkPress&Co.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/featured`,
      isDefaultOgImage: true,
    },
    '/categories': {
      title: 'Categories & Topics | InkPress&Co',
      description: 'Browse InkPress&Co essays by topic, including literature, philosophy, history, technology, and culture.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/categories`,
      isDefaultOgImage: true,
    },
    '/authors': {
      title: 'Authors & Contributors | InkPress&Co',
      description: 'Meet the independent writers, researchers, and essayists contributing original work to InkPress&Co.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/authors`,
      isDefaultOgImage: true,
    },
    '/collections': {
      title: 'Reading Lists & Collections | InkPress&Co',
      description: 'Explore curated reading lists and collections assembled by the InkPress&Co community.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/collections`,
      isDefaultOgImage: true,
    },
    '/ai-assistant': {
      title: 'AI Editorial Studio | InkPress&Co',
      description: 'Use InkPress&Co editorial assistance for drafting, editing, summarization, translation, and research notes.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/ai-assistant`,
      isDefaultOgImage: true,
    },
    '/about': {
      title: 'About InkPress&Co | Independent Publishing Community',
      description: 'Learn about InkPress&Co, an independent open-access digital publication for essays, journalism, literary criticism, philosophy, culture, interviews, and opinions.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/about`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'About', path: '/about' },
      ]),
      bodyHtml: `<main><h1>About InkPress&amp;Co</h1><p>InkPress&amp;Co is an independent, open-access digital publication for essays, journalism, literature and book reviews, literary criticism, philosophy, culture, interviews, and opinions.</p><nav aria-label="Standards"><a href="/editorial-policy">Editorial Policy</a> | <a href="/corrections">Corrections Policy</a> | <a href="/authors">Authors</a> | <a href="/contact">Contact</a></nav></main>`,
    },
    '/editorial-policy': {
      title: 'Editorial Policy & Publishing Standards | InkPress&Co',
      description: 'Read InkPress&Co editorial standards covering independence, attribution, AI assistance disclosure, author responsibility, and community moderation.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/editorial-policy`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Editorial Policy', path: '/editorial-policy' },
      ]),
      bodyHtml: `<main><h1>Editorial Policy</h1><p>InkPress&amp;Co is an independent, ad-free publishing platform. Every article is attributed to its author with its publication date. Optional AI drafting tools never publish automatically, and authors remain responsible for factual accuracy and honest sourcing.</p><nav><a href="/corrections">Corrections Policy</a> | <a href="/contact">Contact</a></nav></main>`,
    },
    '/corrections': {
      title: 'Corrections Policy | InkPress&Co',
      description: 'Learn how InkPress&Co handles factual errors, updates, clarifications, and reader-submitted corrections.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/corrections`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Corrections Policy', path: '/corrections' },
      ]),
      bodyHtml: `<main><h1>Corrections Policy</h1><p>Report factual errors, misattributions, or broken citations through our <a href="/contact">Contact form</a>. Substantive updates display both the original publication date and the updated date.</p></main>`,
    },
    '/contact': {
      title: 'Contact Editorial Desk | InkPress&Co',
      description: 'Get in touch with InkPress&Co for editorial inquiries, correction requests, community moderation, collaborations, or accessibility feedback.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/contact`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Contact', path: '/contact' },
      ]),
      bodyHtml: `<main><h1>Contact InkPress&amp;Co</h1><p>Use the contact form for editorial inquiries, collaborations, accessibility feedback, or <a href="/corrections">correction requests</a>.</p></main>`,
    },
    '/privacy': {
      title: 'Privacy Policy & Account Deletion | InkPress&Co',
      description: 'Read how InkPress&Co handles personal data, privacy controls, data exports, and permanent account deletion.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/privacy`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Privacy Policy', path: '/privacy' },
      ]),
      bodyHtml: `<main><h1>Privacy Policy</h1><p>InkPress&amp;Co collects only the account information needed to authenticate you, attribute your published work, and store your reading lists. You may export your data or permanently delete your account at any time.</p></main>`,
    },
    '/terms': {
      title: 'Terms & Licensing | InkPress&Co',
      description: 'Review InkPress&Co publication standards, author copyright terms, licensing options, and community guidelines.',
      robots: 'index, follow',
      canonical: `${canonicalBaseUrl}/terms`,
      isDefaultOgImage: true,
      jsonLd: buildBreadcrumbLd([
        { name: 'Home', path: '/' },
        { name: 'Terms & Licensing', path: '/terms' },
      ]),
      bodyHtml: `<main><h1>Terms &amp; Licensing</h1><p>Authors retain copyright and moral ownership of their manuscripts and may choose Creative Commons or All Rights Reserved licensing per article.</p></main>`,
    },
    '/search': {
      title: 'Search Archive | InkPress&Co',
      description: 'Search essays, authors, and topics across InkPress&Co.',
      robots: 'noindex, follow',
      canonical: `${canonicalBaseUrl}/search`,
      isDefaultOgImage: true,
    },
  };

  const resolveRouteSeo = async (rawPath: string): Promise<RouteSeoMeta> => {
    const pathname = (rawPath.split('?')[0] || '/').replace(/\/+$/, '') || '/';

    if (pathname === '/') {
      let bodyHtml = `<main><h1>Independent Essays, Journalism &amp; Literary Criticism</h1><p>${escapeHtml(HOME_DESCRIPTION)}</p>`;
      bodyHtml += `<nav aria-label="Editorial sections">${EDITORIAL_DESKS.map((d) => `<a href="/categories/${d.slug}">${escapeHtml(d.name)}</a>`).join(' · ')}</nav>`;
      try {
        await ensureSeeded();
        const latestPub = await db
          .select({ slug: articles.slug, title: articles.title, excerpt: articles.excerpt, subtitle: articles.subtitle })
          .from(articles)
          .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')))
          .orderBy(desc(articles.publishedAt))
          .limit(6);
        if (latestPub.length > 0) {
          bodyHtml += `<section><h2>Latest Published Essays</h2><ul>${latestPub
            .map(
              (a) =>
                `<li><a href="/blog/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a>${
                  a.subtitle || a.excerpt ? `<p>${escapeHtml((a.subtitle || a.excerpt || '').slice(0, 220))}</p>` : ''
                }</li>`,
            )
            .join('')}</ul></section>`;
        }
      } catch {
        // Keep base semantic homepage fallback
      }
      bodyHtml += `<footer><a href="/about">About</a> · <a href="/editorial-policy">Editorial Policy</a> · <a href="/corrections">Corrections</a> · <a href="/authors">Authors</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a></footer></main>`;
      return { status: 200, ...STATIC_PAGE_SEO['/'], bodyHtml };
    }

    if (STATIC_PAGE_SEO[pathname]) {
      return { status: 200, ...STATIC_PAGE_SEO[pathname] };
    }

    if (pathname.startsWith('/ai-assistant/')) {
      return {
        status: 200,
        title: 'AI Editorial Studio | InkPress&Co',
        description: 'Use InkPress&Co editorial assistance for drafting, editing, summarization, translation, and research notes.',
        robots: 'noindex, follow',
        canonical: `${canonicalBaseUrl}/ai-assistant`,
        isDefaultOgImage: true,
      };
    }

    const privatePrefixes = [
      '/auth',
      '/dashboard',
      '/settings',
      '/admin',
      '/write',
      '/edit',
      '/bookmarks',
      '/reading-history',
      '/following',
      '/collections/my',
      '/notifications',
      '/messages',
    ];
    if (privatePrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      const label = pathname.startsWith('/auth')
        ? 'Account Access'
        : pathname.startsWith('/dashboard')
          ? 'Author Dashboard'
          : pathname.startsWith('/settings')
            ? 'Account Settings'
            : pathname.startsWith('/admin')
              ? 'Administration'
              : pathname.startsWith('/write') || pathname.startsWith('/edit')
                ? 'Editorial Studio'
                : 'Personal Workspace';
      return {
        status: 200,
        title: `${label} | InkPress&Co`,
        description: `Private ${label.toLowerCase()} page on InkPress&Co.`,
        robots: 'noindex, nofollow',
        isDefaultOgImage: true,
      };
    }

    try {
      await ensureSeeded();

      const blogMatch = pathname.match(/^\/blog\/([^/]+)$/);
      if (blogMatch) {
        const slug = decodeURIComponent(blogMatch[1]);
        const [art] = await db
          .select({
            id: articles.id,
            slug: articles.slug,
            title: articles.title,
            subtitle: articles.subtitle,
            excerpt: articles.excerpt,
            content: articles.content,
            seoTitle: articles.seoTitle,
            seoDescription: articles.seoDescription,
            coverImage: articles.coverImage,
            coverAlt: articles.coverAlt,
            status: articles.status,
            visibility: articles.visibility,
            wordCount: articles.wordCount,
            publishedAt: articles.publishedAt,
            createdAt: articles.createdAt,
            updatedAt: articles.updatedAt,
            authorDisplayName: users.displayName,
            authorUsername: users.username,
          })
          .from(articles)
          .leftJoin(users, eq(articles.authorId, users.id))
          .where(eq(articles.slug, slug))
          .limit(1);

        if (!art) {
          return {
            status: 404,
            title: 'Essay Unavailable | InkPress&Co',
            description: 'The requested essay could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
            isDefaultOgImage: true,
          };
        }

        const isIndexable = art.status === 'published' && art.visibility === 'public';
        const artCats = await db
          .select({ name: categories.name, slug: categories.slug })
          .from(articleCategories)
          .innerJoin(categories, eq(articleCategories.categoryId, categories.id))
          .where(eq(articleCategories.articleId, art.id))
          .limit(5);

        const primaryCat = artCats[0] || null;
        const descText = (art.seoDescription || art.excerpt || art.subtitle || `Read "${art.title}" on InkPress&Co.`)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 300);
        const canonical = `${canonicalBaseUrl}/blog/${encodeURIComponent(art.slug)}`;
        const image = art.coverImage ? toAbsoluteUrl(art.coverImage) : DEFAULT_OG_IMAGE;
        const pubDateObj = art.publishedAt || art.createdAt;
        const genuinelyUpdated = isGenuinelyUpdatedDate(pubDateObj, art.updatedAt);
        const publishedIso = new Date(pubDateObj).toISOString();
        const modifiedIso = genuinelyUpdated ? new Date(art.updatedAt).toISOString() : publishedIso;

        const breadcrumbList = [
          { name: 'Home', path: '/' },
          ...(primaryCat ? [{ name: primaryCat.name, path: `/categories/${primaryCat.slug}` }] : [{ name: 'Archive', path: '/explore' }]),
          { name: art.title, path: `/blog/${encodeURIComponent(art.slug)}` },
        ];

        const articleBodyHtml = isIndexable
          ? [
              `<main><article>`,
              `<nav aria-label="Breadcrumb"><a href="/">Home</a> / ${
                primaryCat
                  ? `<a href="/categories/${encodeURIComponent(primaryCat.slug)}">${escapeHtml(primaryCat.name)}</a>`
                  : `<a href="/explore">Archive</a>`
              } / <span>${escapeHtml(art.title)}</span></nav>`,
              `<header>`,
              `<h1>${escapeHtml(art.title)}</h1>`,
              art.subtitle ? `<p>${escapeHtml(art.subtitle)}</p>` : '',
              `<p>${
                art.authorDisplayName && art.authorUsername
                  ? `By <a rel="author" href="/author/${encodeURIComponent(art.authorUsername)}">${escapeHtml(art.authorDisplayName)}</a> · `
                  : ''
              }Published <time datetime="${escapeHtml(publishedIso)}">${escapeHtml(publishedIso.slice(0, 10))}</time>${
                genuinelyUpdated
                  ? ` · Updated <time datetime="${escapeHtml(modifiedIso)}">${escapeHtml(modifiedIso.slice(0, 10))}</time>`
                  : ''
              }</p>`,
              artCats.length > 0
                ? `<p>Topics: ${artCats.map((c) => `<a href="/categories/${encodeURIComponent(c.slug)}">${escapeHtml(c.name)}</a>`).join(', ')}</p>`
                : '',
              `</header>`,
              art.coverImage
                ? `<figure><img src="${escapeHtml(art.coverImage)}" alt="${escapeHtml(art.coverAlt || `${art.title} — featured cover image`)}" /></figure>`
                : '',
              `<div>${renderSafeMarkdownHtml(art.content || '')}</div>`,
              `<footer><a href="/editorial-policy">Editorial Policy</a> · <a href="/corrections">Corrections Policy</a>${
                primaryCat ? ` · <a href="/categories/${encodeURIComponent(primaryCat.slug)}">More in ${escapeHtml(primaryCat.name)}</a>` : ''
              }</footer>`,
              `</article></main>`,
            ].join('\n')
          : undefined;

        return {
          status: 200,
          title: `${art.seoTitle || art.title} | InkPress&Co`,
          description: descText,
          robots: isIndexable ? 'index, follow' : 'noindex, nofollow',
          canonical: isIndexable ? canonical : undefined,
          ogType: 'article',
          image,
          imageAlt: art.coverAlt || `${art.title} — featured cover image`,
          isDefaultOgImage: !art.coverImage,
          publishedTime: publishedIso,
          modifiedTime: modifiedIso,
          authorName: art.authorDisplayName || undefined,
          section: primaryCat?.name || undefined,
          bodyHtml: articleBodyHtml,
          jsonLd: isIndexable
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'BlogPosting',
                  headline: art.seoTitle || art.title,
                  description: descText,
                  mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
                  url: canonical,
                  image: [image],
                  datePublished: publishedIso,
                  dateModified: modifiedIso,
                  wordCount: art.wordCount || undefined,
                  articleSection: primaryCat?.name || undefined,
                  author: art.authorDisplayName
                    ? {
                        '@type': 'Person',
                        name: art.authorDisplayName,
                        url: `${canonicalBaseUrl}/author/${encodeURIComponent(art.authorUsername || '')}`,
                      }
                    : undefined,
                  publisher: {
                    '@type': 'Organization',
                    name: SITE_NAME,
                    url: `${canonicalBaseUrl}/`,
                    logo: { '@type': 'ImageObject', url: `${canonicalBaseUrl}/favicon.ico` },
                  },
                },
                buildBreadcrumbLd(breadcrumbList),
              ]
            : null,
        };
      }

      const authorMatch = pathname.match(/^\/author\/([^/]+)$/);
      if (authorMatch) {
        const username = decodeURIComponent(authorMatch[1]);
        const [author] = await db
          .select({
            id: users.id,
            displayName: users.displayName,
            username: users.username,
            bio: users.bio,
            avatarUrl: users.avatarUrl,
            status: users.status,
            privacySettings: users.privacySettings,
          })
          .from(users)
          .where(eq(users.username, username))
          .limit(1);

        if (!author || author.status !== 'active') {
          return {
            status: 404,
            title: 'Author Not Found | InkPress&Co',
            description: 'The requested author profile could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
            isDefaultOgImage: true,
          };
        }

        const isPublic = author.privacySettings?.profilePublic !== false;
        const canonical = `${canonicalBaseUrl}/author/${encodeURIComponent(author.username)}`;
        const descText = (
          author.bio?.trim() || `Read published essays and articles by ${author.displayName} on InkPress&Co.`
        ).slice(0, 300);

        const authorArticles = isPublic
          ? await db
              .select({ slug: articles.slug, title: articles.title })
              .from(articles)
              .where(
                and(
                  eq(articles.authorId, author.id),
                  eq(articles.status, 'published'),
                  eq(articles.visibility, 'public'),
                ),
              )
              .orderBy(desc(articles.publishedAt))
              .limit(20)
          : [];

        return {
          status: 200,
          title: `${author.displayName} — Author Profile | InkPress&Co`,
          description: descText,
          robots: isPublic ? 'index, follow' : 'noindex, nofollow',
          canonical: isPublic ? canonical : undefined,
          ogType: 'profile',
          image: author.avatarUrl ? toAbsoluteUrl(author.avatarUrl) : DEFAULT_OG_IMAGE,
          imageAlt: `Portrait of ${author.displayName}`,
          isDefaultOgImage: !author.avatarUrl,
          bodyHtml: isPublic
            ? `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/authors">Authors</a> / <span>${escapeHtml(author.displayName)}</span></nav><h1>${escapeHtml(author.displayName)}</h1>${author.bio ? `<p>${escapeHtml(author.bio)}</p>` : ''}${
                authorArticles.length > 0
                  ? `<section><h2>Published Articles</h2><ul>${authorArticles
                      .map((a) => `<li><a href="/blog/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a></li>`)
                      .join('')}</ul></section>`
                  : ''
              }</main>`
            : undefined,
          jsonLd: isPublic
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'ProfilePage',
                  url: canonical,
                  mainEntity: {
                    '@type': 'Person',
                    name: author.displayName,
                    alternateName: `@${author.username}`,
                    description: author.bio || undefined,
                    url: canonical,
                    worksFor: { '@type': 'Organization', name: SITE_NAME, url: `${canonicalBaseUrl}/` },
                  },
                },
                buildBreadcrumbLd([
                  { name: 'Home', path: '/' },
                  { name: 'Authors', path: '/authors' },
                  { name: author.displayName, path: `/author/${encodeURIComponent(author.username)}` },
                ]),
              ]
            : null,
        };
      }

      const catMatch = pathname.match(/^\/categories\/([^/]+)$/);
      if (catMatch) {
        const slug = decodeURIComponent(catMatch[1]);
        const [cat] = await db.select().from(categories).where(eq(categories.slug, slug)).limit(1);
        if (!cat) {
          return {
            status: 404,
            title: 'Category Not Found | InkPress&Co',
            description: 'The requested category could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
            isDefaultOgImage: true,
          };
        }
        const catArticles = await db
          .select({ slug: articles.slug, title: articles.title })
          .from(articleCategories)
          .innerJoin(articles, eq(articleCategories.articleId, articles.id))
          .where(
            and(
              eq(articleCategories.categoryId, cat.id),
              eq(articles.status, 'published'),
              eq(articles.visibility, 'public'),
            ),
          )
          .orderBy(desc(articles.publishedAt))
          .limit(30);
        const hasPosts = catArticles.length > 0;
        const catDesc = (cat.description || `Explore essays and articles filed under ${cat.name} on InkPress&Co.`).slice(0, 300);
        return {
          status: 200,
          title: `${cat.name} Essays & Articles | InkPress&Co`,
          description: catDesc,
          robots: hasPosts ? 'index, follow' : 'noindex, follow',
          canonical: `${canonicalBaseUrl}/categories/${encodeURIComponent(cat.slug)}`,
          isDefaultOgImage: true,
          jsonLd: buildBreadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Topics', path: '/categories' },
            { name: cat.name, path: `/categories/${encodeURIComponent(cat.slug)}` },
          ]),
          bodyHtml: `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/categories">Topics</a> / <span>${escapeHtml(cat.name)}</span></nav><h1>${escapeHtml(cat.name)}</h1><p>${escapeHtml(catDesc)}</p>${
            hasPosts
              ? `<ul>${catArticles.map((a) => `<li><a href="/blog/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a></li>`).join('')}</ul>`
              : ''
          }</main>`,
        };
      }

      const tagMatch = pathname.match(/^\/tags\/([^/]+)$/);
      if (tagMatch) {
        const slug = decodeURIComponent(tagMatch[1]);
        const [tag] = await db.select().from(tags).where(eq(tags.slug, slug)).limit(1);
        if (!tag) {
          return {
            status: 404,
            title: 'Tag Not Found | InkPress&Co',
            description: 'The requested tag could not be found on InkPress&Co.',
            robots: 'noindex, nofollow',
            isDefaultOgImage: true,
          };
        }
        const tagArticles = await db
          .select({ slug: articles.slug, title: articles.title })
          .from(articleTags)
          .innerJoin(articles, eq(articleTags.articleId, articles.id))
          .where(
            and(eq(articleTags.tagId, tag.id), eq(articles.status, 'published'), eq(articles.visibility, 'public')),
          )
          .orderBy(desc(articles.publishedAt))
          .limit(30);
        const hasPosts = tagArticles.length > 0;
        return {
          status: 200,
          title: `#${tag.name} Essays | InkPress&Co`,
          description: `Explore essays and articles tagged #${tag.name} on InkPress&Co.`,
          robots: hasPosts ? 'index, follow' : 'noindex, follow',
          canonical: `${canonicalBaseUrl}/tags/${encodeURIComponent(tag.slug)}`,
          isDefaultOgImage: true,
          jsonLd: buildBreadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Topics', path: '/categories' },
            { name: `#${tag.name}`, path: `/tags/${encodeURIComponent(tag.slug)}` },
          ]),
          bodyHtml: `<main><h1>#${escapeHtml(tag.name)}</h1>${
            hasPosts
              ? `<ul>${tagArticles.map((a) => `<li><a href="/blog/${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a></li>`).join('')}</ul>`
              : ''
          }</main>`,
        };
      }
    } catch {
      // Fallback to safe generic metadata without crashing HTML response
    }

    return {
      status: 404,
      title: 'Page Not Found | InkPress&Co',
      description: 'The requested page could not be found on InkPress&Co.',
      robots: 'noindex, nofollow',
      isDefaultOgImage: true,
    };
  };

  const applySeoToHtml = (html: string, meta: RouteSeoMeta) => {
    const resolvedImage = meta.image || DEFAULT_OG_IMAGE;
    const resolvedImageAlt = meta.imageAlt || DEFAULT_OG_IMAGE_ALT;
    const ogUrl = meta.canonical || `${canonicalBaseUrl}/`;

    const headTags: string[] = [
      `<title>${escapeHtml(meta.title)}</title>`,
      `<meta name="description" content="${escapeHtml(meta.description)}" />`,
      `<meta name="robots" content="${escapeHtml(meta.robots)}" />`,
    ];
    if (meta.canonical) {
      headTags.push(`<link rel="canonical" href="${escapeHtml(meta.canonical)}" />`);
    }
    headTags.push(
      `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
      `<meta property="og:type" content="${escapeHtml(meta.ogType || 'website')}" />`,
      `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
      `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
      `<meta property="og:url" content="${escapeHtml(ogUrl)}" />`,
      `<meta property="og:image" content="${escapeHtml(resolvedImage)}" />`,
      `<meta property="og:image:alt" content="${escapeHtml(resolvedImageAlt)}" />`,
    );
    if (meta.isDefaultOgImage) {
      headTags.push(`<meta property="og:image:width" content="1200" />`);
      headTags.push(`<meta property="og:image:height" content="630" />`);
    }
    if (meta.ogType === 'article') {
      if (meta.publishedTime) headTags.push(`<meta property="article:published_time" content="${escapeHtml(meta.publishedTime)}" />`);
      if (meta.modifiedTime) headTags.push(`<meta property="article:modified_time" content="${escapeHtml(meta.modifiedTime)}" />`);
      if (meta.authorName) headTags.push(`<meta property="article:author" content="${escapeHtml(meta.authorName)}" />`);
      if (meta.section) headTags.push(`<meta property="article:section" content="${escapeHtml(meta.section)}" />`);
    }
    headTags.push(
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(resolvedImage)}" />`,
      `<meta name="twitter:image:alt" content="${escapeHtml(resolvedImageAlt)}" />`,
    );
    if (meta.jsonLd) {
      headTags.push(`<script id="inkpress-jsonld" type="application/ld+json">${safeJsonLd(meta.jsonLd)}</script>`);
    }

    // Strip previous dynamic SEO tags while preserving charset, viewport, GSC verification, fonts, favicon, RSS, and theme script
    const cleaned = html
      .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
      .replace(/<meta\s+(?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+|article:[^"]+)"[^>]*\/?>\s*/gi, '')
      .replace(/<link\s+rel="canonical"[^>]*\/?>\s*/gi, '')
      .replace(/<script\s+id="inkpress-jsonld"[^>]*>[\s\S]*?<\/script>\s*/gi, '');

    const gscAnchor = /(<meta\s+name="google-site-verification"[^>]*\/?>)/i;
    let output = gscAnchor.test(cleaned)
      ? cleaned.replace(gscAnchor, `$1\n    ${headTags.join('\n    ')}`)
      : cleaned.replace('</head>', `    ${headTags.join('\n    ')}\n  </head>`);

    if (meta.bodyHtml) {
      output = output.replace('<div id="root"></div>', `<div id="root">${meta.bodyHtml}</div>`);
    }
    return output;
  };

  // Vite dev middleware or static production build
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      if (path.extname(req.path)) return next();
      try {
        const rawTemplate = await fs.readFile(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const meta = await resolveRouteSeo(req.path);
        res
          .status(meta.status)
          .set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
          .send(applySeoToHtml(transformed, meta));
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const cachedIndexHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf-8');

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
            if (filePath.endsWith('sw.js')) {
              res.setHeader('Service-Worker-Allowed', '/');
            }
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      if (path.extname(req.path)) return res.status(404).type('text/plain').send('Not found');
      const meta = await resolveRouteSeo(req.path);
      res
        .status(meta.status)
        .set({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
        .send(applySeoToHtml(cachedIndexHtml, meta));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InkPress&Co server listening on http://localhost:${PORT}`);
  });
}

startServer();

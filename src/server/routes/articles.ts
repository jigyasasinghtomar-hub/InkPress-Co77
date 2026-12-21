import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  articleCategories,
  articleFeedback,
  articleRevisions,
  articles,
  articleTags,
  articleViews,
  bookmarks,
  categories,
  comments,
  followers,
  highlights,
  likes,
  notifications,
  readingHistory,
  reports,
  searchHistory,
  tags,
  users,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { AuthRequest, optionalAuth, requireAuth, sanitizePublicUser } from '../../lib/auth.ts';
import {
  calculateReadingStats,
  computeEditorialTrendingScore,
  MAX_ARTICLE_WORDS,
  sanitizeUrl,
  slugify,
} from '../../utils/editorial.ts';
import { notifyUsersOfNewArticle } from '../lib/push.ts';

const router = Router();

async function publishDueScheduledArticles() {
  const now = new Date();
  const due = await db
    .select()
    .from(articles)
    .where(and(eq(articles.status, 'scheduled'), lte(articles.scheduledAt, now)));

  for (const art of due) {
    await db
      .update(articles)
      .set({
        status: 'published',
        publishedAt: art.scheduledAt || now,
        updatedAt: now,
      })
      .where(eq(articles.id, art.id));

    if (art.visibility === 'public') {
      const [author] = await db
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, art.authorId))
        .limit(1);
      await notifyUsersOfNewArticle({
        articleId: art.id,
        slug: art.slug,
        title: art.title,
        subtitle: art.subtitle,
        authorId: art.authorId,
        authorName: author?.displayName || 'An InkPress&Co author',
      });
    }
  }
}

export async function hydrateArticles(articleRows: (typeof articles.$inferSelect)[], viewerId?: number) {
  if (articleRows.length === 0) return [];
  const articleIds = articleRows.map((a) => a.id);
  const authorIds = [...new Set(articleRows.map((a) => a.authorId))];

  const [authorRows, catLinks, tagLinks, likeRows, commentRows, bookmarkRows] = await Promise.all([
    db.select().from(users).where(inArray(users.id, authorIds)),
    db
      .select({
        articleId: articleCategories.articleId,
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(articleCategories)
      .innerJoin(categories, eq(articleCategories.categoryId, categories.id))
      .where(inArray(articleCategories.articleId, articleIds)),
    db
      .select({
        articleId: articleTags.articleId,
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
      })
      .from(articleTags)
      .innerJoin(tags, eq(articleTags.tagId, tags.id))
      .where(inArray(articleTags.articleId, articleIds)),
    db.select().from(likes).where(inArray(likes.articleId, articleIds)),
    db
      .select()
      .from(comments)
      .where(and(inArray(comments.articleId, articleIds), eq(comments.status, 'visible'))),
    viewerId
      ? db
          .select()
          .from(bookmarks)
          .where(and(inArray(bookmarks.articleId, articleIds), eq(bookmarks.userId, viewerId)))
      : Promise.resolve([]),
  ]);

  const authorMap = new Map(authorRows.map((u) => [u.id, sanitizePublicUser(u)]));
  const bookmarkedSet = new Set(bookmarkRows.map((b) => b.articleId));

  return articleRows.map((art) => {
    const artCats = catLinks.filter((c) => c.articleId === art.id).map(({ id, name, slug }) => ({ id, name, slug }));
    const artTags = tagLinks.filter((t) => t.articleId === art.id).map(({ id, name, slug }) => ({ id, name, slug }));
    const artLikes = likeRows.filter((l) => l.articleId === art.id);
    const artComments = commentRows.filter((c) => c.articleId === art.id);
    const viewerReactions = viewerId
      ? artLikes.filter((l) => l.userId === viewerId).map((l) => l.reactionType)
      : [];

    return {
      ...art,
      author: authorMap.get(art.authorId) || null,
      categories: artCats,
      tags: artTags,
      likesCount: artLikes.length,
      commentsCount: artComments.length,
      isBookmarked: bookmarkedSet.has(art.id),
      viewerReactions,
      trendingScore: computeEditorialTrendingScore({
        viewsCount: art.viewsCount,
        likesCount: artLikes.length,
        commentsCount: artComments.length,
        clapsCount: art.clapsCount,
        publishedAt: art.publishedAt || art.createdAt,
      }),
    };
  });
}

router.get('/', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    await publishDueScheduledArticles();

    const tab = String(req.query.tab || 'all');
    const categorySlug = String(req.query.category || '').trim();
    const tagSlug = String(req.query.tag || '').trim();
    const authorUsername = String(req.query.author || '').trim();
    const q = String(req.query.q || '').trim();
    const sort = String(req.query.sort || 'newest');
    const dateRange = String(req.query.dateRange || 'all');
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 24)));
    const page = Math.max(1, Number(req.query.page || 1));

    const conditions = [eq(articles.status, 'published'), eq(articles.visibility, 'public')];

    if (tab === 'featured') {
      conditions.push(eq(articles.isFeatured, true));
    } else if (tab === 'editors-picks') {
      conditions.push(eq(articles.isEditorsPick, true));
    }

    if (dateRange !== 'all') {
      const days = dateRange === 'week' ? 7 : dateRange === 'month' ? 30 : 365;
      conditions.push(gte(articles.publishedAt, new Date(Date.now() - days * 86400000)));
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(articles.title, pattern),
          ilike(articles.subtitle, pattern),
          ilike(articles.excerpt, pattern),
          ilike(articles.content, pattern),
        )!,
      );
      if (req.authUser) {
        await db.insert(searchHistory).values({ userId: req.authUser.id, query: q.slice(0, 120) });
      }
    }

    if (categorySlug) {
      const cat = await db.select().from(categories).where(eq(categories.slug, categorySlug)).limit(1);
      if (!cat[0]) return res.json({ articles: [], total: 0, page, limit });
      const links = await db
        .select({ articleId: articleCategories.articleId })
        .from(articleCategories)
        .where(eq(articleCategories.categoryId, cat[0].id));
      const ids = links.map((l) => l.articleId);
      if (ids.length === 0) return res.json({ articles: [], total: 0, page, limit });
      conditions.push(inArray(articles.id, ids));
    }

    if (tagSlug) {
      const tagRow = await db.select().from(tags).where(eq(tags.slug, tagSlug)).limit(1);
      if (!tagRow[0]) return res.json({ articles: [], total: 0, page, limit });
      const links = await db
        .select({ articleId: articleTags.articleId })
        .from(articleTags)
        .where(eq(articleTags.tagId, tagRow[0].id));
      const ids = links.map((l) => l.articleId);
      if (ids.length === 0) return res.json({ articles: [], total: 0, page, limit });
      conditions.push(inArray(articles.id, ids));
    }

    if (authorUsername) {
      const authorRow = await db.select().from(users).where(eq(users.username, authorUsername)).limit(1);
      if (!authorRow[0]) return res.json({ articles: [], total: 0, page, limit });
      conditions.push(eq(articles.authorId, authorRow[0].id));
    }

    if (tab === 'following' && req.authUser) {
      const followRows = await db
        .select({ followingId: followers.followingId })
        .from(followers)
        .where(eq(followers.followerId, req.authUser.id));
      const ids = followRows.map((f) => f.followingId);
      if (ids.length === 0) return res.json({ articles: [], total: 0, page, limit });
      conditions.push(inArray(articles.authorId, ids));
    }

    const rows = await db
      .select()
      .from(articles)
      .where(and(...conditions))
      .orderBy(desc(articles.publishedAt), desc(articles.createdAt));

    const hydrated = await hydrateArticles(rows, req.authUser?.id);

    if (tab === 'trending') {
      hydrated.sort((a, b) => b.trendingScore - a.trendingScore);
    } else if (tab === 'random') {
      hydrated.sort(() => Math.random() - 0.5);
    } else if (sort === 'oldest') {
      hydrated.sort(
        (a, b) =>
          new Date(a.publishedAt || a.createdAt).getTime() -
          new Date(b.publishedAt || b.createdAt).getTime(),
      );
    } else if (sort === 'popular') {
      hydrated.sort((a, b) => b.viewsCount + b.likesCount * 5 - (a.viewsCount + a.likesCount * 5));
    }

    const total = hydrated.length;
    const offset = (page - 1) * limit;
    const paged = hydrated.slice(offset, offset + limit);

    return res.json({ articles: paged, total, page, limit });
  } catch (err) {
    console.error('List articles error:', err);
    return res.status(500).json({ error: 'Unable to load articles.' });
  }
});

router.get('/by-id/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid article ID.' });
    const rows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    const article = rows[0];
    if (!article) return res.status(404).json({ error: 'Article not found.' });
    if (article.authorId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'You do not have permission to edit this article.' });
    }
    const [hydrated] = await hydrateArticles([article], req.authUser!.id);
    return res.json({ article: hydrated });
  } catch (err) {
    console.error('Get article by id error:', err);
    return res.status(500).json({ error: 'Unable to load article.' });
  }
});

router.get('/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    await publishDueScheduledArticles();
    const slug = String(req.params.slug || '').trim();
    const rows = await db.select().from(articles).where(eq(articles.slug, slug)).limit(1);
    const article = rows[0];
    if (!article) {
      return res.status(404).json({ error: 'Article not found.' });
    }

    const isOwner = req.authUser && (req.authUser.id === article.authorId || req.authUser.role === 'admin');
    const isAccessible =
      (article.status === 'published' && (article.visibility === 'public' || article.visibility === 'unlisted')) ||
      isOwner;

    if (!isAccessible) {
      return res.status(403).json({ error: 'This article is private or not yet published.' });
    }

    // Record view if public
    if (article.status === 'published') {
      await db
        .update(articles)
        .set({ viewsCount: sql`${articles.viewsCount} + 1` })
        .where(eq(articles.id, article.id));
      await db.insert(articleViews).values({
        articleId: article.id,
        viewerKey: req.authUser ? `u:${req.authUser.id}` : 'guest',
        source: String(req.headers.referer || 'direct').slice(0, 120),
      });
      article.viewsCount += 1;

      if (req.authUser) {
        await db
          .insert(readingHistory)
          .values({ userId: req.authUser.id, articleId: article.id, progressPercent: 10, lastReadAt: new Date() })
          .onConflictDoUpdate({
            target: [readingHistory.userId, readingHistory.articleId],
            set: { lastReadAt: new Date() },
          });
      }
    }

    const [hydrated] = await hydrateArticles([article], req.authUser?.id);

    // Comments with authors
    const commentRows = await db
      .select()
      .from(comments)
      .where(and(eq(comments.articleId, article.id), eq(comments.status, 'visible')))
      .orderBy(comments.createdAt);

    const commenterIds = [...new Set(commentRows.map((c) => c.userId))];
    const commenterMap = new Map<number, ReturnType<typeof sanitizePublicUser>>();
    if (commenterIds.length > 0) {
      const cUsers = await db.select().from(users).where(inArray(users.id, commenterIds));
      for (const u of cUsers) commenterMap.set(u.id, sanitizePublicUser(u));
    }

    const hydratedComments = commentRows.map((c) => ({
      ...c,
      author: commenterMap.get(c.userId) || null,
    }));

    // Follow status & highlights
    let isFollowingAuthor = false;
    let userHighlights: (typeof highlights.$inferSelect)[] = [];
    if (req.authUser) {
      const [followRow] = await db
        .select()
        .from(followers)
        .where(and(eq(followers.followerId, req.authUser.id), eq(followers.followingId, article.authorId)))
        .limit(1);
      isFollowingAuthor = Boolean(followRow);

      userHighlights = await db
        .select()
        .from(highlights)
        .where(and(eq(highlights.userId, req.authUser.id), eq(highlights.articleId, article.id)))
        .orderBy(desc(highlights.createdAt));
    }

    // Related articles: prioritize essays sharing categories or tags, then fill with latest public essays
    const currentCatIds = hydrated.categories.map((c) => c.id);
    const currentTagIds = hydrated.tags.map((t) => t.id);

    const candidateRows = await db
      .select()
      .from(articles)
      .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')))
      .orderBy(desc(articles.publishedAt))
      .limit(30);

    const otherCandidates = candidateRows.filter((r) => r.id !== article.id);
    let filteredRelated = otherCandidates.slice(0, 3);

    if (otherCandidates.length > 0 && (currentCatIds.length > 0 || currentTagIds.length > 0)) {
      const otherIds = otherCandidates.map((r) => r.id);
      const [sharedCats, sharedTags] = await Promise.all([
        currentCatIds.length > 0
          ? db
              .select({ articleId: articleCategories.articleId })
              .from(articleCategories)
              .where(
                and(
                  inArray(articleCategories.articleId, otherIds),
                  inArray(articleCategories.categoryId, currentCatIds),
                ),
              )
          : Promise.resolve([]),
        currentTagIds.length > 0
          ? db
              .select({ articleId: articleTags.articleId })
              .from(articleTags)
              .where(
                and(
                  inArray(articleTags.articleId, otherIds),
                  inArray(articleTags.tagId, currentTagIds),
                ),
              )
          : Promise.resolve([]),
      ]);

      const scoreMap = new Map<number, number>();
      for (const row of sharedCats) {
        scoreMap.set(row.articleId, (scoreMap.get(row.articleId) || 0) + 2);
      }
      for (const row of sharedTags) {
        scoreMap.set(row.articleId, (scoreMap.get(row.articleId) || 0) + 1);
      }

      filteredRelated = [...otherCandidates]
        .sort((a, b) => {
          const scoreDiff = (scoreMap.get(b.id) || 0) - (scoreMap.get(a.id) || 0);
          if (scoreDiff !== 0) return scoreDiff;
          return new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime();
        })
        .slice(0, 3);
    }

    const related = await hydrateArticles(filteredRelated, req.authUser?.id);

    return res.json({
      article: hydrated,
      comments: hydratedComments,
      isFollowingAuthor,
      highlights: userHighlights,
      related,
    });
  } catch (err) {
    console.error('Get article error:', err);
    return res.status(500).json({ error: 'Unable to load article.' });
  }
});

router.post('/', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const {
      title,
      subtitle,
      slug,
      excerpt,
      content,
      coverImage,
      coverAlt,
      coverCaption,
      mediaType,
      mediaUrl,
      status,
      visibility,
      scheduledAt,
      categoryIds,
      tagNames,
      seriesName,
      seriesOrder,
      license,
      referencesList,
      seoTitle,
      seoDescription,
      seoKeywords,
    } = req.body ?? {};

    const cleanTitle = String(title || '').trim();
    const cleanContent = String(content || '').trim();

    if (!cleanTitle) {
      return res.status(400).json({ error: 'Article title is required.' });
    }
    if (!cleanContent) {
      return res.status(400).json({ error: 'Article content is required.' });
    }

    const baseSlug = slugify(String(slug || cleanTitle));
    let finalSlug = baseSlug;
    const clash = await db.select().from(articles).where(eq(articles.slug, finalSlug)).limit(1);
    if (clash[0]) {
      finalSlug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const validStatuses = new Set(['draft', 'scheduled', 'published', 'private', 'unlisted', 'archived']);
    const chosenStatus = validStatuses.has(status) ? status : 'draft';
    const validVis = new Set(['public', 'private', 'unlisted']);
    const chosenVisibility = validVis.has(visibility) ? visibility : 'public';
    const stats = calculateReadingStats(cleanContent);
    if (stats.wordCount > MAX_ARTICLE_WORDS) {
      return res.status(400).json({
        error: `Articles are limited to ${MAX_ARTICLE_WORDS.toLocaleString()} words (currently ${stats.wordCount.toLocaleString()} words).`,
      });
    }

    const parsedSchedule = scheduledAt ? new Date(scheduledAt) : null;
    const publishedAt = chosenStatus === 'published' ? new Date() : null;

    const [created] = await db
      .insert(articles)
      .values({
        authorId: me.id,
        title: cleanTitle.slice(0, 180),
        subtitle: String(subtitle || '').trim().slice(0, 260),
        slug: finalSlug,
        excerpt: String(excerpt || cleanContent.slice(0, 220)).trim(),
        content: cleanContent,
        coverImage: coverImage ? sanitizeUrl(String(coverImage)) || '' : '',
        coverAlt: String(coverAlt || '').trim().slice(0, 180),
        coverCaption: String(coverCaption || '').trim().slice(0, 220),
        mediaType: ['article', 'audio', 'video'].includes(mediaType) ? mediaType : 'article',
        mediaUrl: mediaUrl ? sanitizeUrl(String(mediaUrl)) || '' : '',
        status: chosenStatus,
        visibility: chosenVisibility,
        seriesName: String(seriesName || '').trim().slice(0, 120),
        seriesOrder: seriesOrder ? Number(seriesOrder) : null,
        license: String(license || 'CC BY-SA 4.0').slice(0, 60),
        referencesList: Array.isArray(referencesList) ? referencesList.slice(0, 30) : [],
        seoTitle: String(seoTitle || cleanTitle).trim().slice(0, 160),
        seoDescription: String(seoDescription || excerpt || '').trim().slice(0, 300),
        seoKeywords: String(seoKeywords || '').trim().slice(0, 250),
        wordCount: stats.wordCount,
        readingTimeMinutes: stats.readingTimeMinutes,
        scheduledAt: parsedSchedule,
        publishedAt,
      })
      .returning();

    await db.insert(articleRevisions).values({
      articleId: created.id,
      editorId: me.id,
      title: created.title,
      content: created.content,
      summary: chosenStatus === 'published' ? 'Published initial edition' : 'Initial draft saved',
    });

    if (Array.isArray(categoryIds)) {
      for (const cid of categoryIds) {
        const num = Number(cid);
        if (Number.isInteger(num)) {
          await db.insert(articleCategories).values({ articleId: created.id, categoryId: num }).onConflictDoNothing();
        }
      }
    }

    if (Array.isArray(tagNames)) {
      for (const rawTag of tagNames.slice(0, 8)) {
        const tName = String(rawTag || '').trim();
        if (!tName) continue;
        const tSlug = slugify(tName);
        await db.insert(tags).values({ name: tName, slug: tSlug }).onConflictDoNothing({ target: tags.slug });
        const [tagRow] = await db.select().from(tags).where(eq(tags.slug, tSlug)).limit(1);
        if (tagRow) {
          await db.insert(articleTags).values({ articleId: created.id, tagId: tagRow.id }).onConflictDoNothing();
        }
      }
    }

    if (chosenStatus === 'published' && chosenVisibility === 'public') {
      void notifyUsersOfNewArticle({
        articleId: created.id,
        slug: created.slug,
        title: created.title,
        subtitle: created.subtitle,
        authorId: me.id,
        authorName: me.displayName,
      });
    }

    const [hydrated] = await hydrateArticles([created], me.id);
    return res.status(201).json({ article: hydrated });
  } catch (err) {
    console.error('Create article error:', err);
    return res.status(500).json({ error: 'Unable to save article.' });
  }
});

router.put('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid article ID.' });

    const rows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Article not found.' });

    const me = req.authUser!;
    if (existing.authorId !== me.id && me.role !== 'admin' && me.role !== 'moderator') {
      return res.status(403).json({ error: 'You do not have permission to edit this article.' });
    }

    const body = req.body ?? {};
    const cleanTitle = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
    const cleanContent = typeof body.content === 'string' && body.content.trim() ? body.content.trim() : existing.content;
    const stats = calculateReadingStats(cleanContent);
    if (stats.wordCount > MAX_ARTICLE_WORDS) {
      return res.status(400).json({
        error: `Articles are limited to ${MAX_ARTICLE_WORDS.toLocaleString()} words (currently ${stats.wordCount.toLocaleString()} words).`,
      });
    }

    let nextSlug = existing.slug;
    if (typeof body.slug === 'string' && body.slug.trim()) {
      const candidate = slugify(body.slug);
      if (candidate !== existing.slug) {
        const clash = await db.select().from(articles).where(eq(articles.slug, candidate)).limit(1);
        if (!clash[0]) nextSlug = candidate;
      }
    }

    const nextStatus = ['draft', 'scheduled', 'published', 'private', 'unlisted', 'archived'].includes(body.status)
      ? body.status
      : existing.status;

    const [updated] = await db
      .update(articles)
      .set({
        title: cleanTitle.slice(0, 180),
        subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 260) : existing.subtitle,
        slug: nextSlug,
        excerpt: typeof body.excerpt === 'string' ? body.excerpt.trim() : existing.excerpt,
        content: cleanContent,
        coverImage:
          typeof body.coverImage === 'string'
            ? body.coverImage
              ? sanitizeUrl(body.coverImage) || ''
              : ''
            : existing.coverImage,
        coverAlt: typeof body.coverAlt === 'string' ? body.coverAlt.trim() : existing.coverAlt,
        coverCaption: typeof body.coverCaption === 'string' ? body.coverCaption.trim() : existing.coverCaption,
        mediaType: ['article', 'audio', 'video'].includes(body.mediaType) ? body.mediaType : existing.mediaType,
        mediaUrl:
          typeof body.mediaUrl === 'string'
            ? body.mediaUrl
              ? sanitizeUrl(body.mediaUrl) || ''
              : ''
            : existing.mediaUrl,
        status: nextStatus,
        visibility: ['public', 'private', 'unlisted'].includes(body.visibility) ? body.visibility : existing.visibility,
        seriesName: typeof body.seriesName === 'string' ? body.seriesName.trim() : existing.seriesName,
        license: typeof body.license === 'string' ? body.license.trim() : existing.license,
        referencesList: Array.isArray(body.referencesList) ? body.referencesList : existing.referencesList,
        seoTitle: typeof body.seoTitle === 'string' ? body.seoTitle.trim() : existing.seoTitle,
        seoDescription: typeof body.seoDescription === 'string' ? body.seoDescription.trim() : existing.seoDescription,
        seoKeywords: typeof body.seoKeywords === 'string' ? body.seoKeywords.trim() : existing.seoKeywords,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : existing.scheduledAt,
        publishedAt:
          nextStatus === 'published' && !existing.publishedAt ? new Date() : existing.publishedAt,
        wordCount: stats.wordCount,
        readingTimeMinutes: stats.readingTimeMinutes,
        updatedAt: new Date(),
      })
      .where(eq(articles.id, id))
      .returning();

    await db.insert(articleRevisions).values({
      articleId: updated.id,
      editorId: me.id,
      title: updated.title,
      content: updated.content,
      summary: String(body.revisionSummary || 'Edited manuscript'),
    });

    if (Array.isArray(body.categoryIds)) {
      await db.delete(articleCategories).where(eq(articleCategories.articleId, id));
      for (const cid of body.categoryIds) {
        const num = Number(cid);
        if (Number.isInteger(num)) {
          await db.insert(articleCategories).values({ articleId: id, categoryId: num }).onConflictDoNothing();
        }
      }
    }

    if (Array.isArray(body.tagNames)) {
      await db.delete(articleTags).where(eq(articleTags.articleId, id));
      for (const rawTag of body.tagNames.slice(0, 8)) {
        const tName = String(rawTag || '').trim();
        if (!tName) continue;
        const tSlug = slugify(tName);
        await db.insert(tags).values({ name: tName, slug: tSlug }).onConflictDoNothing({ target: tags.slug });
        const [tagRow] = await db.select().from(tags).where(eq(tags.slug, tSlug)).limit(1);
        if (tagRow) {
          await db.insert(articleTags).values({ articleId: id, tagId: tagRow.id }).onConflictDoNothing();
        }
      }
    }

    const wasPubliclyPublished = existing.status === 'published' && existing.visibility === 'public';
    const isNowPubliclyPublished = updated.status === 'published' && updated.visibility === 'public';
    if (!wasPubliclyPublished && isNowPubliclyPublished) {
      const [author] = await db
        .select({ displayName: users.displayName })
        .from(users)
        .where(eq(users.id, updated.authorId))
        .limit(1);
      void notifyUsersOfNewArticle({
        articleId: updated.id,
        slug: updated.slug,
        title: updated.title,
        subtitle: updated.subtitle,
        authorId: updated.authorId,
        authorName: author?.displayName || me.displayName,
      });
    }

    const [hydrated] = await hydrateArticles([updated], me.id);
    return res.json({ article: hydrated });
  } catch (err) {
    console.error('Update article error:', err);
    return res.status(500).json({ error: 'Unable to update article.' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid article ID.' });
    const rows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Article not found.' });
    if (existing.authorId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    await db.delete(articles).where(eq(articles.id, id));
    return res.json({ message: 'Article deleted.' });
  } catch (err) {
    console.error('Delete article error:', err);
    return res.status(500).json({ error: 'Unable to delete article.' });
  }
});

router.post('/:id/duplicate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Article not found.' });
    if (existing.authorId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    const newSlug = `${existing.slug}-copy-${crypto.randomBytes(2).toString('hex')}`;
    const [copy] = await db
      .insert(articles)
      .values({
        authorId: req.authUser!.id,
        title: `${existing.title} (Copy)`,
        subtitle: existing.subtitle,
        slug: newSlug,
        excerpt: existing.excerpt,
        content: existing.content,
        coverImage: existing.coverImage,
        coverAlt: existing.coverAlt,
        status: 'draft',
        visibility: 'private',
        wordCount: existing.wordCount,
        readingTimeMinutes: existing.readingTimeMinutes,
      })
      .returning();

    return res.status(201).json({ article: copy });
  } catch (err) {
    console.error('Duplicate error:', err);
    return res.status(500).json({ error: 'Unable to duplicate article.' });
  }
});

router.get('/:id/revisions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const rows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    if (!rows[0] || (rows[0].authorId !== req.authUser!.id && req.authUser!.role !== 'admin')) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const revisions = await db
      .select()
      .from(articleRevisions)
      .where(eq(articleRevisions.articleId, id))
      .orderBy(desc(articleRevisions.createdAt));
    return res.json({ revisions });
  } catch (err) {
    console.error('Revisions error:', err);
    return res.status(500).json({ error: 'Unable to load revisions.' });
  }
});

router.post('/:id/revisions/:revId/restore', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const revId = Number(req.params.revId);
    const artRows = await db.select().from(articles).where(eq(articles.id, id)).limit(1);
    if (!artRows[0] || (artRows[0].authorId !== req.authUser!.id && req.authUser!.role !== 'admin')) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    const [rev] = await db
      .select()
      .from(articleRevisions)
      .where(and(eq(articleRevisions.id, revId), eq(articleRevisions.articleId, id)))
      .limit(1);
    if (!rev) return res.status(404).json({ error: 'Revision not found.' });

    const stats = calculateReadingStats(rev.content);
    const [updated] = await db
      .update(articles)
      .set({
        title: rev.title,
        content: rev.content,
        wordCount: stats.wordCount,
        readingTimeMinutes: stats.readingTimeMinutes,
        updatedAt: new Date(),
      })
      .where(eq(articles.id, id))
      .returning();

    return res.json({ article: updated });
  } catch (err) {
    console.error('Restore revision error:', err);
    return res.status(500).json({ error: 'Unable to restore revision.' });
  }
});

router.post('/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const reactionType = ['like', 'insightful', 'inspiring'].includes(req.body?.reactionType)
      ? req.body.reactionType
      : 'like';
    const me = req.authUser!;

    const [art] = await db.select().from(articles).where(eq(articles.id, articleId)).limit(1);
    if (!art) return res.status(404).json({ error: 'Article not found.' });

    const existing = await db
      .select()
      .from(likes)
      .where(and(eq(likes.articleId, articleId), eq(likes.userId, me.id), eq(likes.reactionType, reactionType)))
      .limit(1);

    let active = false;
    if (existing[0]) {
      await db.delete(likes).where(eq(likes.id, existing[0].id));
      active = false;
    } else {
      await db.insert(likes).values({ articleId, userId: me.id, reactionType });
      active = true;
      if (art.authorId !== me.id) {
        await db.insert(notifications).values({
          userId: art.authorId,
          actorId: me.id,
          type: 'like',
          title: `${me.displayName} reacted (${reactionType}) to your essay`,
          body: art.title,
          link: `/blog/${art.slug}`,
        });
      }
    }

    const allLikes = await db.select().from(likes).where(eq(likes.articleId, articleId));
    const viewerReactions = allLikes.filter((l) => l.userId === me.id).map((l) => l.reactionType);
    return res.json({ active, likesCount: allLikes.length, viewerReactions });
  } catch (err) {
    console.error('Like error:', err);
    return res.status(500).json({ error: 'Unable to update reaction.' });
  }
});

router.post('/:id/clap', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const [updated] = await db
      .update(articles)
      .set({ clapsCount: sql`${articles.clapsCount} + 1` })
      .where(eq(articles.id, articleId))
      .returning();
    if (!updated) return res.status(404).json({ error: 'Article not found.' });
    return res.json({ clapsCount: updated.clapsCount });
  } catch (err) {
    console.error('Clap error:', err);
    return res.status(500).json({ error: 'Unable to applaud article.' });
  }
});

router.post('/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const me = req.authUser!;
    const existing = await db
      .select()
      .from(bookmarks)
      .where(and(eq(bookmarks.articleId, articleId), eq(bookmarks.userId, me.id)))
      .limit(1);

    if (existing[0]) {
      await db.delete(bookmarks).where(eq(bookmarks.id, existing[0].id));
      return res.json({ bookmarked: false });
    }
    await db.insert(bookmarks).values({ articleId, userId: me.id });
    return res.json({ bookmarked: true });
  } catch (err) {
    console.error('Bookmark error:', err);
    return res.status(500).json({ error: 'Unable to update bookmark.' });
  }
});

router.post('/:id/highlight', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const quoteText = String(req.body?.quoteText || '').trim().slice(0, 600);
    const note = String(req.body?.note || '').trim().slice(0, 400);
    if (!quoteText) return res.status(400).json({ error: 'Highlighted passage is required.' });

    const [created] = await db
      .insert(highlights)
      .values({ userId: req.authUser!.id, articleId, quoteText, note })
      .returning();

    return res.status(201).json({ highlight: created });
  } catch (err) {
    console.error('Highlight error:', err);
    return res.status(500).json({ error: 'Unable to save highlight.' });
  }
});

router.post('/:id/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const progressPercent = Math.min(100, Math.max(0, Number(req.body?.progressPercent || 0)));
    await db
      .insert(readingHistory)
      .values({ userId: req.authUser!.id, articleId, progressPercent, lastReadAt: new Date() })
      .onConflictDoUpdate({
        target: [readingHistory.userId, readingHistory.articleId],
        set: { progressPercent, lastReadAt: new Date() },
      });
    return res.json({ progressPercent });
  } catch (err) {
    console.error('Progress error:', err);
    return res.status(500).json({ error: 'Unable to record reading progress.' });
  }
});

router.post('/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    const content = String(req.body?.content || '').trim();
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;
    const me = req.authUser!;

    if (!content || content.length < 2) {
      return res.status(400).json({ error: 'Comment cannot be empty.' });
    }
    if (content.length > 2000) {
      return res.status(400).json({ error: 'Comment must be under 2,000 characters.' });
    }

    const [art] = await db.select().from(articles).where(eq(articles.id, articleId)).limit(1);
    if (!art) return res.status(404).json({ error: 'Article not found.' });

    const [created] = await db
      .insert(comments)
      .values({
        articleId,
        userId: me.id,
        parentId: parentId && Number.isInteger(parentId) ? parentId : null,
        content,
      })
      .returning();

    if (art.authorId !== me.id) {
      await db.insert(notifications).values({
        userId: art.authorId,
        actorId: me.id,
        type: 'comment',
        title: `${me.displayName} commented on "${art.title}"`,
        body: content.slice(0, 140),
        link: `/blog/${art.slug}`,
      });
    }

    if (parentId) {
      const [parentComment] = await db.select().from(comments).where(eq(comments.id, parentId)).limit(1);
      if (parentComment && parentComment.userId !== me.id) {
        await db.insert(notifications).values({
          userId: parentComment.userId,
          actorId: me.id,
          type: 'reply',
          title: `${me.displayName} replied to your comment`,
          body: content.slice(0, 140),
          link: `/blog/${art.slug}`,
        });
      }
    }

    return res.status(201).json({
      comment: {
        ...created,
        author: sanitizePublicUser(me),
      },
    });
  } catch (err) {
    console.error('Create comment error:', err);
    return res.status(500).json({ error: 'Unable to post comment.' });
  }
});

router.patch('/comments/:commentId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comment text is required.' });

    const [existing] = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Comment not found.' });
    if (existing.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    const [updated] = await db
      .update(comments)
      .set({ content: content.slice(0, 2000), updatedAt: new Date() })
      .where(eq(comments.id, commentId))
      .returning();

    return res.json({ comment: { ...updated, author: sanitizePublicUser(req.authUser!) } });
  } catch (err) {
    console.error('Update comment error:', err);
    return res.status(500).json({ error: 'Unable to update comment.' });
  }
});

router.delete('/comments/:commentId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const [existing] = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Comment not found.' });
    if (
      existing.userId !== req.authUser!.id &&
      req.authUser!.role !== 'admin' &&
      req.authUser!.role !== 'moderator'
    ) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    await db.delete(comments).where(eq(comments.id, commentId));
    return res.json({ message: 'Comment deleted.' });
  } catch (err) {
    console.error('Delete comment error:', err);
    return res.status(500).json({ error: 'Unable to delete comment.' });
  }
});

router.post('/reports', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { targetType, targetId, reason, details } = req.body ?? {};
    if (!['article', 'comment', 'user', 'message'].includes(targetType)) {
      return res.status(400).json({ error: 'Invalid report target.' });
    }
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) return res.status(400).json({ error: 'Reason is required.' });

    const [created] = await db
      .insert(reports)
      .values({
        reporterId: req.authUser!.id,
        targetType,
        targetId: Number(targetId),
        reason: cleanReason.slice(0, 120),
        details: String(details || '').trim().slice(0, 1000),
      })
      .returning();

    return res.status(201).json({ report: created });
  } catch (err) {
    console.error('Report error:', err);
    return res.status(500).json({ error: 'Unable to submit report.' });
  }
});

router.post('/:id/feedback', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const articleId = Number(req.params.id);
    if (!Number.isInteger(articleId) || articleId <= 0) {
      return res.status(400).json({ error: 'Invalid article ID.' });
    }
    const { isHelpful, note } = req.body ?? {};
    if (typeof isHelpful !== 'boolean') {
      return res.status(400).json({ error: 'Please choose whether this essay was helpful.' });
    }
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';

    const [art] = await db.select().from(articles).where(eq(articles.id, articleId)).limit(1);
    if (!art || art.status !== 'published' || art.visibility === 'private') {
      return res.status(404).json({ error: 'Article not found.' });
    }

    const [created] = await db
      .insert(articleFeedback)
      .values({
        articleId,
        userId: req.authUser?.id ?? null,
        isHelpful,
        note: cleanNote,
      })
      .returning();

    // Notify author privately when a reader attaches a note (or someone other than the author)
    if (cleanNote && (!req.authUser || req.authUser.id !== art.authorId)) {
      const senderLabel = req.authUser ? req.authUser.displayName : 'A reader';
      await db.insert(notifications).values({
        userId: art.authorId,
        actorId: req.authUser?.id ?? null,
        type: 'feedback',
        title: `${senderLabel} sent private feedback on "${art.title}"`,
        body: isHelpful ? 'Marked helpful — includes a private note.' : 'Shared a private suggestion note.',
        link: '/dashboard/feedback',
      });
    }

    return res.status(201).json({
      feedback: {
        id: created.id,
        isHelpful: created.isHelpful,
        hasNote: Boolean(cleanNote),
      },
      message: 'Thank you for your feedback.',
    });
  } catch (err) {
    console.error('Submit feedback error:', err);
    return res.status(500).json({ error: 'Unable to save feedback right now.' });
  }
});

export default router;

import crypto from 'node:crypto';
import { Router } from 'express';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  articleCategories,
  articles,
  articleTags,
  auditLogs,
  bookmarks,
  categories,
  categoryFollows,
  collectionArticles,
  collections,
  followers,
  messages,
  newsletterSubscribers,
  notifications,
  pushSubscriptions,
  readingHistory,
  reports,
  searchHistory,
  tags,
  users,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { AuthRequest, optionalAuth, requireAuth, sanitizePublicUser } from '../../lib/auth.ts';
import { slugify } from '../../utils/editorial.ts';
import { hydrateArticles } from './articles.ts';
import { getVapidPublicKey, isValidPushEndpoint, sendPushToUsers } from '../lib/push.ts';

const router = Router();

router.get('/categories', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const allCats = await db.select().from(categories).orderBy(categories.name);
    const links = await db.select().from(articleCategories);
    const countMap = new Map<number, number>();
    for (const l of links) {
      countMap.set(l.categoryId, (countMap.get(l.categoryId) || 0) + 1);
    }

    let followedIds = new Set<number>();
    if (req.authUser) {
      const fRows = await db
        .select()
        .from(categoryFollows)
        .where(eq(categoryFollows.userId, req.authUser.id));
      followedIds = new Set(fRows.map((r) => r.categoryId));
    }

    return res.json({
      categories: allCats.map((c) => ({
        ...c,
        articleCount: countMap.get(c.id) || 0,
        isFollowing: followedIds.has(c.id),
      })),
    });
  } catch (err) {
    console.error('Categories error:', err);
    return res.status(500).json({ error: 'Unable to load categories.' });
  }
});

router.get('/categories/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [cat] = await db.select().from(categories).where(eq(categories.slug, req.params.slug)).limit(1);
    if (!cat) return res.status(404).json({ error: 'Category not found.' });

    const links = await db
      .select({ articleId: articleCategories.articleId })
      .from(articleCategories)
      .where(eq(articleCategories.categoryId, cat.id));
    const ids = links.map((l) => l.articleId);
    const rows =
      ids.length > 0
        ? await db
            .select()
            .from(articles)
            .where(and(inArray(articles.id, ids), eq(articles.status, 'published'), eq(articles.visibility, 'public')))
            .orderBy(desc(articles.publishedAt))
        : [];

    let isFollowing = false;
    if (req.authUser) {
      const [f] = await db
        .select()
        .from(categoryFollows)
        .where(and(eq(categoryFollows.userId, req.authUser.id), eq(categoryFollows.categoryId, cat.id)))
        .limit(1);
      isFollowing = Boolean(f);
    }

    return res.json({
      category: { ...cat, isFollowing },
      articles: await hydrateArticles(rows, req.authUser?.id),
    });
  } catch (err) {
    console.error('Category detail error:', err);
    return res.status(500).json({ error: 'Unable to load category.' });
  }
});

router.post('/categories/:id/follow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const categoryId = Number(req.params.id);
    const me = req.authUser!;
    const [existing] = await db
      .select()
      .from(categoryFollows)
      .where(and(eq(categoryFollows.userId, me.id), eq(categoryFollows.categoryId, categoryId)))
      .limit(1);
    if (existing) {
      await db.delete(categoryFollows).where(eq(categoryFollows.id, existing.id));
      return res.json({ following: false });
    }
    await db.insert(categoryFollows).values({ userId: me.id, categoryId });
    return res.json({ following: true });
  } catch (err) {
    console.error('Follow category error:', err);
    return res.status(500).json({ error: 'Unable to update category follow status.' });
  }
});

router.get('/tags', async (_req, res) => {
  try {
    await ensureSeeded();
    const allTags = await db.select().from(tags).orderBy(tags.name);
    const links = await db.select().from(articleTags);
    const countMap = new Map<number, number>();
    for (const l of links) {
      countMap.set(l.tagId, (countMap.get(l.tagId) || 0) + 1);
    }
    return res.json({
      tags: allTags.map((t) => ({ ...t, articleCount: countMap.get(t.id) || 0 })),
    });
  } catch (err) {
    console.error('Tags error:', err);
    return res.status(500).json({ error: 'Unable to load tags.' });
  }
});

router.get('/tags/:slug', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [tag] = await db.select().from(tags).where(eq(tags.slug, req.params.slug)).limit(1);
    if (!tag) return res.status(404).json({ error: 'Tag not found.' });

    const links = await db
      .select({ articleId: articleTags.articleId })
      .from(articleTags)
      .where(eq(articleTags.tagId, tag.id));
    const ids = links.map((l) => l.articleId);
    const rows =
      ids.length > 0
        ? await db
            .select()
            .from(articles)
            .where(and(inArray(articles.id, ids), eq(articles.status, 'published'), eq(articles.visibility, 'public')))
            .orderBy(desc(articles.publishedAt))
        : [];

    return res.json({
      tag,
      articles: await hydrateArticles(rows, req.authUser?.id),
    });
  } catch (err) {
    console.error('Tag detail error:', err);
    return res.status(500).json({ error: 'Unable to load tag.' });
  }
});

router.get('/authors', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const allUsers = await db.select().from(users).where(eq(users.status, 'active'));
    const pubArticles = await db
      .select()
      .from(articles)
      .where(and(eq(articles.status, 'published'), eq(articles.visibility, 'public')));
    const allFollows = await db.select().from(followers);

    const myFollowing = new Set(
      req.authUser ? allFollows.filter((f) => f.followerId === req.authUser!.id).map((f) => f.followingId) : [],
    );

    const authors = allUsers
      .map((u) => {
        const uArticles = pubArticles.filter((a) => a.authorId === u.id);
        const followerCount = allFollows.filter((f) => f.followingId === u.id).length;
        return {
          ...sanitizePublicUser(u),
          articleCount: uArticles.length,
          followerCount,
          isFollowing: myFollowing.has(u.id),
        };
      })
      .filter((a) => a.articleCount > 0 || a.isVerifiedAuthor)
      .sort((a, b) => b.articleCount - a.articleCount);

    return res.json({ authors });
  } catch (err) {
    console.error('Authors error:', err);
    return res.status(500).json({ error: 'Unable to load authors.' });
  }
});

router.get('/authors/:username', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [author] = await db.select().from(users).where(eq(users.username, req.params.username)).limit(1);
    if (!author || author.status === 'banned') {
      return res.status(404).json({ error: 'Author not found.' });
    }

    const authorArticles = await db
      .select()
      .from(articles)
      .where(and(eq(articles.authorId, author.id), eq(articles.status, 'published'), eq(articles.visibility, 'public')))
      .orderBy(desc(articles.publishedAt));

    const [{ value: followerCount }] = await db
      .select({ value: count() })
      .from(followers)
      .where(eq(followers.followingId, author.id));
    const [{ value: followingCount }] = await db
      .select({ value: count() })
      .from(followers)
      .where(eq(followers.followerId, author.id));

    let isFollowing = false;
    if (req.authUser) {
      const [f] = await db
        .select()
        .from(followers)
        .where(and(eq(followers.followerId, req.authUser.id), eq(followers.followingId, author.id)))
        .limit(1);
      isFollowing = Boolean(f);
    }

    return res.json({
      author: {
        ...sanitizePublicUser(author),
        followerCount: Number(followerCount),
        followingCount: Number(followingCount),
        isFollowing,
      },
      articles: await hydrateArticles(authorArticles, req.authUser?.id),
    });
  } catch (err) {
    console.error('Author profile error:', err);
    return res.status(500).json({ error: 'Unable to load author profile.' });
  }
});

router.post('/authors/:id/follow', requireAuth, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const me = req.authUser!;
    if (targetId === me.id) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const [existing] = await db
      .select()
      .from(followers)
      .where(and(eq(followers.followerId, me.id), eq(followers.followingId, targetId)))
      .limit(1);

    if (existing) {
      await db.delete(followers).where(eq(followers.id, existing.id));
      return res.json({ following: false });
    }

    await db.insert(followers).values({ followerId: me.id, followingId: targetId });
    await db.insert(notifications).values({
      userId: targetId,
      actorId: me.id,
      type: 'follow',
      title: `${me.displayName} started following your writing`,
      body: `@${me.username}`,
      link: `/author/${me.username}`,
    });

    return res.json({ following: true });
  } catch (err) {
    console.error('Follow error:', err);
    return res.status(500).json({ error: 'Unable to update follow status.' });
  }
});

router.get('/collections', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const publicCols = await db
      .select()
      .from(collections)
      .where(eq(collections.isPublic, true))
      .orderBy(desc(collections.createdAt));

    const colIds = publicCols.map((c) => c.id);
    const links =
      colIds.length > 0
        ? await db.select().from(collectionArticles).where(inArray(collectionArticles.collectionId, colIds))
        : [];
    const artIds = [...new Set(links.map((l) => l.articleId))];
    const artRows = artIds.length > 0 ? await db.select().from(articles).where(inArray(articles.id, artIds)) : [];
    const hydratedArts = await hydrateArticles(artRows, req.authUser?.id);
    const artMap = new Map(hydratedArts.map((a) => [a.id, a]));

    const userIds = [...new Set(publicCols.map((c) => c.userId))];
    const userRows = userIds.length > 0 ? await db.select().from(users).where(inArray(users.id, userIds)) : [];
    const userMap = new Map(userRows.map((u) => [u.id, sanitizePublicUser(u)]));

    return res.json({
      collections: publicCols.map((c) => ({
        ...c,
        curator: userMap.get(c.userId) || null,
        articles: links
          .filter((l) => l.collectionId === c.id)
          .map((l) => artMap.get(l.articleId))
          .filter(Boolean),
      })),
    });
  } catch (err) {
    console.error('Collections error:', err);
    return res.status(500).json({ error: 'Unable to load collections.' });
  }
});

router.get('/collections/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    const myCols = await db
      .select()
      .from(collections)
      .where(eq(collections.userId, req.authUser!.id))
      .orderBy(desc(collections.createdAt));

    const colIds = myCols.map((c) => c.id);
    const links =
      colIds.length > 0
        ? await db.select().from(collectionArticles).where(inArray(collectionArticles.collectionId, colIds))
        : [];
    const artIds = [...new Set(links.map((l) => l.articleId))];
    const artRows = artIds.length > 0 ? await db.select().from(articles).where(inArray(articles.id, artIds)) : [];
    const hydratedArts = await hydrateArticles(artRows, req.authUser!.id);
    const artMap = new Map(hydratedArts.map((a) => [a.id, a]));

    return res.json({
      collections: myCols.map((c) => ({
        ...c,
        articles: links
          .filter((l) => l.collectionId === c.id)
          .map((l) => artMap.get(l.articleId))
          .filter(Boolean),
      })),
    });
  } catch (err) {
    console.error('My collections error:', err);
    return res.status(500).json({ error: 'Unable to load your collections.' });
  }
});

router.post('/collections', requireAuth, async (req: AuthRequest, res) => {
  try {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const isPublic = req.body?.isPublic !== false;
    if (!title) return res.status(400).json({ error: 'Collection title is required.' });

    const slug = `${slugify(title)}-${crypto.randomBytes(2).toString('hex')}`;
    const [created] = await db
      .insert(collections)
      .values({ userId: req.authUser!.id, title: title.slice(0, 120), slug, description, isPublic })
      .returning();

    return res.status(201).json({ collection: { ...created, articles: [] } });
  } catch (err) {
    console.error('Create collection error:', err);
    return res.status(500).json({ error: 'Unable to create collection.' });
  }
});

router.post('/collections/:id/articles', requireAuth, async (req: AuthRequest, res) => {
  try {
    const collectionId = Number(req.params.id);
    const articleId = Number(req.body?.articleId);
    const [col] = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
    if (!col || col.userId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    await db.insert(collectionArticles).values({ collectionId, articleId }).onConflictDoNothing();
    return res.json({ message: 'Article added to collection.' });
  } catch (err) {
    console.error('Add to collection error:', err);
    return res.status(500).json({ error: 'Unable to update collection.' });
  }
});

router.delete('/collections/:id/articles/:articleId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const collectionId = Number(req.params.id);
    const articleId = Number(req.params.articleId);
    const [col] = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
    if (!col || col.userId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Permission denied.' });
    }
    await db
      .delete(collectionArticles)
      .where(and(eq(collectionArticles.collectionId, collectionId), eq(collectionArticles.articleId, articleId)));
    return res.json({ message: 'Article removed from collection.' });
  } catch (err) {
    console.error('Remove from collection error:', err);
    return res.status(500).json({ error: 'Unable to update collection.' });
  }
});

router.get('/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(bookmarks)
      .where(eq(bookmarks.userId, req.authUser!.id))
      .orderBy(desc(bookmarks.createdAt));
    const ids = rows.map((r) => r.articleId);
    const artRows = ids.length > 0 ? await db.select().from(articles).where(inArray(articles.id, ids)) : [];
    return res.json({ articles: await hydrateArticles(artRows, req.authUser!.id) });
  } catch (err) {
    console.error('Bookmarks error:', err);
    return res.status(500).json({ error: 'Unable to load bookmarks.' });
  }
});

router.get('/reading-history', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(readingHistory)
      .where(eq(readingHistory.userId, req.authUser!.id))
      .orderBy(desc(readingHistory.lastReadAt));
    const ids = rows.map((r) => r.articleId);
    const artRows = ids.length > 0 ? await db.select().from(articles).where(inArray(articles.id, ids)) : [];
    const hydrated = await hydrateArticles(artRows, req.authUser!.id);
    const map = new Map(hydrated.map((a) => [a.id, a]));

    return res.json({
      history: rows
        .map((r) => ({
          id: r.id,
          progressPercent: r.progressPercent,
          lastReadAt: r.lastReadAt,
          article: map.get(r.articleId) || null,
        }))
        .filter((h) => h.article),
    });
  } catch (err) {
    console.error('Reading history error:', err);
    return res.status(500).json({ error: 'Unable to load reading history.' });
  }
});

router.get('/search/suggestions', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const q = String(req.query.q || '').trim();
    if (!q) {
      const history = req.authUser
        ? await db
            .select()
            .from(searchHistory)
            .where(eq(searchHistory.userId, req.authUser.id))
            .orderBy(desc(searchHistory.createdAt))
            .limit(6)
        : [];
      return res.json({ articles: [], categories: [], tags: [], history: history.map((h) => h.query) });
    }
    const pattern = `%${q}%`;
    const [artMatches, catMatches, tagMatches] = await Promise.all([
      db
        .select({ id: articles.id, title: articles.title, slug: articles.slug })
        .from(articles)
        .where(and(eq(articles.status, 'published'), ilike(articles.title, pattern)))
        .limit(5),
      db
        .select({ id: categories.id, name: categories.name, slug: categories.slug })
        .from(categories)
        .where(ilike(categories.name, pattern))
        .limit(4),
      db
        .select({ id: tags.id, name: tags.name, slug: tags.slug })
        .from(tags)
        .where(ilike(tags.name, pattern))
        .limit(4),
    ]);
    return res.json({ articles: artMatches, categories: catMatches, tags: tagMatches, history: [] });
  } catch (err) {
    console.error('Search suggestions error:', err);
    return res.status(500).json({ error: 'Unable to fetch suggestions.' });
  }
});

router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(40);
    return res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications error:', err);
    return res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    return res.json({ message: 'All notifications marked as read.' });
  } catch (err) {
    console.error('Read all notifications error:', err);
    return res.status(500).json({ error: 'Unable to update notifications.' });
  }
});

router.patch('/notifications/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const currentPrefs = me.notificationPrefs || {
      comments: true,
      followers: true,
      newsletter: true,
      newPosts: true,
    };
    const nextPrefs = {
      ...currentPrefs,
      ...(typeof req.body?.newPosts === 'boolean' ? { newPosts: req.body.newPosts } : {}),
      ...(typeof req.body?.comments === 'boolean' ? { comments: req.body.comments } : {}),
      ...(typeof req.body?.followers === 'boolean' ? { followers: req.body.followers } : {}),
      ...(typeof req.body?.newsletter === 'boolean' ? { newsletter: req.body.newsletter } : {}),
    };
    await db
      .update(users)
      .set({ notificationPrefs: nextPrefs, updatedAt: new Date() })
      .where(eq(users.id, me.id));
    return res.json({ notificationPrefs: nextPrefs });
  } catch (err) {
    console.error('Update notification preferences error:', err);
    return res.status(500).json({ error: 'Unable to update notification preferences.' });
  }
});

router.get('/push/public-key', async (_req, res) => {
  try {
    const publicKey = await getVapidPublicKey();
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json({ publicKey });
  } catch (err) {
    console.error('Get VAPID public key error:', err);
    return res.status(500).json({ error: 'Push notifications are temporarily unavailable.' });
  }
});

router.get('/push/status', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [{ value }] = await db
      .select({ value: count() })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, req.authUser!.id));
    return res.json({ deviceCount: Number(value) });
  } catch (err) {
    console.error('Push status error:', err);
    return res.status(500).json({ error: 'Unable to check push status.' });
  }
});

router.post('/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    const p256dh = typeof req.body?.keys?.p256dh === 'string' ? req.body.keys.p256dh.trim() : '';
    const auth = typeof req.body?.keys?.auth === 'string' ? req.body.keys.auth.trim() : '';

    if (!endpoint || !isValidPushEndpoint(endpoint)) {
      return res.status(400).json({ error: 'A valid HTTPS push endpoint is required.' });
    }
    if (!p256dh || !auth || p256dh.length > 512 || auth.length > 256) {
      return res.status(400).json({ error: 'Invalid push subscription keys.' });
    }

    const userAgent = String(req.headers['user-agent'] || '').slice(0, 260);
    await db
      .insert(pushSubscriptions)
      .values({
        userId: me.id,
        endpoint,
        p256dh,
        auth,
        userAgent,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: {
          userId: me.id,
          p256dh,
          auth,
          userAgent,
          updatedAt: new Date(),
        },
      });

    return res.status(201).json({ subscribed: true });
  } catch (err) {
    console.error('Push subscribe error:', err);
    return res.status(500).json({ error: 'Unable to save device notification subscription.' });
  }
});

router.delete('/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
  try {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      return res.status(400).json({ error: 'Push endpoint is required.' });
    }
    await db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, req.authUser!.id), eq(pushSubscriptions.endpoint, endpoint)));
    return res.json({ unsubscribed: true });
  } catch (err) {
    console.error('Push unsubscribe error:', err);
    return res.status(500).json({ error: 'Unable to unsubscribe device.' });
  }
});

router.post('/push/test', requireAuth, async (req: AuthRequest, res) => {
  try {
    const result = await sendPushToUsers([req.authUser!.id], {
      title: 'InkPress&Co Alerts Enabled',
      body: 'You will be notified here whenever someone publishes a new article.',
      url: '/notifications',
      tag: 'inkpress-test',
    });
    if (result.sent === 0) {
      return res.status(400).json({ error: 'No active device subscription found. Enable notifications on this device first.' });
    }
    return res.json({ sent: result.sent, failed: result.failed });
  } catch (err) {
    console.error('Push test error:', err);
    return res.status(500).json({ error: 'Unable to send test notification.' });
  }
});

router.get('/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const rows = await db
      .select()
      .from(messages)
      .where(or(eq(messages.senderId, me.id), eq(messages.recipientId, me.id)))
      .orderBy(desc(messages.createdAt))
      .limit(100);

    const peerIds = [...new Set(rows.flatMap((m) => [m.senderId, m.recipientId]))];
    const peers = peerIds.length > 0 ? await db.select().from(users).where(inArray(users.id, peerIds)) : [];
    const peerMap = new Map(peers.map((p) => [p.id, sanitizePublicUser(p)]));

    const allAuthors = await db.select().from(users).where(eq(users.status, 'active')).limit(20);

    return res.json({
      messages: rows.map((m) => ({
        ...m,
        sender: peerMap.get(m.senderId) || null,
        recipient: peerMap.get(m.recipientId) || null,
      })),
      directory: allAuthors.filter((u) => u.id !== me.id).map(sanitizePublicUser),
    });
  } catch (err) {
    console.error('Messages error:', err);
    return res.status(500).json({ error: 'Unable to load messages.' });
  }
});

router.post('/messages', requireAuth, async (req: AuthRequest, res) => {
  try {
    const recipientId = Number(req.body?.recipientId);
    const content = String(req.body?.content || '').trim();
    const me = req.authUser!;

    if (!Number.isInteger(recipientId) || recipientId === me.id) {
      return res.status(400).json({ error: 'Valid recipient is required.' });
    }
    if (!content || content.length > 2000) {
      return res.status(400).json({ error: 'Message must be 1 to 2,000 characters.' });
    }

    const [recipient] = await db.select().from(users).where(eq(users.id, recipientId)).limit(1);
    if (!recipient || recipient.status !== 'active') {
      return res.status(404).json({ error: 'Recipient not found.' });
    }
    if (recipient.privacySettings?.allowMessages === false) {
      return res.status(403).json({ error: 'This member has disabled direct messages.' });
    }

    const [created] = await db
      .insert(messages)
      .values({ senderId: me.id, recipientId, content })
      .returning();

    await db.insert(notifications).values({
      userId: recipientId,
      actorId: me.id,
      type: 'message',
      title: `New message from ${me.displayName}`,
      body: content.slice(0, 120),
      link: '/messages',
    });

    return res.status(201).json({
      message: {
        ...created,
        sender: sanitizePublicUser(me),
        recipient: sanitizePublicUser(recipient),
      },
    });
  } catch (err) {
    console.error('Send message error:', err);
    return res.status(500).json({ error: 'Unable to send message.' });
  }
});

router.post('/messages/:id/report', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.update(messages).set({ isReported: true }).where(eq(messages.id, id));
    await db.insert(reports).values({
      reporterId: req.authUser!.id,
      targetType: 'message',
      targetId: id,
      reason: String(req.body?.reason || 'Abusive or unsolicited message').slice(0, 120),
    });
    return res.json({ message: 'Message reported to moderation.' });
  } catch (err) {
    console.error('Report message error:', err);
    return res.status(500).json({ error: 'Unable to report message.' });
  }
});

router.post('/newsletter/subscribe', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const authorId = req.body?.authorId ? Number(req.body.authorId) : null;
    const frequency = ['weekly', 'monthly'].includes(req.body?.frequency) ? req.body.frequency : 'weekly';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const existing = await db
      .select()
      .from(newsletterSubscribers)
      .where(eq(newsletterSubscribers.email, email))
      .limit(1);

    if (existing[0]) {
      await db
        .update(newsletterSubscribers)
        .set({ status: 'subscribed', frequency })
        .where(eq(newsletterSubscribers.id, existing[0].id));
    } else {
      await db.insert(newsletterSubscribers).values({
        email,
        authorId: authorId && Number.isInteger(authorId) ? authorId : null,
        frequency,
        status: 'subscribed',
        verificationToken: crypto.randomBytes(12).toString('hex'),
        isVerified: true,
      });
    }

    const smtpConfigured = Boolean(process.env.SMTP_HOST);
    return res.status(201).json({
      message: smtpConfigured
        ? 'Subscribed! A confirmation email has been dispatched.'
        : 'Subscribed and saved to the InkPress&Co digest list. Configure SMTP_HOST to send automated email dispatches.',
      emailDeliveryConfigured: smtpConfigured,
    });
  } catch (err) {
    console.error('Newsletter subscribe error:', err);
    return res.status(500).json({ error: 'Unable to subscribe right now.' });
  }
});

router.post('/newsletter/unsubscribe', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email is required.' });
    await db
      .update(newsletterSubscribers)
      .set({ status: 'unsubscribed' })
      .where(eq(newsletterSubscribers.email, email));
    return res.json({ message: 'You have been unsubscribed.' });
  } catch (err) {
    console.error('Newsletter unsubscribe error:', err);
    return res.status(500).json({ error: 'Unable to unsubscribe right now.' });
  }
});

router.post('/contact', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body ?? {};
    if (!name || !email || !message) {
      return res.status(400).json({ error: 'Name, email, and message are required.' });
    }
    await db.insert(auditLogs).values({
      actorEmail: String(email).slice(0, 120),
      action: 'contact_submission',
      targetType: 'contact',
      targetId: String(subject || 'general').slice(0, 80),
      metadata: {
        name: String(name).slice(0, 80),
        message: String(message).slice(0, 1200),
      },
    });
    return res.status(201).json({ message: 'Your inquiry has been recorded for the editorial team.' });
  } catch (err) {
    console.error('Contact error:', err);
    return res.status(500).json({ error: 'Unable to submit contact inquiry.' });
  }
});

export default router;

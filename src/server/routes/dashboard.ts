import { Router } from 'express';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  aiUsageLogs,
  articleFeedback,
  articles,
  articleViews,
  auditLogs,
  categories,
  comments,
  followers,
  likes,
  newsletterSubscribers,
  reports,
  siteSettings,
  tags,
  users,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { AuthRequest, requireAuth, requireRoles, sanitizePublicUser } from '../../lib/auth.ts';
import { slugify } from '../../utils/editorial.ts';
import { hydrateArticles } from './articles.ts';

const router = Router();

router.get('/dashboard/author', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const myArticles = await db
      .select()
      .from(articles)
      .where(eq(articles.authorId, me.id))
      .orderBy(desc(articles.updatedAt));

    const hydrated = await hydrateArticles(myArticles, me.id);
    const articleIds = myArticles.map((a) => a.id);

    const [myFollowers, viewRows, myComments, myLikes, myFeedback, subs] = await Promise.all([
      db.select().from(followers).where(eq(followers.followingId, me.id)),
      articleIds.length > 0
        ? db.select().from(articleViews).where(inArray(articleViews.articleId, articleIds))
        : Promise.resolve([]),
      articleIds.length > 0
        ? db
            .select()
            .from(comments)
            .where(inArray(comments.articleId, articleIds))
            .orderBy(desc(comments.createdAt))
        : Promise.resolve([]),
      articleIds.length > 0 ? db.select().from(likes).where(inArray(likes.articleId, articleIds)) : Promise.resolve([]),
      articleIds.length > 0
        ? db
            .select()
            .from(articleFeedback)
            .where(inArray(articleFeedback.articleId, articleIds))
            .orderBy(desc(articleFeedback.createdAt))
        : Promise.resolve([]),
      db.select().from(newsletterSubscribers).where(eq(newsletterSubscribers.status, 'subscribed')),
    ]);

    const published = hydrated.filter((a) => a.status === 'published');
    const drafts = hydrated.filter((a) => a.status === 'draft');
    const scheduled = hydrated.filter((a) => a.status === 'scheduled');
    const archived = hydrated.filter((a) => a.status === 'archived');
    const totalViews = hydrated.reduce((sum, a) => sum + a.viewsCount, 0);
    const uniqueViewers = new Set(viewRows.map((v) => v.viewerKey)).size;

    // Daily views over last 14 days
    const dailyMap = new Map<string, number>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      dailyMap.set(d, 0);
    }
    for (const v of viewRows) {
      const key = new Date(v.viewedAt).toISOString().slice(0, 10);
      if (dailyMap.has(key)) {
        dailyMap.set(key, (dailyMap.get(key) || 0) + 1);
      }
    }

    const followerUserIds = myFollowers.map((f) => f.followerId);
    const followerUsers =
      followerUserIds.length > 0
        ? await db.select().from(users).where(inArray(users.id, followerUserIds))
        : [];

    const commenterIds = [...new Set(myComments.map((c) => c.userId))];
    const commenterRows =
      commenterIds.length > 0 ? await db.select().from(users).where(inArray(users.id, commenterIds)) : [];
    const commenterMap = new Map(commenterRows.map((u) => [u.id, sanitizePublicUser(u)]));
    const artTitleMap = new Map(myArticles.map((a) => [a.id, { title: a.title, slug: a.slug }]));

    const feedbackUserIds = [...new Set(myFeedback.map((f) => f.userId).filter((id): id is number => id !== null))];
    const feedbackUsers =
      feedbackUserIds.length > 0 ? await db.select().from(users).where(inArray(users.id, feedbackUserIds)) : [];
    const feedbackUserMap = new Map(feedbackUsers.map((u) => [u.id, sanitizePublicUser(u)]));

    const helpfulCount = myFeedback.filter((f) => f.isHelpful).length;
    const notHelpfulCount = myFeedback.length - helpfulCount;
    const notesCount = myFeedback.filter((f) => Boolean(f.note && f.note.trim())).length;

    return res.json({
      stats: {
        publishedCount: published.length,
        draftsCount: drafts.length,
        scheduledCount: scheduled.length,
        archivedCount: archived.length,
        totalViews,
        uniqueViewers,
        totalLikes: myLikes.length,
        totalComments: myComments.length,
        followersCount: myFollowers.length,
        subscribersCount: subs.length,
      },
      feedbackSummary: {
        total: myFeedback.length,
        helpful: helpfulCount,
        notHelpful: notHelpfulCount,
        withNotes: notesCount,
      },
      feedback: myFeedback.slice(0, 100).map((f) => ({
        id: f.id,
        isHelpful: f.isHelpful,
        note: f.note || '',
        createdAt: f.createdAt,
        sender: f.userId ? feedbackUserMap.get(f.userId) || null : null,
        article: artTitleMap.get(f.articleId) || null,
      })),
      dailyViews: Array.from(dailyMap.entries()).map(([date, views]) => ({ date, views })),
      articles: hydrated,
      followers: followerUsers.map(sanitizePublicUser),
      comments: myComments.slice(0, 40).map((c) => ({
        ...c,
        author: commenterMap.get(c.userId) || null,
        article: artTitleMap.get(c.articleId) || null,
      })),
      subscribers: subs.filter((s) => s.authorId === me.id || s.authorId === null),
    });
  } catch (err) {
    console.error('Author dashboard error:', err);
    return res.status(500).json({ error: 'Unable to load author dashboard.' });
  }
});

router.get('/admin/overview', requireRoles(['admin', 'moderator']), async (_req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [allUsers, allArticles, allCats, allTags, allComments, allReports, settingsRows, logs, aiLogs] =
      await Promise.all([
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(articles).orderBy(desc(articles.updatedAt)),
        db.select().from(categories).orderBy(categories.name),
        db.select().from(tags).orderBy(tags.name),
        db.select().from(comments).orderBy(desc(comments.createdAt)).limit(60),
        db.select().from(reports).orderBy(desc(reports.createdAt)),
        db.select().from(siteSettings),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
        db.select().from(aiUsageLogs).orderBy(desc(aiUsageLogs.createdAt)).limit(40),
      ]);

    const userMap = new Map(allUsers.map((u) => [u.id, sanitizePublicUser(u)]));

    return res.json({
      users: allUsers.map((u) => ({
        ...sanitizePublicUser(u),
        email: u.email,
        emailVerified: u.emailVerified,
      })),
      articles: await hydrateArticles(allArticles),
      categories: allCats,
      tags: allTags,
      comments: allComments.map((c) => ({ ...c, author: userMap.get(c.userId) || null })),
      reports: allReports,
      settings: settingsRows[0]?.value || {},
      auditLogs: logs,
      aiUsage: aiLogs,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

router.patch('/admin/users/:id', requireRoles(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { role, status, isVerifiedAuthor } = req.body ?? {};
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

    if (['reader', 'author', 'moderator', 'admin'].includes(role)) {
      updates.role = role;
    }
    if (['active', 'suspended', 'banned'].includes(status)) {
      updates.status = status;
    }
    if (typeof isVerifiedAuthor === 'boolean') {
      updates.isVerifiedAuthor = isVerifiedAuthor;
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'User not found.' });

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin_update_user',
      targetType: 'user',
      targetId: String(id),
      metadata: { role: updated.role, status: updated.status, isVerifiedAuthor: updated.isVerifiedAuthor },
    });

    return res.json({ user: sanitizePublicUser(updated) });
  } catch (err) {
    console.error('Admin user update error:', err);
    return res.status(500).json({ error: 'Unable to update user.' });
  }
});

router.delete('/admin/users/:id', requireRoles(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid user ID.' });
    }
    if (id === req.authUser!.id) {
      return res.status(400).json({ error: 'Use Settings → Delete My Account to remove your own account.' });
    }

    const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (target.role === 'admin') {
      const [{ value: adminCount }] = await db
        .select({ value: count() })
        .from(users)
        .where(eq(users.role, 'admin'));
      if (Number(adminCount) <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last administrator account.' });
      }
    }

    await db.delete(users).where(eq(users.id, id));

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin_delete_user',
      targetType: 'user',
      targetId: String(id),
      metadata: { deletedEmail: target.email, deletedUsername: target.username },
    });

    return res.json({ deleted: true, message: 'Profile permanently deleted.' });
  } catch (err) {
    console.error('Admin user delete error:', err);
    return res.status(500).json({ error: 'Unable to delete user profile.' });
  }
});

router.patch('/admin/articles/:id', requireRoles(['admin', 'moderator']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { isFeatured, isEditorsPick, status, visibility } = req.body ?? {};
    const updates: Partial<typeof articles.$inferInsert> = { updatedAt: new Date() };
    if (typeof isFeatured === 'boolean') updates.isFeatured = isFeatured;
    if (typeof isEditorsPick === 'boolean') updates.isEditorsPick = isEditorsPick;
    if (['draft', 'scheduled', 'published', 'private', 'unlisted', 'archived'].includes(status)) {
      updates.status = status;
    }
    if (['public', 'private', 'unlisted'].includes(visibility)) {
      updates.visibility = visibility;
    }

    const [updated] = await db.update(articles).set(updates).where(eq(articles.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Article not found.' });

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin_update_article',
      targetType: 'article',
      targetId: String(id),
      metadata: { isFeatured, isEditorsPick, status, visibility },
    });

    return res.json({ article: updated });
  } catch (err) {
    console.error('Admin article update error:', err);
    return res.status(500).json({ error: 'Unable to update article.' });
  }
});

router.post('/admin/categories', requireRoles(['admin', 'moderator']), async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    if (!name) return res.status(400).json({ error: 'Category name is required.' });
    const slug = slugify(name);
    const [created] = await db
      .insert(categories)
      .values({ name, slug, description })
      .onConflictDoUpdate({ target: categories.slug, set: { name, description } })
      .returning();
    return res.status(201).json({ category: created });
  } catch (err) {
    console.error('Create category error:', err);
    return res.status(500).json({ error: 'Unable to save category.' });
  }
});

router.delete('/admin/categories/:id', requireRoles(['admin']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(categories).where(eq(categories.id, id));
    return res.json({ message: 'Category deleted.' });
  } catch (err) {
    console.error('Delete category error:', err);
    return res.status(500).json({ error: 'Unable to delete category.' });
  }
});

router.patch('/admin/reports/:id', requireRoles(['admin', 'moderator']), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const status = ['open', 'reviewed', 'resolved', 'dismissed'].includes(req.body?.status)
      ? req.body.status
      : 'resolved';
    const [updated] = await db.update(reports).set({ status }).where(eq(reports.id, id)).returning();
    if (!updated) return res.status(404).json({ error: 'Report not found.' });

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin_resolve_report',
      targetType: 'report',
      targetId: String(id),
      metadata: { status },
    });

    return res.json({ report: updated });
  } catch (err) {
    console.error('Resolve report error:', err);
    return res.status(500).json({ error: 'Unable to update report.' });
  }
});

router.patch('/admin/settings', requireRoles(['admin']), async (req: AuthRequest, res) => {
  try {
    const value = req.body ?? {};
    await db
      .insert(siteSettings)
      .values({ key: 'editorial_config', value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value, updatedAt: new Date() },
      });

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      actorEmail: req.authUser!.email,
      action: 'admin_update_settings',
      targetType: 'site_settings',
      targetId: 'editorial_config',
    });

    return res.json({ settings: value });
  } catch (err) {
    console.error('Settings update error:', err);
    return res.status(500).json({ error: 'Unable to save site settings.' });
  }
});

export default router;

import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  bio: text('bio').default(''),
  avatarUrl: text('avatar_url').default(''),
  coverUrl: text('cover_url').default(''),
  socialLinks: jsonb('social_links')
    .$type<{ website?: string; twitter?: string; github?: string; linkedin?: string }>()
    .default({}),
  role: text('role').notNull().default('author'), // reader | author | moderator | admin
  isVerifiedAuthor: boolean('is_verified_author').notNull().default(false),
  emailVerified: boolean('email_verified').notNull().default(false),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  status: text('status').notNull().default('active'), // active | suspended | banned | deactivated
  privacySettings: jsonb('privacy_settings')
    .$type<{ showReadingHistory?: boolean; allowMessages?: boolean; profilePublic?: boolean }>()
    .default({ showReadingHistory: true, allowMessages: true, profilePublic: true }),
  notificationPrefs: jsonb('notification_prefs')
    .$type<{ comments?: boolean; followers?: boolean; newsletter?: boolean; newPosts?: boolean }>()
    .default({ comments: true, followers: true, newsletter: true, newPosts: true }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').default(''),
  imageUrl: text('image_url').default(''),
  parentId: integer('parent_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tags = pgTable('tags', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const articles = pgTable('articles', {
  id: serial('id').primaryKey(),
  authorId: integer('author_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  coAuthorIds: jsonb('co_author_ids').$type<number[]>().default([]),
  title: text('title').notNull(),
  subtitle: text('subtitle').default(''),
  slug: text('slug').notNull().unique(),
  excerpt: text('excerpt').default(''),
  content: text('content').notNull(),
  coverImage: text('cover_image').default(''),
  coverAlt: text('cover_alt').default(''),
  coverCaption: text('cover_caption').default(''),
  mediaType: text('media_type').notNull().default('article'), // article | audio | video
  mediaUrl: text('media_url').default(''),
  status: text('status').notNull().default('draft'), // draft | scheduled | published | private | unlisted | archived
  visibility: text('visibility').notNull().default('public'), // public | private | unlisted
  isFeatured: boolean('is_featured').notNull().default(false),
  isEditorsPick: boolean('is_editors_pick').notNull().default(false),
  seriesName: text('series_name').default(''),
  seriesOrder: integer('series_order'),
  license: text('license').notNull().default('CC BY-SA 4.0'),
  referencesList: jsonb('references_list')
    .$type<Array<{ title: string; url?: string; note?: string }>>()
    .default([]),
  seoTitle: text('seo_title').default(''),
  seoDescription: text('seo_description').default(''),
  seoKeywords: text('seo_keywords').default(''),
  wordCount: integer('word_count').notNull().default(0),
  readingTimeMinutes: integer('reading_time_minutes').notNull().default(1),
  viewsCount: integer('views_count').notNull().default(0),
  clapsCount: integer('claps_count').notNull().default(0),
  scheduledAt: timestamp('scheduled_at'),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const articleRevisions = pgTable('article_revisions', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  editorId: integer('editor_id').references(() => users.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  content: text('content').notNull(),
  summary: text('summary').default('Saved revision'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const articleCategories = pgTable(
  'article_categories',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('article_cat_unique_idx').on(table.articleId, table.categoryId)],
);

export const articleTags = pgTable(
  'article_tags',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    tagId: integer('tag_id')
      .references(() => tags.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (table) => [uniqueIndex('article_tag_unique_idx').on(table.articleId, table.tagId)],
);

export const likes = pgTable(
  'likes',
  {
    id: serial('id').primaryKey(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reactionType: text('reaction_type').notNull().default('like'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('likes_unique_idx').on(table.articleId, table.userId, table.reactionType)],
);

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  parentId: integer('parent_id'),
  content: text('content').notNull(),
  status: text('status').notNull().default('visible'), // visible | flagged | removed
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const articleFeedback = pgTable('article_feedback', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  isHelpful: boolean('is_helpful').notNull(),
  note: text('note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const followers = pgTable(
  'followers',
  {
    id: serial('id').primaryKey(),
    followerId: integer('follower_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    followingId: integer('following_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('followers_unique_idx').on(table.followerId, table.followingId)],
);

export const categoryFollows = pgTable(
  'category_follows',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('cat_follow_unique_idx').on(table.userId, table.categoryId)],
);

export const bookmarks = pgTable(
  'bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('bookmarks_unique_idx').on(table.userId, table.articleId)],
);

export const highlights = pgTable('highlights', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  quoteText: text('quote_text').notNull(),
  note: text('note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const readingHistory = pgTable(
  'reading_history',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    progressPercent: integer('progress_percent').notNull().default(0),
    lastReadAt: timestamp('last_read_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('reading_history_unique_idx').on(table.userId, table.articleId)],
);

export const collections = pgTable('collections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').default(''),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const collectionArticles = pgTable(
  'collection_articles',
  {
    id: serial('id').primaryKey(),
    collectionId: integer('collection_id')
      .references(() => collections.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: integer('article_id')
      .references(() => articles.id, { onDelete: 'cascade' })
      .notNull(),
    addedAt: timestamp('added_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('collection_article_unique_idx').on(table.collectionId, table.articleId)],
);

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  actorId: integer('actor_id'),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body').default(''),
  link: text('link').default('/'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mediaUploads = pgTable('media_uploads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  senderId: integer('sender_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recipientId: integer('recipient_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  content: text('content').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  isReported: boolean('is_reported').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id').references(() => users.id, { onDelete: 'set null' }),
  targetType: text('target_type').notNull(), // article | comment | user | message
  targetId: integer('target_id').notNull(),
  reason: text('reason').notNull(),
  details: text('details').default(''),
  status: text('status').notNull().default('open'), // open | reviewed | resolved | dismissed
  aiFlagNote: text('ai_flag_note').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const articleViews = pgTable('article_views', {
  id: serial('id').primaryKey(),
  articleId: integer('article_id')
    .references(() => articles.id, { onDelete: 'cascade' })
    .notNull(),
  viewerKey: text('viewer_key').default('guest'),
  source: text('source').default('direct'),
  viewedAt: timestamp('viewed_at').defaultNow().notNull(),
});

export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  authorId: integer('author_id').references(() => users.id, { onDelete: 'cascade' }),
  frequency: text('frequency').notNull().default('weekly'),
  status: text('status').notNull().default('subscribed'), // subscribed | unsubscribed
  verificationToken: text('verification_token').default(''),
  isVerified: boolean('is_verified').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorId: integer('actor_id'),
  actorEmail: text('actor_email').default('system'),
  action: text('action').notNull(),
  targetType: text('target_type').default(''),
  targetId: text('target_id').default(''),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiUsageLogs = pgTable('ai_usage_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id'),
  feature: text('feature').notNull(),
  model: text('model').notNull(),
  status: text('status').notNull(), // success | error | rate_limited
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passwordResets = pgTable('password_resets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const searchHistory = pgTable('search_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  query: text('query').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  articles: many(articles),
  comments: many(comments),
  bookmarks: many(bookmarks),
  collections: many(collections),
}));

export const articlesRelations = relations(articles, ({ one, many }) => ({
  author: one(users, {
    fields: [articles.authorId],
    references: [users.id],
  }),
  articleCategories: many(articleCategories),
  articleTags: many(articleTags),
  comments: many(comments),
  feedback: many(articleFeedback),
  likes: many(likes),
  revisions: many(articleRevisions),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  articleCategories: many(articleCategories),
}));

export const articleCategoriesRelations = relations(articleCategories, ({ one }) => ({
  article: one(articles, {
    fields: [articleCategories.articleId],
    references: [articles.id],
  }),
  category: one(categories, {
    fields: [articleCategories.categoryId],
    references: [categories.id],
  }),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  articleTags: many(articleTags),
}));

export const articleTagsRelations = relations(articleTags, ({ one }) => ({
  article: one(articles, {
    fields: [articleTags.articleId],
    references: [articles.id],
  }),
  tag: one(tags, {
    fields: [articleTags.tagId],
    references: [tags.id],
  }),
}));

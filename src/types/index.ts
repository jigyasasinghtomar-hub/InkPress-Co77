export interface SocialLinks {
  website?: string;
  twitter?: string;
  github?: string;
  linkedin?: string;
}

export interface PublicUser {
  id: number;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl?: string;
  socialLinks?: SocialLinks;
  role: 'reader' | 'author' | 'moderator' | 'admin' | string;
  isVerifiedAuthor: boolean;
  status: string;
  createdAt: string;
  articleCount?: number;
  followerCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
}

export interface SelfUser extends PublicUser {
  email: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  privacySettings?: {
    showReadingHistory?: boolean;
    allowMessages?: boolean;
    profilePublic?: boolean;
  };
  notificationPrefs?: {
    comments?: boolean;
    followers?: boolean;
    newsletter?: boolean;
    newPosts?: boolean;
  };
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  imageUrl?: string;
  articleCount?: number;
  isFollowing?: boolean;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  articleCount?: number;
}

export interface ArticleReference {
  title: string;
  url?: string;
  note?: string;
}

export interface Article {
  id: number;
  authorId: number;
  title: string;
  subtitle: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: string;
  coverAlt: string;
  coverCaption: string;
  mediaType: 'article' | 'audio' | 'video';
  mediaUrl: string;
  status: 'draft' | 'scheduled' | 'published' | 'private' | 'unlisted' | 'archived';
  visibility: 'public' | 'private' | 'unlisted';
  isFeatured: boolean;
  isEditorsPick: boolean;
  seriesName: string;
  seriesOrder: number | null;
  license: string;
  referencesList: ArticleReference[];
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  wordCount: number;
  readingTimeMinutes: number;
  viewsCount: number;
  clapsCount: number;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: PublicUser | null;
  categories: Category[];
  tags: Tag[];
  likesCount: number;
  commentsCount: number;
  isBookmarked: boolean;
  viewerReactions: string[];
  trendingScore?: number;
}

export interface CommentItem {
  id: number;
  articleId: number;
  userId: number;
  parentId: number | null;
  content: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  author: PublicUser | null;
}

export interface Collection {
  id: number;
  userId: number;
  title: string;
  slug: string;
  description: string;
  isPublic: boolean;
  createdAt: string;
  curator?: PublicUser | null;
  articles: Article[];
}

export interface NotificationItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: string;
}

export interface MessageItem {
  id: number;
  senderId: number;
  recipientId: number;
  content: string;
  isRead: boolean;
  isReported: boolean;
  createdAt: string;
  sender: PublicUser | null;
  recipient: PublicUser | null;
}

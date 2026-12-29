import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteSettings, users } from '../db/schema.ts';
import { adminAuth } from './firebase-admin.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_SECRET_SETTINGS_KEY = 'auth_session_secret';
export const SESSION_COOKIE_NAME = 'inkpress_session';
let cachedDbSessionSecret: string | null = null;
let sessionSecretPromise: Promise<string> | null = null;

async function getSessionSecret(): Promise<string> {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (cachedDbSessionSecret) {
    return cachedDbSessionSecret;
  }
  if (!sessionSecretPromise) {
    sessionSecretPromise = (async () => {
      try {
        const [existing] = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, SESSION_SECRET_SETTINGS_KEY))
          .limit(1);
        const existingSecret = (existing?.value as { secret?: string } | undefined)?.secret;
        if (typeof existingSecret === 'string' && existingSecret.length >= 32) {
          cachedDbSessionSecret = existingSecret;
          return existingSecret;
        }

        const generated = crypto.randomBytes(32).toString('hex');
        await db
          .insert(siteSettings)
          .values({ key: SESSION_SECRET_SETTINGS_KEY, value: { secret: generated } })
          .onConflictDoNothing({ target: siteSettings.key });

        const [stored] = await db
          .select({ value: siteSettings.value })
          .from(siteSettings)
          .where(eq(siteSettings.key, SESSION_SECRET_SETTINGS_KEY))
          .limit(1);
        const storedSecret = (stored?.value as { secret?: string } | undefined)?.secret;
        if (typeof storedSecret === 'string' && storedSecret.length >= 32) {
          cachedDbSessionSecret = storedSecret;
          return storedSecret;
        }
        cachedDbSessionSecret = generated;
        return generated;
      } catch (err) {
        console.error('Failed to load persisted session secret, using in-memory fallback:', err);
        return EPHEMERAL_SECRET;
      } finally {
        sessionSecretPromise = null;
      }
    })();
  }
  return sessionSecretPromise;
}

function isHttpsRequest(req: Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    path: '/',
  });
}

function parseCookieToken(cookieHeader?: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  userId: number;
  uid: string;
  email: string;
  role: string;
  exp: number;
}

export async function signSessionToken(payload: Omit<SessionPayload, 'exp'>): Promise<string> {
  const secret = await getSessionSecret();
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const data = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  return `ink.${data}.${sig}`;
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  if (!token.startsWith('ink.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, data, sig] = parts;
  const secret = await getSessionSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  authUser?: DbUser;
}

const INITIAL_ADMIN_EMAIL = 'jigyasasinghtomar@gmail.com';

async function syncFirebaseUserToDb(
  uid: string,
  email: string,
  name?: string,
  picture?: string,
  emailVerified?: boolean,
): Promise<DbUser> {
  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing[0]) {
    return existing[0];
  }

  const byEmail = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  if (byEmail[0]) {
    const [updated] = await db
      .update(users)
      .set({
        uid,
        avatarUrl: byEmail[0].avatarUrl || picture || '',
        emailVerified: byEmail[0].emailVerified || Boolean(emailVerified),
        updatedAt: new Date(),
      })
      .where(eq(users.id, byEmail[0].id))
      .returning();
    return updated;
  }

  const baseUsername = (email.split('@')[0] || 'writer')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20) || 'writer';
  const uniqueSuffix = crypto.randomBytes(2).toString('hex');
  const candidateUsername = `${baseUsername}_${uniqueSuffix}`;
  const isInitialAdmin = email.toLowerCase() === INITIAL_ADMIN_EMAIL;

  const [created] = await db
    .insert(users)
    .values({
      uid,
      email: email.toLowerCase(),
      username: candidateUsername,
      displayName: name || baseUsername,
      avatarUrl: picture || '',
      role: isInitialAdmin ? 'admin' : 'author',
      emailVerified: Boolean(emailVerified),
      isVerifiedAuthor: isInitialAdmin,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: email.toLowerCase(), updatedAt: new Date() },
    })
    .returning();

  return created;
}

export async function resolveOptionalUser(req: AuthRequest): Promise<DbUser | undefined> {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
  const token = bearerToken || parseCookieToken(req.headers.cookie);
  if (!token) return undefined;

  if (token.startsWith('ink.')) {
    const payload = await verifySessionToken(token);
    if (!payload) return undefined;
    const rows = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
    const user = rows[0];
    if (!user || user.status === 'banned' || user.status === 'suspended' || user.status === 'deactivated') {
      return undefined;
    }
    req.authUser = user;
    return user;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || `${decoded.uid}@users.inkpress.co`;
    const user = await syncFirebaseUserToDb(
      decoded.uid,
      email,
      decoded.name,
      decoded.picture,
      decoded.email_verified,
    );
    if (user.status === 'banned' || user.status === 'suspended' || user.status === 'deactivated') {
      return undefined;
    }
    req.authUser = user;
    return user;
  } catch {
    return undefined;
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  await resolveOptionalUser(req);
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await resolveOptionalUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }
  next();
};

export const requireRoles = (allowedRoles: string[]) => {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = await resolveOptionalUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
};

export function sanitizePublicUser(user: DbUser) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl,
    socialLinks: user.socialLinks,
    role: user.role,
    isVerifiedAuthor: user.isVerifiedAuthor,
    status: user.status,
    createdAt: user.createdAt,
  };
}

export function sanitizeSelfUser(user: DbUser) {
  return {
    ...sanitizePublicUser(user),
    email: user.email,
    emailVerified: user.emailVerified,
    twoFactorEnabled: user.twoFactorEnabled,
    privacySettings: user.privacySettings,
    notificationPrefs: user.notificationPrefs,
  };
}

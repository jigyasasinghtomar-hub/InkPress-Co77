import * as webpush from 'web-push';
import { eq, inArray, ne, and } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { notifications, pushSubscriptions, siteSettings, users } from '../../db/schema.ts';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

const VAPID_SETTINGS_KEY = 'web_push_vapid';
let cachedVapid: VapidKeys | null = null;
let configuredKey = '';

const BASE64URL_RE = /^[A-Za-z0-9\-_]+$/;

function isValidVapidKeyPair(publicKey?: string | null, privateKey?: string | null): boolean {
  if (!publicKey || !privateKey) return false;
  if (!BASE64URL_RE.test(publicKey) || !BASE64URL_RE.test(privateKey)) return false;
  try {
    return (
      Buffer.from(publicKey, 'base64url').length === 65 &&
      Buffer.from(privateKey, 'base64url').length === 32
    );
  } catch {
    return false;
  }
}

function getDefaultSubject() {
  const configured = process.env.VAPID_SUBJECT?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'mailto:' || parsed.protocol === 'https:') {
        return configured;
      }
    } catch {
      // Fall through to default subject when env value is a placeholder or malformed
    }
  }
  return 'mailto:noreply@inkpress-co.ai.studio';
}

export async function getVapidConfig(): Promise<VapidKeys> {
  const envPublic = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPrivate = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = getDefaultSubject();

  // Only honor env VAPID keys when they are genuinely valid 65-byte / 32-byte base64url keys
  if (isValidVapidKeyPair(envPublic, envPrivate)) {
    const keys = { publicKey: envPublic!, privateKey: envPrivate!, subject };
    ensureConfigured(keys);
    return keys;
  }

  if (cachedVapid && isValidVapidKeyPair(cachedVapid.publicKey, cachedVapid.privateKey)) {
    const keys = { ...cachedVapid, subject };
    ensureConfigured(keys);
    return keys;
  }

  const [existing] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, VAPID_SETTINGS_KEY))
    .limit(1);

  const val = existing?.value as Partial<VapidKeys> | undefined;
  if (val && isValidVapidKeyPair(val.publicKey, val.privateKey)) {
    cachedVapid = {
      publicKey: val.publicKey!,
      privateKey: val.privateKey!,
      subject,
    };
    ensureConfigured(cachedVapid);
    return cachedVapid;
  }

  const generated = webpush.generateVAPIDKeys();
  const createdKeys: VapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject,
  };

  if (existing) {
    await db
      .update(siteSettings)
      .set({
        value: { publicKey: createdKeys.publicKey, privateKey: createdKeys.privateKey },
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.key, VAPID_SETTINGS_KEY));
  } else {
    await db
      .insert(siteSettings)
      .values({
        key: VAPID_SETTINGS_KEY,
        value: { publicKey: createdKeys.publicKey, privateKey: createdKeys.privateKey },
      })
      .onConflictDoNothing({ target: siteSettings.key });
  }

  // Re-read in case two cold starts raced
  const [stored] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, VAPID_SETTINGS_KEY))
    .limit(1);
  const finalVal = stored?.value as Partial<VapidKeys> | undefined;

  cachedVapid =
    finalVal && isValidVapidKeyPair(finalVal.publicKey, finalVal.privateKey)
      ? { publicKey: finalVal.publicKey!, privateKey: finalVal.privateKey!, subject }
      : createdKeys;

  ensureConfigured(cachedVapid);
  return cachedVapid;
}

function ensureConfigured(keys: VapidKeys) {
  const fingerprint = `${keys.subject}:${keys.publicKey}`;
  if (configuredKey === fingerprint) return;
  webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
  configuredKey = fingerprint;
}

export async function getVapidPublicKey(): Promise<string> {
  const keys = await getVapidConfig();
  return keys.publicKey;
}

export function isValidPushEndpoint(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.startsWith('[')
    ) {
      return false;
    }
    return raw.length <= 2048;
  } catch {
    return false;
  }
}

export async function sendPushToUsers(userIds: number[], payload: PushPayload): Promise<{ sent: number; failed: number }> {
  const uniqueIds = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (uniqueIds.length === 0) return { sent: 0, failed: 0 };

  await getVapidConfig();

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(inArray(pushSubscriptions.userId, uniqueIds));

  if (subs.length === 0) return { sent: 0, failed: 0 };

  const bodyStr = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    tag: payload.tag || 'inkpress-notification',
    icon: payload.icon || '/favicon.ico',
    badge: payload.badge || '/favicon.ico',
  });

  let sent = 0;
  let failed = 0;
  const staleIds: number[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyStr,
          { TTL: 60 * 60 * 24 },
        );
        sent += 1;
      } catch (err: any) {
        failed += 1;
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(sub.id);
        } else {
          console.error('Web Push delivery error:', statusCode || err?.message || err);
        }
      }
    }),
  );

  if (staleIds.length > 0) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, staleIds));
  }

  return { sent, failed };
}

export async function notifyUsersOfNewArticle(input: {
  articleId: number;
  slug: string;
  title: string;
  subtitle?: string | null;
  authorId: number;
  authorName: string;
}): Promise<void> {
  try {
    const activeMembers = await db
      .select({
        id: users.id,
        notificationPrefs: users.notificationPrefs,
      })
      .from(users)
      .where(and(eq(users.status, 'active'), ne(users.id, input.authorId)));

    const recipients = activeMembers.filter((u) => u.notificationPrefs?.newPosts !== false);
    if (recipients.length === 0) return;

    const recipientIds = recipients.map((r) => r.id);
    const notifTitle = `${input.authorName} published a new article`;
    const notifBody = input.title;
    const link = `/blog/${encodeURIComponent(input.slug)}`;

    // Persist in-app notifications in one batch
    await db.insert(notifications).values(
      recipientIds.map((userId) => ({
        userId,
        actorId: input.authorId,
        type: 'new_article',
        title: notifTitle,
        body: notifBody,
        link,
      })),
    );

    // Fire Web Push to all opted-in recipients' phones and laptops
    const pushBody = input.subtitle?.trim()
      ? `${input.title} — ${input.subtitle.trim().slice(0, 100)}`
      : input.title;

    await sendPushToUsers(recipientIds, {
      title: `New on InkPress&Co: ${input.authorName}`,
      body: pushBody,
      url: link,
      tag: `notif-post-${input.slug}`,
    });
  } catch (err) {
    console.error('New article notification fan-out failed:', err);
  }
}

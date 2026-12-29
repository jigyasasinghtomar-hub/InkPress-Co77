import crypto from 'node:crypto';
import { Router } from 'express';
import { and, count, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { auditLogs, notifications, passwordResets, users } from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import {
  AuthRequest,
  clearSessionCookie,
  hashPassword,
  optionalAuth,
  requireAuth,
  sanitizePublicUser,
  sanitizeSelfUser,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../../lib/auth.ts';
import { sanitizeUrl, slugify, validatePasswordStrength } from '../../utils/editorial.ts';

const router = Router();

router.post('/register', async (req, res) => {
  try {
    await ensureSeeded();
    const { email, password, displayName, username } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(displayName || '').trim();
    const rawUsername = String(username || cleanEmail.split('@')[0] || '').trim();
    const cleanUsername = slugify(rawUsername).replace(/-/g, '').slice(0, 28) || 'writer';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    }
    const pwCheck = validatePasswordStrength(String(password || ''));
    if (!pwCheck.valid) {
      return res.status(400).json({ error: pwCheck.message });
    }

    const existingEmail = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existingEmail[0]) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let finalUsername = cleanUsername;
    const existingUsername = await db.select().from(users).where(eq(users.username, finalUsername)).limit(1);
    if (existingUsername[0]) {
      finalUsername = `${cleanUsername}${crypto.randomBytes(2).toString('hex')}`;
    }

    const isInitialAdmin = cleanEmail === 'jigyasasinghtomar@gmail.com';
    const uid = `local:${crypto.randomUUID()}`;
    const passwordHash = hashPassword(String(password));

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        username: finalUsername,
        passwordHash,
        displayName: cleanName.slice(0, 80),
        role: isInitialAdmin ? 'admin' : 'author',
        emailVerified: false,
        isVerifiedAuthor: isInitialAdmin,
      })
      .returning();

    await db.insert(notifications).values({
      userId: created.id,
      type: 'welcome',
      title: 'Welcome to InkPress&Co',
      body: 'Your free author account is active. Start drafting your first essay or explore community collections.',
      link: '/write',
    });

    const token = await signSessionToken({
      userId: created.id,
      uid: created.uid,
      email: created.email,
      role: created.role,
    });

    setSessionCookie(req, res, token);

    return res.status(201).json({
      token,
      user: sanitizeSelfUser(created),
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    await ensureSeeded();
    const { email, password } = req.body ?? {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!cleanEmail || !rawPassword) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(rawPassword, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.status === 'banned' || user.status === 'suspended') {
      return res.status(403).json({ error: `Account is currently ${user.status}. Contact moderation for assistance.` });
    }

    if (user.status === 'deactivated') {
      await db.update(users).set({ status: 'active', updatedAt: new Date() }).where(eq(users.id, user.id));
      user.status = 'active';
    }

    const token = await signSessionToken({
      userId: user.id,
      uid: user.uid,
      email: user.email,
      role: user.role,
    });

    setSessionCookie(req, res, token);

    return res.json({
      token,
      user: sanitizeSelfUser(user),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

router.post('/logout', (req, res) => {
  clearSessionCookie(req, res);
  return res.json({ message: 'Signed out.' });
});

router.post('/google', requireAuth, async (req: AuthRequest, res) => {
  return res.json({ user: sanitizeSelfUser(req.authUser!) });
});

router.get('/me', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [{ value: adminCount }] = await db
      .select({ value: count() })
      .from(users)
      .where(eq(users.role, 'admin'));

    if (!req.authUser) {
      return res.json({
        user: null,
        unreadNotifications: 0,
        hasAdminAccount: Number(adminCount) > 0,
      });
    }

    const unreadRows = await db
      .select({ value: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, req.authUser.id), eq(notifications.isRead, false)));

    return res.json({
      user: sanitizeSelfUser(req.authUser),
      unreadNotifications: Number(unreadRows[0]?.value ?? 0),
      hasAdminAccount: Number(adminCount) > 0,
    });
  } catch (err) {
    console.error('Auth me error:', err);
    return res.status(500).json({ error: 'Unable to inspect session.' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return res.status(400).json({ error: 'Please enter your email address.' });
    }
    const rows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    const user = rows[0];
    if (!user) {
      return res.json({
        message: 'If an account matches that email, a password reset token has been generated.',
        emailDeliveryConfigured: false,
      });
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 30);
    await db.insert(passwordResets).values({
      userId: user.id,
      token: resetToken,
      expiresAt,
    });

    return res.json({
      message: 'Password reset token generated. Note: Configure an SMTP provider in server environment variables to dispatch automated reset emails.',
      emailDeliveryConfigured: Boolean(process.env.SMTP_HOST),
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Failed to process password reset request.' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const token = String(req.body?.token || '').trim();
    const newPassword = String(req.body?.password || '');
    if (!token) {
      return res.status(400).json({ error: 'Reset token is required.' });
    }
    const pwCheck = validatePasswordStrength(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({ error: pwCheck.message });
    }

    const rows = await db.select().from(passwordResets).where(eq(passwordResets.token, token)).limit(1);
    const resetRecord = rows[0];
    if (!resetRecord || resetRecord.used || resetRecord.expiresAt < new Date()) {
      return res.status(400).json({ error: 'Reset token is invalid or expired.' });
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, resetRecord.userId));
    await db.update(passwordResets).set({ used: true }).where(eq(passwordResets.id, resetRecord.id));

    return res.json({ message: 'Your password has been updated. You may now sign in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Unable to reset password.' });
  }
});

router.post('/verify-email', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [updated] = await db
      .update(users)
      .set({ emailVerified: true, updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id))
      .returning();
    return res.json({ user: sanitizeSelfUser(updated), message: 'Email verification status confirmed.' });
  } catch (err) {
    console.error('Verify email error:', err);
    return res.status(500).json({ error: 'Unable to verify email.' });
  }
});

router.post('/claim-admin', requireAuth, async (req: AuthRequest, res) => {
  try {
    const passcode = String(req.body?.passcode || '');
    const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (configuredPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(configuredPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ error: 'Invalid administrator passcode.' });
      }
    } else {
      const [{ value: adminCount }] = await db
        .select({ value: count() })
        .from(users)
        .where(eq(users.role, 'admin'));
      if (Number(adminCount) > 0 && req.authUser!.role !== 'admin') {
        return res.status(403).json({ error: 'An administrator has already claimed access.' });
      }
    }

    const [updated] = await db
      .update(users)
      .set({ role: 'admin', isVerifiedAuthor: true, updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id))
      .returning();

    await db.insert(auditLogs).values({
      actorId: updated.id,
      actorEmail: updated.email,
      action: 'admin_access_claimed',
      targetType: 'user',
      targetId: String(updated.id),
    });

    const token = await signSessionToken({
      userId: updated.id,
      uid: updated.uid,
      email: updated.email,
      role: updated.role,
    });

    setSessionCookie(req, res, token);

    return res.json({ user: sanitizeSelfUser(updated), token });
  } catch (err) {
    console.error('Claim admin error:', err);
    return res.status(500).json({ error: 'Unable to claim admin access.' });
  }
});

// Profile & Account Settings endpoints
router.patch('/settings/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { displayName, username, bio, avatarUrl, coverUrl, socialLinks } = req.body ?? {};
    const me = req.authUser!;

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (typeof displayName === 'string' && displayName.trim().length >= 2) {
      updates.displayName = displayName.trim().slice(0, 80);
    }
    if (typeof username === 'string' && username.trim().length >= 3) {
      const cleanU = slugify(username).replace(/-/g, '').slice(0, 28);
      if (cleanU && cleanU !== me.username) {
        const clash = await db.select().from(users).where(eq(users.username, cleanU)).limit(1);
        if (clash[0]) {
          return res.status(409).json({ error: 'That username is already taken.' });
        }
        updates.username = cleanU;
      }
    }
    if (typeof bio === 'string') {
      updates.bio = bio.trim().slice(0, 500);
    }
    if (typeof avatarUrl === 'string') {
      updates.avatarUrl = avatarUrl ? sanitizeUrl(avatarUrl) || '' : '';
    }
    if (typeof coverUrl === 'string') {
      updates.coverUrl = coverUrl ? sanitizeUrl(coverUrl) || '' : '';
    }
    if (socialLinks && typeof socialLinks === 'object') {
      updates.socialLinks = {
        website: sanitizeUrl(String(socialLinks.website || '')) || undefined,
        twitter: String(socialLinks.twitter || '').slice(0, 60) || undefined,
        github: String(socialLinks.github || '').slice(0, 60) || undefined,
        linkedin: sanitizeUrl(String(socialLinks.linkedin || '')) || undefined,
      };
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, me.id)).returning();
    return res.json({ user: sanitizeSelfUser(updated) });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Unable to update profile.' });
  }
});

router.patch('/settings/privacy', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { showReadingHistory, allowMessages, profilePublic, notificationPrefs } = req.body ?? {};
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (
      typeof showReadingHistory === 'boolean' ||
      typeof allowMessages === 'boolean' ||
      typeof profilePublic === 'boolean'
    ) {
      updates.privacySettings = {
        showReadingHistory: showReadingHistory ?? me.privacySettings?.showReadingHistory ?? true,
        allowMessages: allowMessages ?? me.privacySettings?.allowMessages ?? true,
        profilePublic: profilePublic ?? me.privacySettings?.profilePublic ?? true,
      };
    }
    if (notificationPrefs && typeof notificationPrefs === 'object') {
      updates.notificationPrefs = {
        comments: Boolean(notificationPrefs.comments ?? me.notificationPrefs?.comments ?? true),
        followers: Boolean(notificationPrefs.followers ?? me.notificationPrefs?.followers ?? true),
        newsletter: Boolean(notificationPrefs.newsletter ?? me.notificationPrefs?.newsletter ?? true),
        newPosts: Boolean(notificationPrefs.newPosts ?? me.notificationPrefs?.newPosts ?? true),
      };
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, me.id)).returning();
    return res.json({ user: sanitizeSelfUser(updated) });
  } catch (err) {
    console.error('Privacy update error:', err);
    return res.status(500).json({ error: 'Unable to update privacy preferences.' });
  }
});

router.patch('/settings/security', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    const { currentPassword, newPassword, twoFactorEnabled } = req.body ?? {};
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };

    if (typeof twoFactorEnabled === 'boolean') {
      updates.twoFactorEnabled = twoFactorEnabled;
    }

    if (newPassword) {
      if (me.passwordHash) {
        if (!currentPassword || !verifyPassword(String(currentPassword), me.passwordHash)) {
          return res.status(401).json({ error: 'Current password is incorrect.' });
        }
      }
      const pwCheck = validatePasswordStrength(String(newPassword));
      if (!pwCheck.valid) {
        return res.status(400).json({ error: pwCheck.message });
      }
      updates.passwordHash = hashPassword(String(newPassword));
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, me.id)).returning();
    return res.json({ user: sanitizeSelfUser(updated) });
  } catch (err) {
    console.error('Security update error:', err);
    return res.status(500).json({ error: 'Unable to update security settings.' });
  }
});

router.get('/settings/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const me = req.authUser!;
    return res.json({
      exportedAt: new Date().toISOString(),
      account: sanitizeSelfUser(me),
      publicProfile: sanitizePublicUser(me),
    });
  } catch (err) {
    console.error('Export error:', err);
    return res.status(500).json({ error: 'Unable to export account data.' });
  }
});

router.post('/settings/deactivate', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(users)
      .set({ status: 'deactivated', updatedAt: new Date() })
      .where(eq(users.id, req.authUser!.id));
    clearSessionCookie(req, res);
    return res.json({ message: 'Account deactivated. Sign in again anytime to reactivate.' });
  } catch (err) {
    console.error('Deactivate error:', err);
    return res.status(500).json({ error: 'Unable to deactivate account.' });
  }
});

router.delete('/settings/account', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db.delete(users).where(eq(users.id, req.authUser!.id));
    clearSessionCookie(req, res);
    return res.json({ message: 'Account permanently deleted.' });
  } catch (err) {
    console.error('Delete account error:', err);
    return res.status(500).json({ error: 'Unable to delete account.' });
  }
});

export default router;

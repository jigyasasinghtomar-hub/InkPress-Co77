import express, { Router } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { mediaUploads } from '../../db/schema.ts';
import { AuthRequest, requireAuth } from '../../lib/auth.ts';

const router = Router();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB decoded

function detectImageMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return 'image/gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

// Allow up to 6MB JSON payload on this upload endpoint only (covers base64 overhead of 4MB image)
router.post('/image', express.json({ limit: '6mb' }), requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl);
    if (!match) {
      return res.status(400).json({ error: 'Please select a valid image file (JPEG, PNG, WebP, or GIF).' });
    }

    const declaredMime = match[1].toLowerCase();
    const base64Payload = match[2];
    const buffer = Buffer.from(base64Payload, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      return res.status(400).json({ error: 'Image must be smaller than 4 MB.' });
    }

    const sniffedMime = detectImageMime(buffer);
    if (!sniffedMime || !ALLOWED_MIME_TYPES.has(sniffedMime)) {
      return res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, WebP, or GIF.' });
    }

    // Store normalized base64 and sniffed MIME type (never trust client-declared MIME type)
    const normalizedBase64 = buffer.toString('base64');
    const [created] = await db
      .insert(mediaUploads)
      .values({
        userId: req.authUser!.id,
        mimeType: sniffedMime || declaredMime,
        dataBase64: normalizedBase64,
        sizeBytes: buffer.length,
      })
      .returning({ id: mediaUploads.id, mimeType: mediaUploads.mimeType, sizeBytes: mediaUploads.sizeBytes });

    return res.status(201).json({
      id: created.id,
      url: `/api/uploads/image/${created.id}`,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
    });
  } catch (err) {
    console.error('Image upload error:', err);
    return res.status(500).json({ error: 'Unable to upload image right now.' });
  }
});

router.get('/image/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).type('text/plain').send('Invalid image ID.');
    }

    const [row] = await db
      .select({ mimeType: mediaUploads.mimeType, dataBase64: mediaUploads.dataBase64 })
      .from(mediaUploads)
      .where(eq(mediaUploads.id, id))
      .limit(1);

    if (!row || !ALLOWED_MIME_TYPES.has(row.mimeType)) {
      return res.status(404).type('text/plain').send('Image not found.');
    }

    const buffer = Buffer.from(row.dataBase64, 'base64');
    res.setHeader('Content-Type', row.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(buffer);
  } catch (err) {
    console.error('Serve uploaded image error:', err);
    return res.status(500).type('text/plain').send('Unable to load image.');
  }
});

router.delete('/image/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid image ID.' });
    }
    const [existing] = await db
      .select({ id: mediaUploads.id, userId: mediaUploads.userId })
      .from(mediaUploads)
      .where(eq(mediaUploads.id, id))
      .limit(1);

    if (!existing) return res.status(404).json({ error: 'Image not found.' });
    if (existing.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Permission denied.' });
    }

    await db.delete(mediaUploads).where(eq(mediaUploads.id, id));
    return res.json({ deleted: true });
  } catch (err) {
    console.error('Delete uploaded image error:', err);
    return res.status(500).json({ error: 'Unable to delete image.' });
  }
});

export default router;

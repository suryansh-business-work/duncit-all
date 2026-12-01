import { Router, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { logs } from '@observability/log';
import { openPrivateFile, vpsFilePath } from '@modules/platform/upload/vpsMediaStore';

/**
 * The two files this server itself hands out of the VPS store (everything
 * public is nginx's, straight off disk):
 *
 *   GET /upload/private/:name?token=…  a PRIVATE file, to whoever holds a signed link
 *   GET /upload/jpeg/:name             a PUBLIC picture as a JPEG, which is all
 *                                      Instagram's publishing API takes
 */

const NO_STORE = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

/** Converting costs memory by the pixel, so a picture past either is left alone. */
const MAX_JPEG_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_JPEG_PIXELS = 60_000_000;
/** A stored name is a UUID, a dash, then the uploaded name (diskStore.safeStoredName). */
const STORED_PREFIX = 37;
const PICTURE = /\.(png|webp|avif|gif|bmp|jpe?g)$/i;

/** The same answer for missing, forged and expired: telling them apart helps only someone guessing. */
const notFound = (res: Response) => res.set(NO_STORE).status(404).type('text/plain').send('Not found\n');

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

async function sendJpeg(name: string, res: Response): Promise<void> {
  const file = PICTURE.test(name) && !name.startsWith('.') ? vpsFilePath(name) : null;
  const stat = file ? await fs.promises.stat(file).catch(() => null) : null;
  if (!file || !stat?.isFile() || stat.size > MAX_JPEG_SOURCE_BYTES) {
    notFound(res);
    return;
  }
  const jpeg = await sharp(file, { limitInputPixels: MAX_JPEG_PIXELS })
    .rotate()
    // A transparent picture has no background of its own, and JPEG has no transparency.
    .flatten({ background: { r: 255, g: 255, b: 255 } })
    .jpeg({ quality: 92 })
    .toBuffer();
  // The stored name carries a random UUID, so a given address is always the same picture.
  res
    .set({ 'Cache-Control': 'public, max-age=2592000, immutable', 'X-Content-Type-Options': 'nosniff', 'Access-Control-Allow-Origin': '*' })
    .type('image/jpeg')
    .send(jpeg);
}

export function buildUploadFilesRouter(): Router {
  const router = Router();

  router.get('/private/:name', (req, res) => {
    const name = text(req.params.name);
    const file = openPrivateFile(name, text(req.query.token));
    if (!file || !fs.existsSync(file)) {
      notFound(res);
      return;
    }
    // Inline under its real type with nosniff: what is kept here was checked to be
    // media or a document, never a page or a script.
    res.set({ ...NO_STORE, 'Cross-Origin-Resource-Policy': 'cross-origin' });
    // The name as it was uploaded: what follows the stored name's UUID.
    if (req.query.download === '1') res.attachment(name.slice(STORED_PREFIX));
    res
      .sendFile(path.basename(file), { root: path.dirname(file), cacheControl: false, dotfiles: 'deny' }, (error) => {
        // Most often a client that hung up part-way; headers are already out by then.
        if (error) logs.server.warn('upload', 'privateFile', { error });
        if (error && !res.headersSent) notFound(res);
      });
  });

  router.get('/jpeg/:name', (req, res) => {
    sendJpeg(text(req.params.name), res).catch((error: unknown) => {
      logs.server.warn('upload', 'jpeg', { error });
      if (!res.headersSent) notFound(res);
    });
  });

  return router;
}

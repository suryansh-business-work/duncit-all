import sharp, { type Metadata } from 'sharp';

/**
 * A downloaded picture made ready for an AI client's vision model: the size
 * the person asked for, never enlarged, aspect ratio and orientation kept.
 *
 * Creatives are mostly words on colour, so the encode is chosen for that:
 * JPEG with full-resolution colour (4:4:4 — no chroma subsampling to blur red
 * text on blue), converted to sRGB through the file's own colour profile so
 * the colours look as they do on the feed, and PNG when the picture has
 * transparency. A result over the per-image cap is re-encoded a little lower,
 * then a little smaller, until it fits.
 */

export const MEDIA_RESOLUTIONS = ['thumbnail', 'standard', 'original'] as const;
export type MediaResolution = (typeof MEDIA_RESOLUTIONS)[number];

interface Profile {
  /** The longest edge, in pixels. */
  maxEdge: number;
  quality: number;
}

/**
 * `standard` is 1568 px on the long edge: what Claude's vision reads without
 * scaling, and well above a 1080 × 1350 feed post, so small type stays legible.
 * `original` keeps the network's own size up to a sanity cap.
 */
export const RESOLUTION_PROFILES: Record<MediaResolution, Profile> = {
  thumbnail: { maxEdge: 512, quality: 80 },
  standard: { maxEdge: 1568, quality: 85 },
  original: { maxEdge: 4096, quality: 92 },
};

/** Under the 5 MB a single image may be in Claude's API once base64-encoded (4/3 larger). */
export const MAX_ENCODED_IMAGE_BYTES = Math.floor(3.5 * 1024 * 1024);

const READABLE_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif']);
const MIN_QUALITY = 60;
const SHRINK = 0.8;
/** Three quality steps, then up to seven 20% shrinks — enough to bring even a 4096 px original under the cap. */
const MAX_ATTEMPTS = 10;
/** EXIF orientations 5–8 turn the picture a quarter, so width and height swap. */
const QUARTER_TURN = 5;

export class MediaImageError extends Error {
  constructor(
    readonly code: 'UNSUPPORTED_MEDIA_TYPE' | 'MEDIA_TOO_LARGE',
    message: string
  ) {
    super(message);
    this.name = 'MediaImageError';
  }
}

export interface EncodedImage {
  data: Buffer;
  mimeType: 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  source_width: number;
  source_height: number;
}

async function readMetadata(input: Buffer): Promise<Metadata> {
  try {
    return await sharp(input).metadata();
  } catch {
    throw new MediaImageError('UNSUPPORTED_MEDIA_TYPE', 'The file is not a picture that can be read.');
  }
}

function render(input: Buffer, maxEdge: number, quality: number, transparent: boolean) {
  const resized = sharp(input, { failOn: 'error' })
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb');
  const encoded = transparent ? resized.png({ compressionLevel: 9 }) : resized.jpeg({ quality, chromaSubsampling: '4:4:4' });
  return encoded.toBuffer({ resolveWithObject: true });
}

/** The picture at `resolution`, within MAX_ENCODED_IMAGE_BYTES. */
export async function encodeImage(input: Buffer, resolution: MediaResolution, maxBytes = MAX_ENCODED_IMAGE_BYTES): Promise<EncodedImage> {
  const meta = await readMetadata(input);
  if (!meta.format || !READABLE_FORMATS.has(meta.format)) {
    throw new MediaImageError('UNSUPPORTED_MEDIA_TYPE', `Pictures are read as JPEG, PNG, WebP or GIF; this one is ${meta.format ?? 'unknown'}.`);
  }
  const turned = (meta.orientation ?? 1) >= QUARTER_TURN;
  const source_width = (turned ? meta.height : meta.width) ?? 0;
  const source_height = (turned ? meta.width : meta.height) ?? 0;
  const transparent = Boolean(meta.hasAlpha);
  let { maxEdge, quality } = RESOLUTION_PROFILES[resolution];
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const { data, info } = await render(input, maxEdge, quality, transparent);
    if (data.length <= maxBytes) {
      return { data, mimeType: transparent ? 'image/png' : 'image/jpeg', width: info.width, height: info.height, source_width, source_height };
    }
    // Quality first (cheap and invisible at the start), then pixels.
    if (!transparent && quality - 10 >= MIN_QUALITY) quality -= 10;
    else maxEdge = Math.round(Math.min(maxEdge, Math.max(info.width, info.height)) * SHRINK);
  }
  throw new MediaImageError('MEDIA_TOO_LARGE', 'The picture could not be made small enough to send.');
}

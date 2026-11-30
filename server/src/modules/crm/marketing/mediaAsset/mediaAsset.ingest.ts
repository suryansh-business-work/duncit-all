import sharp, { type Metadata } from 'sharp';
import { isUploadedPhotoUrl } from '@utils/url';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { mediaRoot } from '@modules/platform/upload/mediaFolders';
import { fetchImage } from '../podPromo/banner/banner.images';
import { badField } from './mediaAsset.errors';
import { downloadPublicImage, httpsUrl } from './mediaAsset.download';
import { MEDIA_FORMATS, MEDIA_LIMITS, type MediaAssetKind, type MediaAssetSource } from './mediaAsset.types';

/**
 * Turning what a person gave into a library image on the Duncit CDN. An
 * upload from the console is already there and is only read and measured; a
 * link from anywhere else is downloaded under the SSRF rules, measured, and
 * copied onto the CDN, so no banner ever depends on a host we do not run.
 */
export interface Ingested {
  url: string;
  thumbnail_url: string;
  file_id: string;
  mime: string;
  width: number;
  height: number;
  size_bytes: number;
  source: MediaAssetSource;
  source_url: string;
}

interface Inspected {
  info: { mime: string; width: number; height: number; size_bytes: number };
  ext: string;
}

/** Where copied links land: by environment, then the library. */
export const libraryFolder = () => `${mediaRoot()}/marketing/media_library`;

/** A small ImageKit rendition for lists and pickers; an address that already names a transformation is kept. */
export function thumbnailOf(url: string): string {
  if (/[?&]tr=/i.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}tr=w-320`;
}

/** A file name ImageKit keeps as given: letters, digits, dashes and underscores. */
export const fileStem = (name: string) => name.split(/[^A-Za-z0-9-]+/).filter(Boolean).join('_').slice(0, 60) || 'image';

/** The image's real format and size, read from its bytes — never from what the sender claimed. */
export async function inspectImage(bytes: Buffer): Promise<Inspected> {
  if (bytes.length > MEDIA_LIMITS.bytes) throw badField('url', `The image is larger than ${MEDIA_LIMITS.bytes / (1024 * 1024)} MB.`);
  let meta: Metadata;
  try {
    meta = await sharp(bytes, { failOn: 'error' }).metadata();
  } catch {
    throw badField('url', 'The file is not an image the server can read.');
  }
  const { format, width, height } = meta;
  const mime = Object.hasOwn(MEDIA_FORMATS, format) ? MEDIA_FORMATS[format] : null;
  if (!mime) throw badField('url', 'Only PNG, JPEG, WebP and GIF images can be added.');
  const inBounds = (side: number) => side >= MEDIA_LIMITS.min_side && side <= MEDIA_LIMITS.max_side;
  if (!inBounds(width) || !inBounds(height)) {
    throw badField('url', `The image must be ${MEDIA_LIMITS.min_side} to ${MEDIA_LIMITS.max_side} pixels on each side.`);
  }
  return { info: { mime, width, height, size_bytes: bytes.length }, ext: format === 'jpeg' ? 'jpg' : format };
}

export async function ingestImage(raw: string, opts: { name: string; kind: MediaAssetKind }): Promise<Ingested> {
  const url = httpsUrl(raw);
  if (isUploadedPhotoUrl(url.href)) {
    const bytes = await fetchImage(url.href);
    if (!bytes) throw badField('url', 'That image could not be read from the Duncit CDN.');
    const { info } = await inspectImage(bytes);
    return { url: url.href, thumbnail_url: thumbnailOf(url.href), file_id: '', ...info, source: 'UPLOAD', source_url: '' };
  }
  const download = await downloadPublicImage(url);
  const { info, ext } = await inspectImage(download.bytes);
  const uploaded = await uploadToImagekit({
    fileBytes: download.bytes,
    fileName: `${fileStem(opts.name)}.${ext}`,
    folder: libraryFolder(),
    tags: ['media-library', opts.kind.toLowerCase()],
  });
  return {
    url: uploaded.url,
    thumbnail_url: uploaded.thumbnailUrl || thumbnailOf(uploaded.url),
    file_id: uploaded.fileId,
    ...info,
    source: 'LINK',
    source_url: url.href,
  };
}

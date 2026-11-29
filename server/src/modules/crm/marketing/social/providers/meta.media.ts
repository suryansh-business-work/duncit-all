import { logs } from '@observability/log';
import type { SocialAccountHandle, SocialAppCredentials, SocialMediaType } from '../social.types';
import { graphBase } from './instagram';
import { FACEBOOK_GRAPH, graphGet } from './meta';

/**
 * The pictures and videos one published post carries, read live from the
 * Graph API, so every link is freshly signed. Meta's CDN links (`oe=` in the
 * query) stop working after a few days; the copy saved at sync time is only
 * good for a table thumbnail, never for looking at a creative weeks later.
 *
 * Facebook: the post's attachments (an album's sub-attachments), each photo's
 * largest rendition and each video's file and length. Instagram: the media,
 * or a carousel's children. Read with the account's own token, on the Graph
 * host that honours it.
 */

/** One piece of a post, in the post's order. */
export interface PostMediaItem {
  /** 0 for the first piece. */
  index: number;
  type: SocialMediaType;
  /** The photo itself, or a video's cover; '' when the network sent none. */
  image_url: string;
  /** The video file; '' for a photo, or when the network withholds it (a reel with licensed music). */
  video_url: string;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
}

/** An Instagram carousel holds at most 20; a Facebook album answers more than any creative review needs. */
export const MAX_POST_MEDIA = 20;

/** A network id as Graph writes it (`123`, `123_456`); anything else never reaches a request path. */
const GRAPH_ID = /^\d{1,32}(?:_\d{1,32})?$/;
export const isGraphId = (value: string): boolean => GRAPH_ID.test(value);

interface FbImage {
  src?: string;
  width?: number;
  height?: number;
}

interface FbAttachment {
  media_type?: string;
  type?: string;
  media?: { image?: FbImage; source?: string };
  target?: { id?: string };
  subattachments?: { data?: FbAttachment[] };
}

interface FbPhoto {
  images?: Array<{ source?: string; width?: number; height?: number }>;
}

interface FbVideo {
  source?: string;
  length?: number;
  thumbnails?: { data?: Array<{ uri?: string; width?: number; height?: number; is_preferred?: boolean }> };
}

interface IgMedia {
  id?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  children?: { data?: IgMedia[] };
}

const FB_ATTACHMENT_FIELDS = 'media_type,type,media,target';
const FB_POST_FIELDS = `attachments{${FB_ATTACHMENT_FIELDS},subattachments{${FB_ATTACHMENT_FIELDS}}}`;
const IG_MEDIA_FIELDS = 'id,media_type,media_url,thumbnail_url';
const IG_POST_FIELDS = `${IG_MEDIA_FIELDS},children{${IG_MEDIA_FIELDS}}`;

const numberOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const isFbVideo = (attachment: FbAttachment): boolean =>
  attachment.media_type === 'video' || (attachment.type ?? '').includes('video') || Boolean(attachment.media?.source);

/** An album's photos stand in for the album; a link card or a status with no picture is left out. */
function fbPieces(attachments: readonly FbAttachment[]): FbAttachment[] {
  const pieces = attachments.flatMap((attachment) => {
    const children = attachment.subattachments?.data ?? [];
    return children.length > 0 ? children : [attachment];
  });
  return pieces.filter((piece) => piece.media?.image?.src || piece.media?.source).slice(0, MAX_POST_MEDIA);
}

/** Several nodes in one Graph call (`?ids=`); a failure keeps what the attachments already said. */
async function fbNodes<T>(handle: SocialAccountHandle, creds: SocialAppCredentials, ids: string[], fields: string): Promise<Record<string, T>> {
  const wanted = ids.filter(isGraphId);
  if (wanted.length === 0) return {};
  try {
    return await graphGet<Record<string, T>>(creds.version, '/', handle.access_token, { ids: wanted.join(','), fields });
  } catch (error) {
    logs.server.warn('social-media', 'facebookNodes', { error, fields, msg: 'could not read the larger renditions; using the attachment links' });
    return {};
  }
}

const largest = <T extends { width?: number; height?: number }>(list: readonly T[] | undefined): T | undefined =>
  [...(list ?? [])].sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0))[0];

async function facebookMedia(handle: SocialAccountHandle, postId: string, creds: SocialAppCredentials): Promise<PostMediaItem[]> {
  const post = await graphGet<{ attachments?: { data?: FbAttachment[] } }>(creds.version, `/${postId}`, handle.access_token, { fields: FB_POST_FIELDS }, FACEBOOK_GRAPH);
  const pieces = fbPieces(post.attachments?.data ?? []);
  const targetOf = (piece: FbAttachment) => piece.target?.id ?? '';
  const [photos, videos] = await Promise.all([
    fbNodes<FbPhoto>(handle, creds, pieces.filter((piece) => !isFbVideo(piece)).map(targetOf), 'images'),
    fbNodes<FbVideo>(handle, creds, pieces.filter(isFbVideo).map(targetOf), 'source,length,thumbnails{uri,width,height,is_preferred}'),
  ]);
  return pieces.map((piece, index) => {
    const image = piece.media?.image ?? {};
    if (isFbVideo(piece)) {
      const video = videos[targetOf(piece)] ?? {};
      const cover = video.thumbnails?.data?.find((thumb) => thumb.is_preferred && thumb.uri);
      return {
        index,
        type: 'VIDEO',
        image_url: cover?.uri ?? image.src ?? '',
        video_url: video.source ?? piece.media?.source ?? '',
        width: numberOrNull(cover?.width ?? image.width),
        height: numberOrNull(cover?.height ?? image.height),
        duration_seconds: numberOrNull(video.length),
      };
    }
    const best = largest(photos[targetOf(piece)]?.images);
    return {
      index,
      type: 'IMAGE',
      image_url: best?.source ?? image.src ?? '',
      video_url: '',
      width: numberOrNull(best?.width ?? image.width),
      height: numberOrNull(best?.height ?? image.height),
      duration_seconds: null,
    };
  });
}

function igItem(media: IgMedia, index: number): PostMediaItem {
  const video = media.media_type === 'VIDEO';
  return {
    index,
    type: video ? 'VIDEO' : 'IMAGE',
    image_url: (video ? media.thumbnail_url : media.media_url) ?? '',
    video_url: video ? media.media_url ?? '' : '',
    width: null,
    height: null,
    duration_seconds: null,
  };
}

async function instagramMedia(handle: SocialAccountHandle, mediaId: string, creds: SocialAppCredentials): Promise<PostMediaItem[]> {
  const media = await graphGet<IgMedia>(creds.version, `/${mediaId}`, handle.access_token, { fields: IG_POST_FIELDS }, graphBase(handle));
  const pieces = media.media_type === 'CAROUSEL_ALBUM' ? media.children?.data ?? [] : [media];
  return pieces.slice(0, MAX_POST_MEDIA).map(igItem);
}

/** The post's pieces, freshly signed. Only Facebook and Instagram posts; callers check the platform first. */
export function readPostMedia(handle: SocialAccountHandle, externalId: string, creds: SocialAppCredentials): Promise<PostMediaItem[]> {
  if (!isGraphId(externalId)) return Promise.resolve([]);
  return handle.platform === 'INSTAGRAM' ? instagramMedia(handle, externalId, creds) : facebookMedia(handle, externalId, creds);
}

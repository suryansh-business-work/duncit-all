import { createHash } from 'node:crypto';
import { isTrustedMediaUrl, jpegSourceUrl } from '@utils/url';
import type { SocialMediaType } from './social.types';

/**
 * A post as the quality check reads it, whichever kind it is: the words, what
 * is known of its media, and the facts the AI is given about both.
 */
export interface QualityMedia {
  url: string;
  type: SocialMediaType;
  width?: number | null;
  height?: number | null;
  duration_s?: number | null;
}

export interface QualityContent {
  platforms: readonly string[];
  text: string;
  captions: readonly { platform: string; text: string }[];
  media: readonly QualityMedia[];
  post_type: string;
  first_comment: string;
}

/** How many pictures the AI is shown of one post. */
const MAX_IMAGES = 3;

const byName = (a: string, b: string) => a.localeCompare(b);

/** The post and the parameters it is judged by, as one hash. When the post goes out is no part of its quality. */
export function judgedHash(content: QualityContent, parameters: readonly string[]): string {
  const captions = content.captions.map((caption) => `${caption.platform}:${caption.text}`);
  captions.sort(byName);
  const platforms = [...content.platforms];
  platforms.sort(byName);
  const judged = [platforms, content.text, captions, content.media.map((item) => item.url), content.post_type, content.first_comment, parameters];
  return createHash('sha256').update(JSON.stringify(judged)).digest('hex');
}

const size = (item: QualityMedia) => (item.width && item.height ? `, ${item.width}x${item.height}` : '');
const length = (item: QualityMedia) => (item.duration_s ? `, ${Math.round(item.duration_s)} seconds` : '');

const mediaLine = (item: QualityMedia) => `${item.type.toLowerCase()}${size(item)}${length(item)}`;

/** The post as plain lines. What a person wrote stays between triple quotes, so the AI can tell it from the facts. */
export function qualityFacts(content: QualityContent): string {
  const media = content.media.length > 0 ? content.media.map(mediaLine).join('; ') : 'none';
  return [
    `Networks: ${content.platforms.length > 0 ? content.platforms.join(', ') : 'not chosen yet'}`,
    `Shown as: ${content.post_type}`,
    `Media: ${media}`,
    `Text (${[...content.text].length} characters): """${content.text}"""`,
    ...content.captions.map((caption) => `Own caption for ${caption.platform} (${[...caption.text].length} characters): """${caption.text}"""`),
    ...(content.first_comment ? [`First comment on Instagram: """${content.first_comment}"""`] : []),
  ].join('\n');
}

/** The pictures the AI may look at: Duncit's own media only, as JPEG. A network's copy expires and a video is not a picture. */
export const qualityImages = (content: QualityContent): string[] =>
  content.media
    .filter((item) => item.type === 'IMAGE' && isTrustedMediaUrl(item.url))
    .slice(0, MAX_IMAGES)
    .map((item) => jpegSourceUrl(item.url));

export const isBlank = (content: QualityContent): boolean => !content.text.trim() && content.media.length === 0;

/** What a stored post written in Duncit is judged on. */
export interface PlannedPostFacts {
  text?: string | null;
  media?: readonly QualityMedia[] | null;
  media_url?: string | null;
  media_type?: SocialMediaType | null;
  targets?: readonly { platform: string }[] | null;
  captions?: readonly { platform: string; text: string }[] | null;
  post_type?: string | null;
  first_comment?: string | null;
}

/** A post stored before carousels keeps its one piece in media_url. */
function mediaOf(post: Pick<PlannedPostFacts, 'media' | 'media_url' | 'media_type'>): QualityMedia[] {
  if (post.media && post.media.length > 0) return [...post.media];
  return post.media_url ? [{ url: post.media_url, type: post.media_type ?? 'IMAGE' }] : [];
}

export const plannedContent = (post: PlannedPostFacts): QualityContent => ({
  platforms: [...new Set((post.targets ?? []).map((target) => target.platform))],
  text: post.text ?? '',
  captions: post.captions ?? [],
  media: mediaOf(post),
  post_type: post.post_type ?? 'FEED',
  first_comment: post.first_comment ?? '',
});

/** A post read back from a network: its words and whether it showed anything. */
export const publishedContent = (post: { platform: string; text?: string | null; media_url?: string | null }): QualityContent => ({
  platforms: [post.platform],
  text: post.text ?? '',
  captions: [],
  media: mediaOf({ media_url: post.media_url }),
  post_type: 'FEED',
  first_comment: '',
});

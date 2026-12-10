import { GraphQLError } from 'graphql';
import { isTrustedMediaUrl } from '@utils/url';
import { REEL_TRIALS, type InstagramExtras, type ReelTrial } from './social.types';

/**
 * Instagram's own post settings, as the composer and MCP send them: checked,
 * trimmed, and kept only when they say something. Limits are Instagram's
 * Content Publishing API's — alt text up to 1000 characters, a reel up to 15
 * minutes (so no cover frame past that) — and a cover picture must come from
 * our own media, like every other piece of a post.
 */
export const INSTAGRAM_LIMITS = {
  altText: 1000,
  /** Instagram documents no length; this keeps a name a person can read on the reel. */
  audioName: 100,
  thumbOffsetMs: 900_000,
} as const;

export interface InstagramExtrasInput {
  alt_text?: string | null;
  cover_url?: string | null;
  thumb_offset_ms?: number | null;
  share_to_feed?: boolean | null;
  audio_name?: string | null;
  trial?: ReelTrial | null;
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** A text setting trimmed, and refused when longer than Instagram (or a reader) takes. */
function words(value: string | null | undefined, max: number, what: string): string {
  const text = value?.trim() ?? '';
  if ([...text].length > max) badInput(`Keep the ${what} to ${max} characters.`);
  return text;
}

function coverOf(value: string | null | undefined): string {
  const url = value?.trim() ?? '';
  if (url && !isTrustedMediaUrl(url)) badInput('Pick the reel cover with the media picker — only Duncit’s own media can be posted.');
  return url;
}

function offsetOf(value: number | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined;
  if (!Number.isInteger(value) || value < 0 || value > INSTAGRAM_LIMITS.thumbOffsetMs) {
    badInput('Pick a cover frame within the first 15 minutes of the reel.');
  }
  return value;
}

function trialOf(value: ReelTrial | null | undefined): ReelTrial | undefined {
  if (!value) return undefined;
  if (!REEL_TRIALS.includes(value)) badInput('Pick how the trial reel reaches your followers.');
  return value;
}

/** The settings with something to say, or undefined when every one is at its default. */
export function instagramExtrasOf(input: InstagramExtrasInput | null | undefined): InstagramExtras | undefined {
  if (!input) return undefined;
  const alt_text = words(input.alt_text, INSTAGRAM_LIMITS.altText, 'alt text');
  const audio_name = words(input.audio_name, INSTAGRAM_LIMITS.audioName, 'audio name');
  const cover_url = coverOf(input.cover_url);
  const thumb_offset_ms = offsetOf(input.thumb_offset_ms);
  const trial = trialOf(input.trial);
  const extras: InstagramExtras = {
    ...(alt_text ? { alt_text } : {}),
    ...(cover_url ? { cover_url } : {}),
    ...(thumb_offset_ms === undefined ? {} : { thumb_offset_ms }),
    ...(input.share_to_feed === false ? { share_to_feed: false as const } : {}),
    ...(audio_name ? { audio_name } : {}),
    ...(trial ? { trial } : {}),
  };
  return Object.keys(extras).length > 0 ? extras : undefined;
}

/** A stored post's settings as the API shows them; null when every one is at its default (or it has none). */
export function pubInstagram(extras: InstagramExtras | null | undefined) {
  const shown = {
    alt_text: extras?.alt_text ?? '',
    cover_url: extras?.cover_url ?? '',
    thumb_offset_ms: extras?.thumb_offset_ms ?? null,
    share_to_feed: extras?.share_to_feed !== false,
    audio_name: extras?.audio_name ?? '',
    trial: extras?.trial ?? null,
  };
  const set = shown.alt_text || shown.cover_url || shown.thumb_offset_ms !== null || !shown.share_to_feed || shown.audio_name || shown.trial;
  return set ? shown : null;
}

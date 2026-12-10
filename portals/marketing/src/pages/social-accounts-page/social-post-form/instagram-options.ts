import { z } from 'zod';
import type { Translate } from '@duncit/shell';
import type { SocialInstagramPostOptions, SocialPostMedia, SocialPostType, SocialReelTrial } from '../publish.queries';

/**
 * Instagram's own post settings as the composer holds them: picture alt text,
 * and a reel's cover, cover moment, grid sharing, audio name and trial. The
 * limits are the server's (social.publish.instagram); the server's word is
 * final.
 */
export const INSTAGRAM_LIMITS = { altText: 1000, audioName: 100, coverFrameSeconds: 900 } as const;

export interface InstagramFormValues {
  alt_text: string;
  cover_url: string;
  /** Seconds as typed; '' for Instagram's own choice. */
  cover_frame_s: string;
  share_to_feed: boolean;
  audio_name: string;
  /** '' when it is not a trial reel. */
  trial: '' | SocialReelTrial;
}

export const BLANK_INSTAGRAM: InstagramFormValues = { alt_text: '', cover_url: '', cover_frame_s: '', share_to_feed: true, audio_name: '', trial: '' };

/** A typed moment, in seconds: a number from 0 to the limit, or nothing. */
const frameOk = (value: string) => {
  if (!value.trim()) return true;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= INSTAGRAM_LIMITS.coverFrameSeconds;
};

/** Characters as a person counts them — an emoji is one. */
const within = (max: number) => (value: string) => [...value.trim()].length <= max;

export const instagramSchema = (t: Translate) =>
  z.object({
    alt_text: z.string().refine(within(INSTAGRAM_LIMITS.altText), t('marketing.social.igAltTextTooLong', { vars: { max: INSTAGRAM_LIMITS.altText } })),
    cover_url: z.string(),
    cover_frame_s: z.string().refine(frameOk, t('marketing.social.igCoverFrameInvalid', { vars: { max: INSTAGRAM_LIMITS.coverFrameSeconds } })),
    share_to_feed: z.boolean(),
    audio_name: z.string().refine(within(INSTAGRAM_LIMITS.audioName), t('marketing.social.igAudioNameTooLong', { vars: { max: INSTAGRAM_LIMITS.audioName } })),
    trial: z.enum(['', 'MANUAL', 'SS_PERFORMANCE']),
  });

/** What Instagram shows the post as: alt text needs a picture, reel settings a post that goes out as a reel. */
export function instagramShape(postType: SocialPostType, media: readonly SocialPostMedia[]) {
  if (postType === 'STORY') return { pictures: false, reel: false };
  const pictures = media.some((item) => item.type === 'IMAGE');
  const reel = media.length === 1 && media[0].type === 'VIDEO';
  return { pictures, reel };
}

/** The settings for the API; null when every one is at its default. */
export function instagramInput(values: InstagramFormValues): SocialInstagramPostOptions | null {
  const frame = values.cover_frame_s.trim();
  const input: SocialInstagramPostOptions = {
    alt_text: values.alt_text.trim(),
    cover_url: values.cover_url.trim(),
    thumb_offset_ms: frame ? Math.round(Number(frame) * 1000) : null,
    share_to_feed: values.share_to_feed,
    audio_name: values.audio_name.trim(),
    trial: values.trial || null,
  };
  const set = input.alt_text || input.cover_url || input.thumb_offset_ms !== null || !input.share_to_feed || input.audio_name || input.trial;
  return set ? input : null;
}

/** A saved post's settings as the form holds them. */
export function instagramValues(saved: SocialInstagramPostOptions | null | undefined): InstagramFormValues {
  if (!saved) return BLANK_INSTAGRAM;
  return {
    alt_text: saved.alt_text,
    cover_url: saved.cover_url,
    cover_frame_s: saved.thumb_offset_ms === null ? '' : String(saved.thumb_offset_ms / 1000),
    share_to_feed: saved.share_to_feed,
    audio_name: saved.audio_name,
    trial: saved.trial ?? '',
  };
}

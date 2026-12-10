import { INSTAGRAM_LIMITS, instagramExtrasOf, pubInstagram } from '../../social.publish.instagram';
import { reelFields } from '../../providers/instagram.publish';

const COVER = 'https://ik.imagekit.io/duncit/posts/cover.png';

describe('instagramExtrasOf', () => {
  it('keeps every setting that says something, trimmed', () => {
    expect(
      instagramExtrasOf({
        alt_text: '  Two people painting ',
        cover_url: ` ${COVER} `,
        thumb_offset_ms: 1200,
        share_to_feed: false,
        audio_name: ' Duncit beats ',
        trial: 'SS_PERFORMANCE',
      })
    ).toEqual({ alt_text: 'Two people painting', cover_url: COVER, thumb_offset_ms: 1200, share_to_feed: false, audio_name: 'Duncit beats', trial: 'SS_PERFORMANCE' });
  });

  it('is undefined when nothing was given or every setting is at its default', () => {
    expect(instagramExtrasOf(null)).toBeUndefined();
    expect(instagramExtrasOf(undefined)).toBeUndefined();
    expect(instagramExtrasOf({})).toBeUndefined();
    expect(instagramExtrasOf({ alt_text: '  ', cover_url: '', thumb_offset_ms: null, share_to_feed: true, audio_name: null, trial: null })).toBeUndefined();
  });

  it('keeps a cover frame of 0 (the first frame) and the last allowed one', () => {
    expect(instagramExtrasOf({ thumb_offset_ms: 0 })).toEqual({ thumb_offset_ms: 0 });
    expect(instagramExtrasOf({ thumb_offset_ms: INSTAGRAM_LIMITS.thumbOffsetMs })).toEqual({ thumb_offset_ms: 900_000 });
  });

  it('refuses a cover frame that is negative, fractional or past 15 minutes', () => {
    for (const thumb_offset_ms of [-1, 1.5, 900_001]) {
      expect(() => instagramExtrasOf({ thumb_offset_ms })).toThrow('Pick a cover frame within the first 15 minutes of the reel.');
    }
  });

  it('counts characters as a person does, and refuses alt text or an audio name past the limit', () => {
    expect(instagramExtrasOf({ alt_text: '😀'.repeat(1000) })?.alt_text).toHaveLength(2000);
    expect(() => instagramExtrasOf({ alt_text: 'a'.repeat(1001) })).toThrow('Keep the alt text to 1000 characters.');
    expect(() => instagramExtrasOf({ audio_name: 'a'.repeat(101) })).toThrow('Keep the audio name to 100 characters.');
  });

  it('refuses a cover picture that is not our own media', () => {
    expect(() => instagramExtrasOf({ cover_url: 'https://example.com/cover.jpg' })).toThrow('Pick the reel cover with the media picker');
  });

  it('refuses a trial strategy Instagram does not know', () => {
    expect(() => instagramExtrasOf({ trial: 'SOMETIMES' as never })).toThrow('Pick how the trial reel reaches your followers.');
  });
});

describe('pubInstagram', () => {
  it('is null for a post with no settings, or settings all at their defaults', () => {
    expect(pubInstagram(undefined)).toBeNull();
    expect(pubInstagram(null)).toBeNull();
    expect(pubInstagram({})).toBeNull();
  });

  it.each([
    [{ alt_text: 'A' }, { alt_text: 'A' }],
    [{ cover_url: COVER }, { cover_url: COVER }],
    [{ thumb_offset_ms: 0 }, { thumb_offset_ms: 0 }],
    [{ share_to_feed: false as const }, { share_to_feed: false }],
    [{ audio_name: 'B' }, { audio_name: 'B' }],
    [{ trial: 'MANUAL' as const }, { trial: 'MANUAL' }],
  ])('shows a post with %j, the rest at their defaults', (extras, shown) => {
    expect(pubInstagram(extras)).toEqual({ alt_text: '', cover_url: '', thumb_offset_ms: null, share_to_feed: true, audio_name: '', trial: null, ...shown });
  });
});

describe('reelFields', () => {
  it('sends nothing for a reel without settings', () => {
    expect(reelFields(undefined)).toEqual({});
    expect(reelFields({ alt_text: 'only for pictures' })).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { fallbackT } from '../../i18n/fallback';
import { clubImageUrl, clubMetaText } from '../clubMeta';

describe('clubMeta', () => {
  it('takes the first picture that is not a video', () => {
    const media = [{ url: 'v.mp4', type: 'VIDEO' }, { url: 'logo.png', type: 'IMAGE' }];
    expect(clubImageUrl({ club_feature_images_and_videos: media })).toBe('logo.png');
    expect(clubImageUrl({})).toBeUndefined();
  });

  it('joins only what the club has', () => {
    expect(clubMetaText({ locality: ' Gomti Nagar ', followers_count: 1 }, fallbackT)).toBe('Gomti Nagar · 1 Member');
    expect(clubMetaText({ followers_count: 12 }, fallbackT)).toBe('12 Members');
    expect(clubMetaText({}, fallbackT)).toBe('');
  });
});

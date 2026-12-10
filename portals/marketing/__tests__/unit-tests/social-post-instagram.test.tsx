import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { makeSocialAccount, makeSocialScheduledPost } from '../mocks';

vi.mock('@duncit/media-picker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/media-picker')>()),
  MediaListField: (await import('../mocks/media-list-field.mock')).MediaListFieldStub,
}));
vi.mock('../../src/pages/social-accounts-page/social-post-form/measureMedia', () => ({ measureMedia: vi.fn(() => new Promise(() => undefined)) }));

import {
  BLANK_INSTAGRAM,
  instagramInput,
  instagramSchema,
  instagramShape,
  instagramValues,
} from '../../src/pages/social-accounts-page/social-post-form/instagram-options';
import {
  blankSocialPostValues,
  postOptionsOf,
  toSocialPostInput,
  type SocialPostFormValues,
} from '../../src/pages/social-accounts-page/social-post-form/social-post.types';
import SocialPostForm from '../../src/pages/social-accounts-page/social-post-form/social-post.form';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const IMAGE = { url: 'https://ik.imagekit.io/duncit/run.jpg', type: 'IMAGE' as const };
const VIDEO = { url: 'https://ik.imagekit.io/duncit/run.mp4', type: 'VIDEO' as const };
const COVER = 'https://ik.imagekit.io/duncit/cover.jpg';
const instagram = makeSocialAccount({ id: 'ig1', provider: 'INSTAGRAM', platform: 'INSTAGRAM', name: 'Duncit Gram' });
const facebook = makeSocialAccount({ id: 'fb1', provider: 'FACEBOOK', platform: 'FACEBOOK', name: 'Duncit FB' });

afterEach(() => vi.clearAllMocks());

describe('instagramShape', () => {
  it('asks for alt text with pictures and reel settings for one video, and nothing for a story', () => {
    expect(instagramShape('FEED', [IMAGE])).toEqual({ pictures: true, reel: false });
    expect(instagramShape('FEED', [VIDEO])).toEqual({ pictures: false, reel: true });
    expect(instagramShape('REEL', [VIDEO])).toEqual({ pictures: false, reel: true });
    expect(instagramShape('FEED', [IMAGE, VIDEO])).toEqual({ pictures: true, reel: false });
    expect(instagramShape('FEED', [])).toEqual({ pictures: false, reel: false });
    expect(instagramShape('STORY', [IMAGE])).toEqual({ pictures: false, reel: false });
  });
});

describe('instagramInput and instagramValues', () => {
  it('sends nothing when every setting is at its default', () => {
    expect(instagramInput(BLANK_INSTAGRAM)).toBeNull();
    expect(instagramInput({ ...BLANK_INSTAGRAM, alt_text: '   ', audio_name: ' ' })).toBeNull();
  });

  it('sends the settings trimmed, with the cover moment in milliseconds', () => {
    expect(
      instagramInput({ alt_text: ' Two dogs ', cover_url: COVER, cover_frame_s: ' 1.5 ', share_to_feed: false, audio_name: ' Beats ', trial: 'MANUAL' })
    ).toEqual({ alt_text: 'Two dogs', cover_url: COVER, thumb_offset_ms: 1500, share_to_feed: false, audio_name: 'Beats', trial: 'MANUAL' });
    expect(instagramInput({ ...BLANK_INSTAGRAM, cover_frame_s: '0' })).toMatchObject({ thumb_offset_ms: 0, trial: null });
    expect(instagramInput({ ...BLANK_INSTAGRAM, share_to_feed: false })).toMatchObject({ share_to_feed: false });
    expect(instagramInput({ ...BLANK_INSTAGRAM, cover_url: COVER })).toMatchObject({ cover_url: COVER });
    expect(instagramInput({ ...BLANK_INSTAGRAM, audio_name: 'A' })).toMatchObject({ audio_name: 'A' });
    expect(instagramInput({ ...BLANK_INSTAGRAM, trial: 'SS_PERFORMANCE' })).toMatchObject({ trial: 'SS_PERFORMANCE' });
  });

  it('reads saved settings back into the form, and none as the blank ones', () => {
    expect(instagramValues(null)).toEqual(BLANK_INSTAGRAM);
    expect(instagramValues(undefined)).toEqual(BLANK_INSTAGRAM);
    const saved = { alt_text: 'A', cover_url: COVER, thumb_offset_ms: 2500, share_to_feed: false, audio_name: 'B', trial: 'MANUAL' as const };
    expect(instagramValues(saved)).toEqual({ alt_text: 'A', cover_url: COVER, cover_frame_s: '2.5', share_to_feed: false, audio_name: 'B', trial: 'MANUAL' });
    expect(instagramInput(instagramValues(saved))).toEqual(saved);
    expect(instagramValues({ ...saved, thumb_offset_ms: null, trial: null })).toMatchObject({ cover_frame_s: '', trial: '' });
  });
});

describe('instagramSchema', () => {
  const schema = instagramSchema(t);
  const errorOf = (over: Partial<typeof BLANK_INSTAGRAM>) => schema.safeParse({ ...BLANK_INSTAGRAM, ...over }).error?.issues[0]?.message;

  it('takes settings within Instagram’s limits, counting an emoji as one character', () => {
    expect(errorOf({ alt_text: '😀'.repeat(1000), cover_frame_s: '900', audio_name: 'a'.repeat(100) })).toBeUndefined();
    expect(errorOf({ cover_frame_s: '' })).toBeUndefined();
  });

  it('refuses alt text, an audio name or a cover moment past the limits', () => {
    expect(errorOf({ alt_text: 'a'.repeat(1001) })).toBe(t('marketing.social.igAltTextTooLong', { vars: { max: 1000 } }));
    expect(errorOf({ audio_name: 'a'.repeat(101) })).toBe(t('marketing.social.igAudioNameTooLong', { vars: { max: 100 } }));
    for (const cover_frame_s of ['-1', '900.5', 'soon']) {
      expect(errorOf({ cover_frame_s })).toBe(t('marketing.social.igCoverFrameInvalid', { vars: { max: 900 } }));
    }
  });
});

describe('a saved post and the API input', () => {
  it('carry the Instagram settings both ways', () => {
    const saved = { alt_text: 'A', cover_url: '', thumb_offset_ms: null, share_to_feed: true, audio_name: '', trial: null };
    expect(postOptionsOf(makeSocialScheduledPost({ instagram: saved })).instagram).toMatchObject({ alt_text: 'A' });
    expect(toSocialPostInput(blankSocialPostValues({ instagram: { ...BLANK_INSTAGRAM, alt_text: 'A' } }), null).instagram).toEqual(saved);
    expect(toSocialPostInput(blankSocialPostValues(), null).instagram).toBeNull();
  });
});

const renderForm = (initial: Partial<SocialPostFormValues>) => {
  const onSubmit = vi.fn<(values: SocialPostFormValues) => Promise<void>>().mockResolvedValue(undefined);
  renderWithProviders(<SocialPostForm accounts={[instagram, facebook]} initial={blankSocialPostValues(initial)} onCancel={vi.fn()} onSubmit={onSubmit} />);
  return onSubmit;
};
const box = (key: string) => screen.queryByRole('textbox', { name: t(key) });

describe('SocialPostForm — Instagram settings', () => {
  it('asks for alt text on a picture post and sends it', async () => {
    const onSubmit = renderForm({ account_ids: ['ig1'], text: 'Run', media: [IMAGE] });
    expect(screen.queryByText(t('marketing.social.igReelSettings'))).not.toBeInTheDocument();
    fireEvent.change(box('marketing.social.igAltText') as HTMLElement, { target: { value: 'Two dogs on a run' } });
    fireEvent.click(screen.getByTestId('social-post-now'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].instagram).toMatchObject({ alt_text: 'Two dogs on a run' });
  });

  it('shows a reel its own settings, and sends a trial, the grid choice and the audio name', async () => {
    const onSubmit = renderForm({ account_ids: ['ig1'], text: 'Run', media: [VIDEO], post_type: 'REEL' });
    const section = screen.getByTestId('social-post-instagram');
    expect(box('marketing.social.igAltText')).not.toBeInTheDocument();
    fireEvent.change(box('marketing.social.igAudioName') as HTMLElement, { target: { value: 'Morning beats' } });
    fireEvent.click(within(section).getByRole('switch', { name: t('marketing.social.igShareToFeed') }));
    fireEvent.mouseDown(within(section).getByRole('combobox', { name: t('marketing.social.igTrial') }));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: t('marketing.social.igTrialAuto') }));
    fireEvent.click(screen.getByTestId('social-post-now'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].instagram).toMatchObject({ audio_name: 'Morning beats', share_to_feed: false, trial: 'SS_PERFORMANCE' });
  });

  it('holds the post while the cover moment is out of range, and says why', async () => {
    const onSubmit = renderForm({ account_ids: ['ig1'], text: 'Run', media: [VIDEO] });
    fireEvent.change(screen.getByRole('spinbutton', { name: t('marketing.social.igCoverFrame') }), { target: { value: '901' } });
    fireEvent.click(screen.getByTestId('social-post-now'));
    expect(await screen.findByText(t('marketing.social.igCoverFrameInvalid', { vars: { max: 900 } }))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows none for a story, and drops them when Instagram is not picked', async () => {
    renderForm({ account_ids: ['ig1'], text: 'Run', media: [IMAGE], post_type: 'STORY' });
    expect(screen.queryByTestId('social-post-instagram')).not.toBeInTheDocument();
  });

  it('sends blank settings for a post with no Instagram account, whatever was left in them', async () => {
    const onSubmit = renderForm({ account_ids: ['fb1'], text: 'Run', media: [IMAGE], instagram: { ...BLANK_INSTAGRAM, alt_text: 'left over' } });
    expect(screen.queryByTestId('social-post-instagram')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('social-post-now'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].instagram).toEqual(BLANK_INSTAGRAM);
  });
});

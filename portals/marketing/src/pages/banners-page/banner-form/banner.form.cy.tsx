import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { bannerSchema, bannerValuesOf, blankBannerValues, toBannerInput, toBannerUpdate } from './banner.form';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const messages = (result: { success: boolean; error?: { issues: Array<{ path: PropertyKey[]; message: string }> } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

const valid = { ...blankBannerValues(), pod: 'pod1' };

describe('banner form', () => {
  it('starts on a portrait banner with the automatic look and nothing chosen', () => {
    expect(blankBannerValues()).toEqual({
      pod: '',
      size: 'PORTRAIT',
      name: '',
      style: '',
      background_asset_id: '',
      photo_asset_id: '',
      logo_asset_ids: [],
      sticker_asset_id: '',
      headline: '',
      cta_text: '',
    });
  });

  it('takes every size and look, three logos, and words at their limits', () => {
    const schema = bannerSchema(translator());
    for (const size of ['PORTRAIT', 'SQUARE', 'STORY', 'LANDSCAPE']) expect(schema.safeParse({ ...valid, size }).success).toBe(true);
    expect(schema.safeParse({ ...valid, style: 'SPORT_NIGHT' }).success).toBe(true);
    expect(
      schema.safeParse({ ...valid, logo_asset_ids: ['a', 'b', 'c'], name: 'n'.repeat(80), headline: 'h'.repeat(60), cta_text: 'c'.repeat(18) }).success,
    ).toBe(true);
  });

  it('asks for the pod first when making a banner', () => {
    expect(messages(bannerSchema(translator()).safeParse({ ...valid, pod: '  ' }))).toEqual(['pod: Find the pod the banner is for.']);
  });

  it('keeps the pod it was made for when editing', () => {
    expect(bannerSchema(translator(), 'edit').safeParse({ ...valid, pod: '' }).success).toBe(true);
  });

  it('refuses a size or look the server does not know', () => {
    const schema = bannerSchema(translator());
    expect(messages(schema.safeParse({ ...valid, size: 'BILLBOARD' }))).toEqual(['size: Choose a size.']);
    expect(schema.safeParse({ ...valid, style: 'NEON' }).success).toBe(false);
  });

  it('holds the words and logos to the server limits, one past each limit refused', () => {
    const schema = bannerSchema(translator());
    expect(messages(schema.safeParse({ ...valid, logo_asset_ids: ['a', 'b', 'c', 'd'] }))).toEqual(['logo_asset_ids: A banner takes at most 3 logos.']);
    expect(messages(schema.safeParse({ ...valid, headline: 'h'.repeat(61) }))).toEqual(['headline: Keep the headline under 60 characters.']);
    expect(messages(schema.safeParse({ ...valid, cta_text: 'c'.repeat(19) }))).toEqual(['cta_text: Keep the button text under 18 characters.']);
    expect(messages(schema.safeParse({ ...valid, name: 'n'.repeat(81) }))).toEqual(['name: Keep the name under 80 characters.']);
  });

  it('measures words after trimming, so spaces around them do not count', () => {
    expect(bannerSchema(translator()).safeParse({ ...valid, cta_text: `  ${'c'.repeat(18)}  ` }).success).toBe(true);
  });

  it('works without a translator, on the shipped copy', () => {
    expect(messages(bannerSchema().safeParse({ ...valid, pod: '' }))).toEqual(['pod: Find the pod the banner is for.']);
  });

  it('sends every blank choice as none so the server uses its defaults', () => {
    expect(toBannerInput({ ...valid, pod: ' pod1 ', name: '   ' })).toEqual({
      pod: 'pod1',
      size: 'PORTRAIT',
      name: null,
      style: null,
      background_asset_id: null,
      photo_asset_id: null,
      logo_asset_ids: [],
      sticker_asset_id: null,
      headline: null,
      cta_text: null,
    });
  });

  it('sends what was chosen, trimmed, and no pod on an update', () => {
    const values = {
      ...valid,
      size: 'STORY' as const,
      name: ' Story ',
      style: 'CALM_WELLNESS' as const,
      background_asset_id: 'bg',
      photo_asset_id: 'ph',
      logo_asset_ids: ['l1', 'l2'],
      sticker_asset_id: 'st',
      headline: ' Sunset run ',
      cta_text: ' Join ',
    };
    expect(toBannerUpdate(values)).toEqual({
      size: 'STORY',
      name: 'Story',
      style: 'CALM_WELLNESS',
      background_asset_id: 'bg',
      photo_asset_id: 'ph',
      logo_asset_ids: ['l1', 'l2'],
      sticker_asset_id: 'st',
      headline: 'Sunset run',
      cta_text: 'Join',
    });
  });

  it('starts an edit from the saved choices, and from blanks when a choice was never made', () => {
    const template = { style: 'FESTIVE_BOLD' as const, background_asset_id: 'bg', photo_asset_id: null, logo_asset_ids: ['l1'], sticker_asset_id: null, headline: 'Hi', cta_text: '' };
    const values = bannerValuesOf({ pod_id: 'pod9', size: 'SQUARE', name: 'Square banner', template });
    expect(values).toEqual({
      pod: 'pod9',
      size: 'SQUARE',
      name: 'Square banner',
      style: 'FESTIVE_BOLD',
      background_asset_id: 'bg',
      photo_asset_id: '',
      logo_asset_ids: ['l1'],
      sticker_asset_id: '',
      headline: 'Hi',
      cta_text: '',
    });
    values.logo_asset_ids.push('l2');
    expect(template.logo_asset_ids).toEqual(['l1']);
    expect(bannerValuesOf({ pod_id: 'pod9', size: 'LANDSCAPE', name: 'Custom', template: null })).toEqual({ ...blankBannerValues(), pod: 'pod9', size: 'LANDSCAPE', name: 'Custom' });
    expect(bannerValuesOf({ pod_id: 'p', size: 'PORTRAIT', name: 'n', template: { ...template, style: null } }).style).toBe('');
  });
});

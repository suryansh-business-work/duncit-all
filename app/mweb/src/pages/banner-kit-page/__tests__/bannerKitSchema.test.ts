import { describe, expect, it } from 'vitest';
import { makeBannerKitSchema } from '../banner-kit-form/banner-kit.types';
import { previewBackground, toBannerKitValues } from '../banner-kit-form';
import type { BannerKitData } from '../queries';

/** The translator as a pass-through, so each refusal names its catalogue key. */
const t = (key: string) => key;

const KIT: BannerKitData = {
  logo_url: '',
  instagram_handle: 'duncit.events',
  collab_opt_in: false,
  photos: [
    { url: 'https://cdn/p1.jpg', caption: 'Front' },
    { url: 'https://cdn/p2.jpg', caption: '' },
  ],
  event_photos: [],
  tagline: 'Come as you are',
  bio: '',
  brand_color: '#1a2b3c',
  suggested_photos: ['https://cdn/s1.jpg', 'https://cdn/s2.jpg'],
};

describe('makeBannerKitSchema', () => {
  const schema = makeBannerKitSchema(t);
  const valid = toBannerKitValues(KIT);

  it('accepts the stored kit and an empty one', () => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(schema.safeParse({ ...valid, instagram_handle: '', brand_color: '' }).success).toBe(true);
  });

  it('accepts a pasted profile link as the handle', () => {
    expect(schema.safeParse({ ...valid, instagram_handle: 'https://www.instagram.com/duncit.events/?hl=en' }).success).toBe(true);
  });

  it.each([
    ['instagram_handle', 'not a handle!', 'shell.bannerKit.errors.handleInvalid'],
    ['brand_color', '#abc', 'shell.bannerKit.errors.colorInvalid'],
    ['brand_color', 'blue', 'shell.bannerKit.errors.colorInvalid'],
    ['tagline', 'x'.repeat(81), 'shell.bannerKit.errors.taglineMax'],
    ['bio', 'x'.repeat(401), 'shell.bannerKit.errors.bioMax'],
  ])('refuses %s = %j', (field, value, message) => {
    const result = schema.safeParse({ ...valid, [field]: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: [field], message });
  });

  it('keeps a tagline of exactly 80 and refuses a 13th photo or a 121-character caption', () => {
    expect(schema.safeParse({ ...valid, tagline: 'x'.repeat(80) }).success).toBe(true);
    const photo = { url: 'https://cdn/p.jpg', caption: '' };
    expect(schema.safeParse({ ...valid, photos: Array.from({ length: 13 }, () => photo) }).error?.issues[0].message).toBe('shell.bannerKit.errors.photosMax');
    expect(schema.safeParse({ ...valid, event_photos: [{ ...photo, caption: 'x'.repeat(121) }] }).error?.issues[0].message).toBe('shell.bannerKit.errors.captionMax');
  });
});

describe('banner kit helpers', () => {
  it('drops the suggestions and copies the photo lists', () => {
    const values = toBannerKitValues(KIT);
    expect(values).not.toHaveProperty('suggested_photos');
    expect(values.photos).toEqual(KIT.photos);
    expect(values.photos).not.toBe(KIT.photos);
  });

  it('paints the preview with a full colour only', () => {
    expect(previewBackground('#1a2b3c')).toBe('#1a2b3c');
    expect(previewBackground('#1a2')).toBe('primary.main');
    expect(previewBackground('')).toBe('primary.main');
  });
});

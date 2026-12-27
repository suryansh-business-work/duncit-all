import { z } from 'zod';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { StoreBanner, StoreBannerKind } from '../../../queries/banners';
import { ANIMATION_KEYS, DIRECTION_KEYS, ICON_KEYS, POSITION_KEYS, SPEED_KEYS, STYLE_KEYS, THEME_KEYS } from '../banner-copy';

/** A path of the store, or one ending in a star for every page under it. */
const PAGE = /^\/(?!\/)[\w\-/.]*\*?$/;

const oneOf = <K extends string>(keys: Readonly<Record<K, string>>) => z.enum(Object.keys(keys) as [K, ...K[]]);

interface Shape {
  kind: StoreBannerKind;
  style: string;
  text: string;
  link: string;
  link_label: string;
  terms_link: string;
  terms_label: string;
  heading: string;
  image_url: string;
  image_alt: string;
  starts_at: string;
  ends_at: string;
}

/** What each kind cannot do without: the same rules the server keeps. */
function missing(banner: Shape): (keyof Shape)[] {
  if (banner.kind === 'STRIP') {
    const terms: (keyof Shape)[] = [];
    if (banner.terms_link && !banner.terms_label) terms.push('terms_label');
    if (banner.terms_label && !banner.terms_link) terms.push('terms_link');
    return banner.text ? terms : ['text', ...terms];
  }
  if (banner.style === 'IMAGE') return (['image_url', 'image_alt'] as const).filter((field) => !banner[field]);
  const fields: (keyof Shape)[] = banner.heading ? [] : ['heading'];
  return banner.link && !banner.link_label ? [...fields, 'link_label'] : fields;
}

/** Mirrors the server's `StoreBannerInput`. */
export const makeBannerSchema = (t: Translate) => {
  const r = makeRules(t);
  return z
    .object({
      kind: z.enum(['STRIP', 'PAGE']),
      name: r.requiredText(80),
      is_active: z.boolean(),
      dismissible: z.boolean(),
      theme: oneOf(THEME_KEYS),
      text: r.optionalText(160),
      icon: oneOf(ICON_KEYS),
      link: r.storeLink(),
      link_label: r.optionalText(40),
      terms_link: r.storeLink(),
      terms_label: r.optionalText(40),
      animation: oneOf(ANIMATION_KEYS),
      marquee_speed: oneOf(SPEED_KEYS),
      marquee_direction: oneOf(DIRECTION_KEYS),
      pages: z.array(z.string()).refine((pages) => pages.every((page) => PAGE.test(page)), t('ecommPortal.banners.pagesInvalid')),
      position: oneOf(POSITION_KEYS),
      style: oneOf(STYLE_KEYS),
      heading: r.optionalText(120),
      body: r.optionalText(400),
      image_url: r.optionalHttpsUrl(),
      mobile_image_url: r.optionalHttpsUrl(),
      dark_image_url: r.optionalHttpsUrl(),
      dark_mobile_image_url: r.optionalHttpsUrl(),
      image_alt: r.optionalText(160),
      starts_at: z.string(),
      ends_at: z.string(),
    })
    .superRefine((banner, ctx) => {
      for (const field of missing(banner)) ctx.addIssue({ code: 'custom', path: [field], message: t('ecommPortal.form.required') });
      if (banner.starts_at && banner.ends_at && banner.ends_at <= banner.starts_at) {
        ctx.addIssue({ code: 'custom', path: ['ends_at'], message: t('ecommPortal.homePage.endsAfterStart') });
      }
    });
};

export type BannerValues = z.infer<ReturnType<typeof makeBannerSchema>>;

const blank = (kind: StoreBannerKind): BannerValues => ({
  kind,
  name: '',
  is_active: true,
  dismissible: true,
  theme: 'INK',
  text: '',
  icon: 'NONE',
  link: '',
  link_label: '',
  terms_link: '',
  terms_label: '',
  animation: 'NONE',
  marquee_speed: 'NORMAL',
  marquee_direction: 'LEFT',
  pages: [],
  position: 'TOP',
  style: 'PLAIN',
  heading: '',
  body: '',
  image_url: '',
  mobile_image_url: '',
  dark_image_url: '',
  dark_mobile_image_url: '',
  image_alt: '',
  starts_at: '',
  ends_at: '',
});

export const toBannerValues = (banner: StoreBanner | null, kind: StoreBannerKind): BannerValues => {
  if (!banner) return blank(kind);
  const { id: _id, sort_order: _order, ...values } = banner;
  return { ...values, starts_at: banner.starts_at ?? '', ends_at: banner.ends_at ?? '' };
};

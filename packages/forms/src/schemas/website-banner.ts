import { z } from 'zod';
import { HTTPS_URL } from '@duncit/regex';
import type { Translate } from './translate';

/**
 * Website portal › Banners: a top strip or a page banner, as its form sends it.
 * The server twin is websiteExperience/banners/wxBanner.validator.ts: the same
 * lists, limits and rules. Which hosts a link may reach is the server's to say.
 */

export const BANNER_KINDS = ['STRIP', 'PAGE'] as const;
export const BANNER_SITES = ['MAIN', 'EARNWITH', 'ADS', 'PARTNERS'] as const;
export const BANNER_POSITIONS = ['TOP', 'MIDDLE', 'BOTTOM'] as const;
export const BANNER_THEMES = ['BRAND', 'SUNSET', 'ROYAL', 'OCEAN', 'FOREST', 'GOLD', 'MIDNIGHT', 'SITE'] as const;
export const STRIP_ICONS = ['NONE', 'GIFT', 'OFFER', 'MEGAPHONE', 'STAR', 'BOLT', 'CELEBRATION', 'PERCENT', 'ROCKET', 'INFO'] as const;
export const STRIP_ANIMATIONS = ['NONE', 'MARQUEE', 'PULSE', 'SHINE', 'BOUNCE'] as const;
export const MARQUEE_SPEEDS = ['SLOW', 'NORMAL', 'FAST'] as const;
export const MARQUEE_DIRECTIONS = ['LEFT', 'RIGHT'] as const;
export const PAGE_BANNER_STYLES = ['PLAIN', 'IMAGE'] as const;

export type BannerKind = (typeof BANNER_KINDS)[number];

export const WEBSITE_BANNER_LIMITS = { name: 80, text: 160, heading: 120, body: 400, label: 40, alt: 160, url: 1000, pages: 30, priority: 9999 } as const;

export interface WebsiteBannerMessages {
  nameRequired: string;
  tooLong: string;
  sitesRequired: string;
  priority: string;
  link: string;
  image: string;
  page: string;
  pagesTooMany: string;
  textRequired: string;
  termsLabelRequired: string;
  termsUrlRequired: string;
  headingRequired: string;
  linkLabelRequired: string;
  imageRequired: string;
  altRequired: string;
}

const P = 'websiteApp.banners.form.errors';

/** The form's sentences, from `websiteApp.banners.form.errors.*`. */
export const websiteBannerMessages = (t: Translate): WebsiteBannerMessages => ({
  nameRequired: t(`${P}.nameRequired`),
  tooLong: t(`${P}.tooLong`),
  sitesRequired: t(`${P}.sitesRequired`),
  priority: t(`${P}.priority`, { vars: { max: WEBSITE_BANNER_LIMITS.priority } }),
  link: t(`${P}.link`),
  image: t(`${P}.image`),
  page: t(`${P}.page`),
  pagesTooMany: t(`${P}.pagesTooMany`, { vars: { max: WEBSITE_BANNER_LIMITS.pages } }),
  textRequired: t(`${P}.textRequired`),
  termsLabelRequired: t(`${P}.termsLabelRequired`),
  termsUrlRequired: t(`${P}.termsUrlRequired`),
  headingRequired: t(`${P}.headingRequired`),
  linkLabelRequired: t(`${P}.linkLabelRequired`),
  imageRequired: t(`${P}.imageRequired`),
  altRequired: t(`${P}.altRequired`),
});

const hasBlank = (value: string): boolean => [...value].some((char) => char.trim() === '');
/** A path on the site, or a full https address: what a website may open. */
const isLinkShape = (value: string): boolean => value === '' || (!hasBlank(value) && (value.startsWith('/') || HTTPS_URL.test(value)));
/** A path or a path pattern: it starts with / and holds no spaces, query or anchor. */
export const isBannerPagePattern = (value: string): boolean => value.startsWith('/') && !hasBlank(value) && ![...value].some((char) => '?#'.includes(char));

export const makeWebsiteBannerSchema = (m: WebsiteBannerMessages) => {
  const L = WEBSITE_BANNER_LIMITS;
  const words = (max: number) => z.string().trim().max(max, m.tooLong);
  const link = z.string().trim().max(L.url, m.tooLong).refine(isLinkShape, m.link);
  const image = z
    .string()
    .trim()
    .max(L.url, m.tooLong)
    .refine((value) => value === '' || HTTPS_URL.test(value), m.image);
  return z
    .object({
      kind: z.enum(BANNER_KINDS),
      name: z.string().trim().min(1, m.nameRequired).max(L.name, m.tooLong),
      sites: z.array(z.enum(BANNER_SITES)).min(1, m.sitesRequired),
      priority: z.number(m.priority).int(m.priority).min(0, m.priority).max(L.priority, m.priority),
      enabled: z.boolean(),
      dismissible: z.boolean(),
      theme: z.enum(BANNER_THEMES),
      link_url: link,
      link_label: words(L.label),
      text: words(L.text),
      icon: z.enum(STRIP_ICONS),
      terms_url: link,
      terms_label: words(L.label),
      animation: z.enum(STRIP_ANIMATIONS),
      marquee_speed: z.enum(MARQUEE_SPEEDS),
      marquee_direction: z.enum(MARQUEE_DIRECTIONS),
      pages: z.array(z.string().trim().refine(isBannerPagePattern, m.page)).max(L.pages, m.pagesTooMany),
      position: z.enum(BANNER_POSITIONS),
      style: z.enum(PAGE_BANNER_STYLES),
      heading: words(L.heading),
      body: words(L.body),
      image_desktop: image,
      image_mobile: image,
      image_alt: words(L.alt),
    })
    .superRefine((banner, ctx) => {
      const need = (ok: boolean, path: string, message: string) => {
        if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
      };
      if (banner.kind === 'STRIP') {
        need(banner.text !== '', 'text', m.textRequired);
        need(banner.terms_url === '' || banner.terms_label !== '', 'terms_label', m.termsLabelRequired);
        need(banner.terms_label === '' || banner.terms_url !== '', 'terms_url', m.termsUrlRequired);
        return;
      }
      if (banner.style === 'IMAGE') {
        need(banner.image_desktop !== '', 'image_desktop', m.imageRequired);
        need(banner.image_alt !== '', 'image_alt', m.altRequired);
        return;
      }
      need(banner.heading !== '', 'heading', m.headingRequired);
      need(banner.link_url === '' || banner.link_label !== '', 'link_label', m.linkLabelRequired);
    });
};

export type WebsiteBannerValues = z.infer<ReturnType<typeof makeWebsiteBannerSchema>>;

/** A new banner of a kind: switched off, closable, on the main website. */
export const websiteBannerDefaults = (kind: BannerKind): WebsiteBannerValues => ({
  kind,
  name: '',
  sites: ['MAIN'],
  priority: 0,
  enabled: false,
  dismissible: true,
  theme: 'BRAND',
  link_url: '',
  link_label: '',
  text: '',
  icon: kind === 'STRIP' ? 'GIFT' : 'NONE',
  terms_url: '',
  terms_label: '',
  animation: 'NONE',
  marquee_speed: 'NORMAL',
  marquee_direction: 'LEFT',
  pages: [],
  position: 'TOP',
  style: 'PLAIN',
  heading: '',
  body: '',
  image_desktop: '',
  image_mobile: '',
  image_alt: '',
});

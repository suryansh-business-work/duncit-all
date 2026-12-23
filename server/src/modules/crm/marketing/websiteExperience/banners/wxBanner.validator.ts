import { z } from 'zod';
import { optionalHttpsUrl } from '@modules/support/tutorial/tutorial.validator';
import { normalizePattern } from '../shared/wx.sites';
import { WX_SITES } from '../shared/wx.types';
import {
  BANNER_KINDS,
  BANNER_LIMITS as L,
  BANNER_POSITIONS,
  BANNER_THEMES,
  MARQUEE_DIRECTIONS,
  MARQUEE_SPEEDS,
  PAGE_BANNER_STYLES,
  STRIP_ANIMATIONS,
  STRIP_ICONS,
} from './wxBanner.types';

/**
 * A banner as the Website portal (or an MCP agent) sends it: the whole record
 * every time. The twin of `@duncit/forms/schemas` website-banner, mirrored here
 * rather than imported. Whether a link may be opened is asked of the
 * website-experience link rules afterwards (wxBanner.service).
 */

const words = (max: number) => z.string().trim().max(max, `At most ${max} characters`).default('');
const link = z.string().trim().max(L.url, `A link is at most ${L.url} characters`).default('');
const image = (what: string) => link.refine(optionalHttpsUrl, `${what} must be an https link`);
/** A path or a path pattern: it starts with / and holds no spaces, query or anchor. */
const isPagePattern = (value: string): boolean => value.startsWith('/') && ![...value].some((char) => ' \t?#'.includes(char));

export const bannerInputSchema = z
  .object({
    kind: z.enum(BANNER_KINDS),
    name: z.string().trim().min(1, 'Give the banner a name').max(L.name, `The name is at most ${L.name} characters`),
    sites: z
      .array(z.enum(WX_SITES))
      .min(1, 'Pick at least one website')
      .transform((sites) => [...new Set(sites)]),
    priority: z.number().int('The priority is a whole number').min(0, 'The priority is 0 or more').max(L.priority, `The priority is at most ${L.priority}`).default(0),
    enabled: z.boolean().default(false),
    dismissible: z.boolean().default(true),
    theme: z.enum(BANNER_THEMES).default('BRAND'),
    link_url: link,
    link_label: words(L.label),
    text: words(L.text),
    icon: z.enum(STRIP_ICONS).default('NONE'),
    terms_url: link,
    terms_label: words(L.label),
    animation: z.enum(STRIP_ANIMATIONS).default('NONE'),
    marquee_speed: z.enum(MARQUEE_SPEEDS).default('NORMAL'),
    marquee_direction: z.enum(MARQUEE_DIRECTIONS).default('LEFT'),
    pages: z
      .array(z.string().trim().refine(isPagePattern, 'A page is a path like / or /blog, or /blog/* for every page under it').transform(normalizePattern))
      .max(L.pages, `At most ${L.pages} pages`)
      .default([]),
    position: z.enum(BANNER_POSITIONS).default('TOP'),
    style: z.enum(PAGE_BANNER_STYLES).default('PLAIN'),
    heading: words(L.heading),
    body: words(L.body),
    image_desktop: image('The desktop picture'),
    image_mobile: image('The phone picture'),
    image_alt: words(L.alt),
  })
  .superRefine((banner, ctx) => {
    const need = (ok: boolean, path: string, message: string) => {
      if (!ok) ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (banner.kind === 'STRIP') {
      need(banner.text !== '', 'text', 'Write the strip’s text');
      need(banner.terms_url === '' || banner.terms_label !== '', 'terms_label', 'Name the terms link, for example “T&C apply”');
      need(banner.terms_label === '' || banner.terms_url !== '', 'terms_url', 'Add the terms page link, or clear its name');
      return;
    }
    if (banner.style === 'IMAGE') {
      need(banner.image_desktop !== '', 'image_desktop', 'Choose the banner picture');
      need(banner.image_alt !== '', 'image_alt', 'Describe the picture for people who cannot see it');
      return;
    }
    need(banner.heading !== '', 'heading', 'Write the banner’s heading');
    need(banner.link_url === '' || banner.link_label !== '', 'link_label', 'Name the button');
  });

export type BannerInput = z.infer<typeof bannerInputSchema>;

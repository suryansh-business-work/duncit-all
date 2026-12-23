import { BANNER_LIMITS as L } from '@modules/crm/marketing/websiteExperience/banners/wxBanner.types';
import type { ArgDoc, FieldDocs } from '../field-docs';

/** Website portal › Banners: top strips and page banners on duncit.com, earnwith, ads and partners. */

const ID = 'The banner’s id, from websiteBanners.';

const INPUT: Readonly<Record<string, string | ArgDoc>> = {
  'input.name': { text: 'Its name in the Website portal’s table. Visitors never see it.', minLength: 1, maxLength: L.name },
  'input.priority': { text: `Higher shows first when several stack, 0 to ${L.priority}.`, minimum: 0, maximum: L.priority },
  'input.dismissible': 'Whether visitors may close it with its cross; a closed one stays hidden for them for a day.',
  'input.icon': 'TOP STRIP: the small icon before the text, or NONE.',
  'input.marquee_speed': 'TOP STRIP with animation MARQUEE: how fast the text scrolls.',
  'input.marquee_direction': 'TOP STRIP with animation MARQUEE: the way the text scrolls.',
  'input.text': { text: 'TOP STRIP: the offer line visitors read, e.g. “First 3 months free, 0% commission”. Required for a strip.', maxLength: L.text },
  'input.link_url': { text: 'Optional link: a path such as /join or an https link. Visits through it carry the banner’s tracking id.', maxLength: L.url },
  'input.link_label': { text: 'The link’s words. A page banner’s button needs them; a strip without them makes its whole text the link.', maxLength: L.label },
  'input.terms_url': { text: 'TOP STRIP: optional terms & conditions page, a path or an https link. Needs terms_label.', maxLength: L.url },
  'input.terms_label': { text: 'TOP STRIP: the terms link’s words, e.g. “T&C apply”. Needs terms_url.', maxLength: L.label },
  'input.pages[]': { text: 'PAGE BANNER: a path such as / or /blog, or /blog/* for every page under it. None means every page.', maxLength: L.url },
  'input.heading': { text: 'PAGE BANNER, PLAIN: its heading. Required for a plain banner.', maxLength: L.heading },
  'input.body': { text: 'PAGE BANNER, PLAIN: a line or two under the heading.', maxLength: L.body },
  'input.image_desktop': { text: 'PAGE BANNER, IMAGE: the https picture shown on wide screens. Required for an image banner.', maxLength: L.url },
  'input.image_mobile': { text: 'PAGE BANNER, IMAGE: an https picture for phones; left out, the desktop one is used.', maxLength: L.url },
  'input.image_alt': { text: 'PAGE BANNER, IMAGE: what the picture says, for people who cannot see it. Required for an image banner.', maxLength: L.alt },
};

export const WEBSITE_BANNER_DOCS: FieldDocs = {
  'QUERY:websiteBanners': {
    summary:
      'Website portal › Banners: every top strip (kind STRIP) or page banner (kind PAGE), highest priority first, each with its tracking id and what the websites counted: impressions, clicks, link clicks, T&C clicks, closes and CTR. Counts include only visitors who allowed analytics.',
    args: { days: { text: 'How many days back the counts reach, 7 to 400. Left out, 30.', minimum: 7, maximum: 400 } },
  },
  'MUTATION:createWebsiteBanner': {
    summary:
      'Website portal › Banners: makes a top strip or a page banner with its own tracking id. Make it switched off (enabled false) unless the user asked for it to go live now; it shows on the chosen websites at once when on.',
    args: INPUT,
  },
  'MUTATION:updateWebsiteBanner': {
    summary: 'Saves the whole banner again (send every field, read it first with websiteBanners). Its kind and tracking id never change. A banner that is on changes on the websites at once.',
    args: { id: ID, ...INPUT },
  },
  'MUTATION:setWebsiteBannerEnabled': { args: { id: ID, enabled: 'true shows it on its websites at once; false takes it off.' } },
  'MUTATION:setWebsiteBannerPriority': { args: { id: ID, priority: { text: `0 to ${L.priority}; higher shows first.`, minimum: 0, maximum: L.priority } } },
  'MUTATION:deleteWebsiteBanner': { args: { id: ID } },
};

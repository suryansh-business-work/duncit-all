import type { BannerRow, BannerSite } from '../../src/pages/website/banners/queries';

/** A top strip as `websiteBanners` returns it, switched off with nothing counted. */
export const makeBanner = (over: Partial<BannerRow> = {}): BannerRow & { __typename: 'WebsiteBanner' } => ({
  __typename: 'WebsiteBanner',
  id: 'b1',
  kind: 'STRIP',
  track_id: 'TS-ABC234',
  name: 'Launch offer',
  sites: ['PARTNERS'],
  priority: 5,
  enabled: false,
  dismissible: true,
  theme: 'SUNSET',
  link_url: '/join',
  link_label: 'Claim now',
  text: 'First 3 months free, 0% commission',
  icon: 'GIFT',
  terms_url: '/terms',
  terms_label: 'T&C apply',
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
  figures: { impressions: 200, clicks: 9, link_clicks: 7, terms_clicks: 2, dismissals: 4, ctr: 4.5 },
  ...over,
});

/** A page banner on the blog's posts. */
export const makePageBanner = (over: Partial<BannerRow> = {}) =>
  makeBanner({ id: 'p1', kind: 'PAGE', track_id: 'PB-XYZ789', name: 'Blog host banner', sites: ['MAIN'], pages: ['/blog/*'], position: 'MIDDLE', heading: 'Host with Duncit', text: '', icon: 'NONE', terms_url: '', terms_label: '', link_label: 'Start', ...over });

/** The websites and their pages, as `websiteBannerSites` returns them. */
export const bannerSites = (): (BannerSite & { __typename: 'WebsiteBannerSite' })[] => [
  { __typename: 'WebsiteBannerSite', site: 'MAIN', name: 'duncit.com', pages: [{ path: '/', label: 'Home' }, { path: '/blog/*', label: 'Blog posts' }] },
  { __typename: 'WebsiteBannerSite', site: 'EARNWITH', name: 'Earn with Duncit', pages: [{ path: '/', label: 'Home' }] },
  { __typename: 'WebsiteBannerSite', site: 'ADS', name: 'Duncit Ads', pages: [] },
  { __typename: 'WebsiteBannerSite', site: 'PARTNERS', name: 'Duncit Partners', pages: [{ path: '/', label: 'Home' }, { path: '/pricing', label: 'Pricing' }] },
];

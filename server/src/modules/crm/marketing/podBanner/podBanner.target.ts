import { loadPodBannerData } from '../podPromo/podPromo.pod';
import { loadCopy } from '../podPromo/podPromo.copy';
import { templateCopy } from '../podPromo/banner/banner.copy';
import { BANNER_FAMILIES, SLIDE_MARGIN, type FontRole } from '../podPromo/banner/banner.theme';
import { BANNER_STYLES } from '../podPromo/podPromo.types';
import { resolveBannerPod } from './podBanner.link';
import { POD_BANNER_DIMENSIONS, type PodBannerSize } from './podBanner.types';

/**
 * What a banner may say about a pod, and the canvas it is drawn on. The
 * words come from the same template the Pod Promos carousel uses — the date,
 * time and price formatted in the admin time zone and in rupees — so a layout
 * an AI chat writes states exactly what the pod states and nothing else.
 */
export async function bannerTarget(link: string) {
  const data = await loadPodBannerData(await resolveBannerPod(link, 'link'));
  // A read never makes a tracking link, so the page address stands in for the (unused) printed link.
  const copy = templateCopy(data, await loadCopy(), { trackingUrl: data.url });
  return {
    pod_id: data.id,
    title: data.title,
    starts_at: data.start.toISOString(),
    club_name: data.club_name,
    city_name: data.city_name,
    category_names: data.category_names,
    pod_url: data.url,
    kicker: copy.kicker,
    weekday: copy.weekday,
    date: copy.date,
    time: copy.time,
    place: copy.place,
    price: copy.price,
    about: copy.about,
    includes: copy.includes,
    photo_urls: data.photo_urls,
    venue_name: data.venue?.name ?? '',
    host_name: data.host?.name ?? '',
    has_venue_logo: !!data.venue?.kit.logo_url,
    has_host_logo: !!data.host?.kit.logo_url,
  };
}

/** The bundled typefaces, by the role a layout names them with. */
export const BANNER_FONTS: readonly { role: FontRole; name: string; note: string }[] = [
  { role: 'display', name: 'Anton', note: 'Tall condensed capitals for big titles.' },
  { role: 'serif', name: 'DM Serif Display', note: 'An elegant serif for titles.' },
  { role: 'sans', name: 'Quicksand Medium', note: 'A rounded sans for body text.' },
  { role: 'sans_bold', name: 'Quicksand Bold', note: 'A rounded sans for labels, prices and buttons.' },
];

export function bannerCanvas(size: PodBannerSize) {
  const { width, height } = POD_BANNER_DIMENSIONS[size];
  return {
    size,
    width,
    height,
    safe_margin: SLIDE_MARGIN,
    fonts: BANNER_FONTS,
    palettes: BANNER_STYLES.map((style) => {
      const [palette] = BANNER_FAMILIES[style].palettes;
      return { style, bg: palette.bg, surface: palette.surface, ink: palette.ink, muted: palette.muted, accent: palette.accent, accent_ink: palette.accent_ink };
    }),
  };
}

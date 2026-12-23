import type { Draw } from '../stage';
import type { WxItem } from '../types';
import { announcementBar, countdownBar, greetingStrip } from './bars';
import { countdownBanner, formBanner, greetingText, illustration, inlineBanner, inlineButton, videoBanner } from './banners';
import { background, confetti, cornerDecoration, festiveIcons, floatingElements, footerDecoration, headerArtwork, headerGarland, heroArtwork, occasionBadge } from './decorations';
import { formPopup, popup, takeover } from './dialogs';
import { floatingButton, slideInCard, stickyBottomBar } from './floating';
import { heroBanner, videoHero } from './hero';
import { landingPage } from './landing';
import { accentColors, logoVariant, themeOverride } from './theme';
import { offerStrip, pageBanner } from './website-banners';

/** A component by type; by type and place where the place decides what it looks like. */
const COMPONENTS: Readonly<Record<string, Draw>> = {
  // Campaigns
  ANNOUNCEMENT_BAR: announcementBar,
  HERO_BANNER: heroBanner,
  PROMO_POPUP: popup,
  EXIT_INTENT_POPUP: popup,
  FLOATING_CTA: floatingButton,
  INLINE_BANNER: inlineBanner,
  COUNTDOWN_BANNER: countdownBanner,
  'COUNTDOWN_BANNER@TOP_BAR': countdownBar,
  STICKY_BOTTOM_BAR: stickyBottomBar,
  LEAD_FORM: formBanner,
  'LEAD_FORM@POPUP': formPopup,
  SLIDE_IN_CARD: slideInCard,
  VIDEO_BANNER: videoBanner,
  'VIDEO_BANNER@HERO': videoHero,
  TAKEOVER: takeover,
  LANDING_PAGE: landingPage,
  // Occasions: decoration
  GREETING_STRIP: greetingStrip,
  FESTIVE_BAR: announcementBar,
  HEADER_GARLAND: headerGarland,
  HEADER_ARTWORK: headerArtwork,
  BACKGROUND: background,
  FOOTER_DECORATION: footerDecoration,
  CORNER_DECORATION: cornerDecoration,
  CONFETTI: confetti,
  FLOATING_ELEMENTS: floatingElements,
  FESTIVE_ICONS: festiveIcons,
  SEASONAL_ILLUSTRATION: illustration,
  // Occasions: branding
  THEME_OVERRIDE: themeOverride,
  ACCENT_COLORS: accentColors,
  LOGO_VARIANT: logoVariant,
  HERO_ARTWORK: heroArtwork,
  GREETING_TEXT: greetingText,
  SEASONAL_BANNER: inlineBanner,
  OCCASION_BADGE: occasionBadge,
  // Occasions: something to do
  GREETING_POPUP: popup,
  CELEBRATION_CARD: slideInCard,
  OCCASION_COUNTDOWN: countdownBanner,
  'OCCASION_COUNTDOWN@TOP_BAR': countdownBar,
  OCCASION_CTA: inlineButton,
  'OCCASION_CTA@FLOATING': floatingButton,
  CELEBRATION_PAGE: landingPage,
  // Website portal › Banners
  OFFER_STRIP: offerStrip,
  PAGE_BANNER: pageBanner,
};

const DRAWN: ReadonlyMap<string, Draw> = new Map(Object.entries(COMPONENTS));

/** How an item is drawn; undefined for a type this build does not know (a newer server). */
export const drawOf = (item: Pick<WxItem, 'type' | 'placement'>): Draw | undefined => DRAWN.get(`${item.type}@${item.placement}`) ?? DRAWN.get(item.type);

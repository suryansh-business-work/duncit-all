import type { WebsiteOccasionComponentType, WebsiteOccasionRecurrence } from '@duncit/gql-types';

/** The words only occasions have, as Localization keys written out in full. */

export const RECURRENCES = ['NONE', 'ANNUAL', 'CUSTOM'] as const satisfies readonly WebsiteOccasionRecurrence[];

export const COMPONENT_TYPES = [
  'GREETING_STRIP',
  'FESTIVE_BAR',
  'HEADER_GARLAND',
  'HEADER_ARTWORK',
  'BACKGROUND',
  'FOOTER_DECORATION',
  'CORNER_DECORATION',
  'CONFETTI',
  'FLOATING_ELEMENTS',
  'FESTIVE_ICONS',
  'SEASONAL_ILLUSTRATION',
  'THEME_OVERRIDE',
  'ACCENT_COLORS',
  'LOGO_VARIANT',
  'HERO_ARTWORK',
  'GREETING_TEXT',
  'SEASONAL_BANNER',
  'OCCASION_BADGE',
  'GREETING_POPUP',
  'CELEBRATION_CARD',
  'OCCASION_COUNTDOWN',
  'OCCASION_CTA',
  'CELEBRATION_PAGE',
] as const satisfies readonly WebsiteOccasionComponentType[];

export const RECURRENCE_LABEL: Readonly<Record<WebsiteOccasionRecurrence, string>> = {
  NONE: 'marketing.websiteOccasions.recurrence.none',
  ANNUAL: 'marketing.websiteOccasions.recurrence.annual',
  CUSTOM: 'marketing.websiteOccasions.recurrence.custom',
};

export const RECURRENCE_HINT: Readonly<Record<WebsiteOccasionRecurrence, string>> = {
  NONE: 'marketing.websiteOccasions.recurrence.noneHint',
  ANNUAL: 'marketing.websiteOccasions.recurrence.annualHint',
  CUSTOM: 'marketing.websiteOccasions.recurrence.customHint',
};

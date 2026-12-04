import type { Translate } from './format';

/** The event categories the registry files events under. Written out for the localization gate. */
export const CATEGORY_LABEL: Readonly<Record<string, string>> = {
  VISIBILITY: 'analytics.clickstream.category.visibility',
  INTERACTION: 'analytics.clickstream.category.interaction',
  SCROLL: 'analytics.clickstream.category.scroll',
  NAVIGATION: 'analytics.clickstream.category.navigation',
  FORM: 'analytics.clickstream.category.form',
  SEARCH: 'analytics.clickstream.category.search',
  LIFECYCLE: 'analytics.clickstream.category.lifecycle',
  FRUSTRATION: 'analytics.clickstream.category.frustration',
  PERFORMANCE: 'analytics.clickstream.category.performance',
  BUSINESS: 'analytics.clickstream.category.business',
};

export const CATEGORIES = Object.keys(CATEGORY_LABEL);

/** A category's words; an unknown one reads as itself. */
export const categoryLabel = (key: string, t: Translate) => (CATEGORY_LABEL[key] ? t(CATEGORY_LABEL[key]) : key);

/** Clickstream platforms: the member apps and the CRM app. */
export const CLICKSTREAM_PLATFORMS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'android', label: 'analytics.product.platform.android' },
  { value: 'ios', label: 'analytics.product.platform.ios' },
  { value: 'web', label: 'analytics.product.platform.web' },
  { value: 'mweb', label: 'analytics.product.platform.mweb' },
  { value: 'crm_android', label: 'analytics.clickstream.platform.crmAndroid' },
  { value: 'crm_ios', label: 'analytics.clickstream.platform.crmIos' },
];

/** A platform's words, CRM app included; an unknown value reads as itself. */
export function platformLabel(value: string, t: Translate): string {
  const option = CLICKSTREAM_PLATFORMS.find((one) => one.value === value);
  return option ? t(option.label) : value;
}

/** The kinds of touch a heatmap can show. */
export const HEATMAP_KINDS = ['TAP', 'RAGE', 'DEAD', 'GESTURE', 'ERROR'] as const;
export type HeatmapKind = (typeof HEATMAP_KINDS)[number];

export const HEATMAP_KIND_LABEL: Readonly<Record<HeatmapKind, string>> = {
  TAP: 'analytics.clickstream.heatmaps.kindTap',
  RAGE: 'analytics.clickstream.heatmaps.kindRage',
  DEAD: 'analytics.clickstream.heatmaps.kindDead',
  GESTURE: 'analytics.clickstream.heatmaps.kindGesture',
  ERROR: 'analytics.clickstream.heatmaps.kindError',
};

/** OBSERVED is a measured fact; INFERRED is a reading of one. */
export const BASIS_LABEL: Readonly<Record<string, string>> = {
  OBSERVED: 'analytics.clickstream.basis.observed',
  INFERRED: 'analytics.clickstream.basis.inferred',
};

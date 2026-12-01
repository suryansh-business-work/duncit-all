import type { Translate } from '@duncit/shell';
import { COMPONENT_LABEL } from '../copy/component-copy';
import { DEVICE_LABEL, SITE_LABEL, wordOf } from '../copy/words';

/** What a set of figures is split by. */
export type Slice = 'record' | 'site' | 'page' | 'device' | 'component' | 'variant';

interface Figure {
  key: string;
  label: string;
}

/** An address the websites have no page for. */
const OTHER_PAGE = 'OTHER';
const AFTER_NAME = ': ';

/** `Diwali: PROMO_POPUP`, or the type alone, with the type in the console's words. */
function componentName(t: Translate, label: string): string {
  const at = label.lastIndexOf(AFTER_NAME);
  if (at === -1) return wordOf(t, COMPONENT_LABEL, label);
  return `${label.slice(0, at)}${AFTER_NAME}${wordOf(t, COMPONENT_LABEL, label.slice(at + AFTER_NAME.length))}`;
}

/** A slice in the console's own words where it has them; the server's otherwise. */
export function sliceName(t: Translate, slice: Slice, { key, label }: Figure): string {
  if (slice === 'site' && Object.hasOwn(SITE_LABEL, key)) return wordOf(t, SITE_LABEL, key);
  if (slice === 'device' && Object.hasOwn(DEVICE_LABEL, key)) return wordOf(t, DEVICE_LABEL, key);
  if (slice === 'component') return componentName(t, label || key);
  if (slice === 'page' && key === OTHER_PAGE) return t('marketing.websiteExperience.analytics.otherPage');
  return label || key;
}

/** More than this is a list to read, not a chart to look at. */
export const CHART_ROWS = 10;

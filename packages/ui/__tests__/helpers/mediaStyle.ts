/**
 * What an element is styled with under one media query. jsdom lays nothing out
 * and has no viewport, so a responsive `sx` value is read from the stylesheet
 * Emotion wrote for it.
 */
const squash = (query: string) => query.replace(/\s/g, '');

export function mediaStyle(element: Element, media: string, property: string): string {
  const rules = Array.from(document.styleSheets).flatMap((sheet) => Array.from(sheet.cssRules));
  let value = '';
  for (const rule of rules) {
    if (!('media' in rule) || squash((rule as CSSMediaRule).media.mediaText) !== squash(media)) continue;
    for (const inner of Array.from((rule as CSSMediaRule).cssRules) as CSSStyleRule[]) {
      if (element.matches(inner.selectorText)) value = inner.style.getPropertyValue(property) || value;
    }
  }
  return value;
}

/** MUI's default `theme.breakpoints` as the stylesheet spells them. */
export const PHONE = '(max-width:599.95px)';
export const FROM_XS = '(min-width:0px)';
export const FROM_SM = '(min-width:600px)';

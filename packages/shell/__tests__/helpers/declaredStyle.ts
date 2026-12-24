/**
 * What the style sheets declare for an element, read from the CSS rules the
 * styling engine wrote into the document. jsdom's computed style drops values
 * it cannot parse (`calc()`, a text shadow), and `toHaveStyle` then compares
 * two empty strings and passes; this reads the raw declaration instead.
 */
function declaredIn(rules: CSSRuleList, element: Element, property: string, media: RegExp | null): string {
  let value = '';
  for (const rule of Array.from(rules)) {
    if ('media' in rule && 'cssRules' in rule) {
      // A media rule only counts when the caller asked for that query.
      const group = rule as CSSMediaRule;
      if (media?.test(group.media.mediaText)) value = declaredIn(group.cssRules, element, property, null) || value;
      continue;
    }
    if (!('selectorText' in rule)) continue;
    const style = rule as CSSStyleRule;
    try {
      if (!element.matches(style.selectorText)) continue;
    } catch {
      // A selector jsdom cannot evaluate (a pseudo-class it lacks) never styles the element here.
      continue;
    }
    const declared = style.style.getPropertyValue(property);
    if (declared) value = declared;
  }
  return value;
}

export function declaredStyle(element: Element, property: string): string {
  let value = '';
  for (const sheet of Array.from(document.styleSheets)) value = declaredIn(sheet.cssRules, element, property, null) || value;
  return value;
}

/** What is declared for the element inside the media queries that match `media` (a breakpoint's rule), e.g. `/min-width:\s*600px/`. */
export function declaredInMedia(element: Element, property: string, media: RegExp): string {
  let value = '';
  for (const sheet of Array.from(document.styleSheets)) value = declaredIn(sheet.cssRules, element, property, media) || value;
  return value;
}

/**
 * A value as the style sheet will hold it. jsdom writes `#fff` as `rgb(255, 255, 255)` and
 * `calc(0.9 * 1rem)` as `calc(0.9rem)`, so an expectation built from the theme is
 * passed through the same parser before it is compared with what was declared.
 */
export function asDeclared(property: string, value: string): string {
  const probe = document.createElement('div');
  probe.style.setProperty(property, value);
  const parsed = probe.style.getPropertyValue(property);
  // A value the parser drops would read as empty on both sides and pass without proving anything.
  if (!parsed) throw new Error('jsdom cannot parse "' + value + '" for ' + property);
  return parsed;
}

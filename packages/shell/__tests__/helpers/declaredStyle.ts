/**
 * What the style sheets declare for an element, read from the CSS rules the
 * styling engine wrote into the document. jsdom's computed style drops values
 * it cannot parse (`calc()`, a text shadow), and `toHaveStyle` then compares
 * two empty strings and passes; this reads the raw declaration instead.
 */
export function declaredStyle(element: Element, property: string): string {
  let value = '';
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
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
  }
  return value;
}

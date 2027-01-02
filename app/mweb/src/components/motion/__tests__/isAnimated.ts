/** Whether a stylesheet rule on the page gives this element an animation. */
export const isAnimated = (element: Element): boolean =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .some(
      (rule) =>
        'selectorText' in rule &&
        rule.cssText.includes('animation:') &&
        element.matches((rule as CSSStyleRule).selectorText),
    );

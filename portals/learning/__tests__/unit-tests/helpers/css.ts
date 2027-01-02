/**
 * The rule MUI wrote for an element from one breakpoint up. jsdom applies no
 * media queries, so a responsive style can only be read from the stylesheet.
 */
export function cssFrom(element: Element, minWidth: number): string {
  const name = [...element.classList].find((value) => value.startsWith('css-'));
  const sheet = [...document.querySelectorAll('style')]
    .map((style) => style.textContent ?? '')
    .join('')
    .replaceAll(/\s+/g, '');
  const blocks = sheet.matchAll(new RegExp(`@media\\(min-width:${minWidth}px\\)\\{\\.${name}\\{([^}]*)\\}`, 'g'));
  return [...blocks].map((block) => block[1]).join('');
}

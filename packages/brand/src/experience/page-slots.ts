import type { Disposer, WxPlacement } from './types';

/**
 * The three places Website portal › Banners may use on any page: the top of the
 * page's main content (just below the header), between its sections, and the
 * end of it (just above the footer). Every page of the four websites has one
 * `<main>`, so these are made here instead of in each page's markup. An empty
 * slot takes no room (`.wx-slot` is `display: contents`).
 */

export const PAGE_SLOTS = ['PAGE_TOP', 'PAGE_MIDDLE', 'PAGE_BOTTOM'] as const satisfies readonly WxPlacement[];

/** How far a lone wrapper is followed down to find the page's sections. */
const MAX_DEPTH = 3;

function slot(name: (typeof PAGE_SLOTS)[number]): HTMLElement {
  const element = document.createElement('div');
  element.className = 'wx-slot';
  element.dataset.wxSlot = name;
  return element;
}

const isSlot = (element: Element): boolean => element.hasAttribute('data-wx-slot');

/** The page's sections: the children of `main`, or of the one wrapper it holds. */
function sectionsOf(main: HTMLElement): { parent: HTMLElement; sections: Element[] } {
  let parent = main;
  for (let depth = 0; depth < MAX_DEPTH; depth += 1) {
    const children = [...parent.children].filter((child) => !isSlot(child));
    if (children.length !== 1 || !(children[0] instanceof HTMLElement)) return { parent, sections: children };
    parent = children[0];
  }
  return { parent, sections: [...parent.children].filter((child) => !isSlot(child)) };
}

/**
 * Adds the three slots once; a page with no `<main>`, or a middle with fewer
 * than two sections, goes without. Undone as the page is left, so the page is
 * then exactly as it was built.
 */
export function addPageSlots(): Disposer {
  const main = document.querySelector<HTMLElement>('main#main') ?? document.querySelector<HTMLElement>('main');
  if (!main || main.querySelector('[data-wx-slot="PAGE_TOP"]')) return () => undefined;
  const { parent, sections } = sectionsOf(main);
  const added = [slot('PAGE_TOP'), slot('PAGE_BOTTOM')];
  main.prepend(added[0]);
  main.append(added[1]);
  if (sections.length >= 2) {
    added.push(slot('PAGE_MIDDLE'));
    parent.insertBefore(added[2], sections[Math.ceil(sections.length / 2)]);
  }
  return () => {
    for (const one of added) one.remove();
  };
}

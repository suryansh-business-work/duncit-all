/**
 * A header's row of links that never runs out of room: the links that do not
 * fit move into a "More" menu, and come back as the window widens.
 *
 * Root: `[data-header-links]` (HeaderLinks.astro). Its width is given by the
 * header around it, never by its own links, so moving them cannot resize it.
 */
import { claimRoot } from './dom';

const part = (root: HTMLElement, name: string): HTMLElement => root.querySelector(`[data-header-links-${name}]`) as HTMLElement;

export function mount(root: HTMLElement): void {
  if (!claimRoot(root)) return;
  const row = part(root, 'row');
  const more = part(root, 'more');
  const toggle = part(root, 'toggle');
  const menu = part(root, 'menu');
  const items = [...row.children];

  const setOpen = (open: boolean) => {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };

  const layout = () => {
    setOpen(false);
    row.append(...items);
    more.hidden = true;
    if (row.offsetWidth <= root.clientWidth) return;
    more.hidden = false;
    for (let i = items.length - 1; i >= 0 && row.offsetWidth + more.offsetWidth > root.clientWidth; i -= 1) {
      menu.prepend(items[i]);
    }
  };

  toggle.addEventListener('click', () => setOpen(menu.hidden));
  // A link to a part of this page leaves the page open behind the menu.
  menu.addEventListener('click', () => setOpen(false));
  more.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || menu.hidden) return;
    setOpen(false);
    toggle.focus();
  });
  more.addEventListener('focusout', (event) => {
    if (!more.contains(event.relatedTarget as Node | null)) setOpen(false);
  });
  document.addEventListener('click', (event) => {
    if (!more.contains(event.target as Node)) setOpen(false);
  });

  // Fires once on observe, and whenever the header gives the row more or less room.
  new ResizeObserver(layout).observe(root);
  // The web font arrives after the first measure, and changes every width.
  document.fonts.addEventListener('loadingdone', layout);
}

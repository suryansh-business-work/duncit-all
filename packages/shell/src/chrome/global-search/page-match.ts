import type { SearchItem } from '../../types';
import { matchPages } from '@duncit/utils';
import type { ManifestPage, PageOption } from './types';

export { matchPages };

/** The console's own menu, every level deep, as pages of the console the person is in. */
export function currentPages(items: readonly SearchItem[]): PageOption[] {
  return items.map((item): PageOption => ({
    kind: 'page',
    id: `here:${item.to}`,
    label: item.label,
    section: item.section,
    path: item.to,
    portal: null,
    keywords: item.keywords,
  }));
}

/** Pages of other consoles the person can open, with the address each opens at. */
export function otherPages(manifest: readonly ManifestPage[], portals: ReadonlyMap<string, { name: string; url: string }>, current: string, translate: (page: ManifestPage) => string): PageOption[] {
  return manifest.flatMap((page) => {
    const portal = portals.get(page.portal);
    if (!portal || page.portal === current) return [];
    return [
      {
        kind: 'page' as const,
        id: `${page.portal}:${page.path}`,
        label: translate(page),
        section: page.section,
        path: page.path,
        portal: page.portal,
        portalName: portal.name,
        url: `${portal.url.replace(/\/+$/, '')}${page.path}`,
        keywords: page.keywords,
      },
    ];
  });
}

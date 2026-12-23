import { CRM_NAV, type NavItem, type NavTarget } from '@/navigation/crmNav';

/** One page of the CRM app's menu, at any depth, as the header search lists it. */
export interface AppPage {
  key: string;
  label: string;
  /** The menu path above it (`Leads › Settings`), as the portal's search shows. */
  section?: string;
  /** What the matcher also reads: the page's key, like the portal's address. */
  path: string;
  target: NavTarget;
}

/**
 * Every page of the app's menu that opens something, all levels deep — the
 * same pages the CRM portal's header search lists for the CRM sidebar.
 */
export function appPages(
  t: (key: string) => string,
  items: readonly NavItem[] = CRM_NAV,
  trail: readonly string[] = [],
): AppPage[] {
  return items.flatMap((item) => {
    const label = t(item.labelKey);
    const own: AppPage[] = item.target
      ? [
          {
            key: item.key,
            label,
            section: trail.length > 0 ? trail.join(' › ') : undefined,
            path: item.key,
            target: item.target,
          },
        ]
      : [];
    return [...own, ...appPages(t, item.children ?? [], [...trail, label])];
  });
}

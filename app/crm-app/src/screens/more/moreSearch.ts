import type { IconName } from '@/components/mobile/EmptyState';
import type { AnyIcon } from '@/components/mobile/Glyph';
import type { Translate } from '@/i18n/fallback';
import { CRM_NAV, type NavItem, type NavTarget } from '@/navigation/crmNav';
import type { TabParamList } from '@/navigation/types';

/** One page the More tab's search can find. */
export interface MorePage {
  key: string;
  title: string;
  /** The group it sits in, matched on and shown under the title, as in the portal's search. */
  section?: string;
  icon: IconName | AnyIcon;
  /** Where it goes: a sidebar page, a bottom tab, or a page of the app itself. */
  target?: NavTarget;
  tab?: keyof TabParamList;
  open?: () => void;
}

/** The bottom tabs the portal's sidebar does not name (Reminders is one of its pages). */
const tabPages = (t: Translate): MorePage[] => [
  { key: 'tab-home', title: t('crmApp.tabs.home'), icon: 'home', tab: 'Home' },
  { key: 'tab-leads', title: t('crmApp.tabs.leads'), icon: 'groups', tab: 'Leads' },
  { key: 'tab-dialer', title: t('crmApp.tabs.dialer'), icon: 'dialpad', tab: 'Dialer' },
];

/** Every page of the portal's sidebar with the group just above it. */
const navPages = (t: Translate, items: readonly NavItem[], section?: string): MorePage[] =>
  items.flatMap((item): MorePage[] => {
    const title = t(item.labelKey);
    if (item.children) return navPages(t, item.children, title);
    return [{ key: item.key, title, section, icon: item.icon, target: item.target }];
  });

/** Everything that can be searched: the sidebar's pages, the tabs, and the app's own pages. */
export const searchablePages = (t: Translate, appPages: readonly MorePage[]): MorePage[] => [
  ...navPages(t, CRM_NAV),
  ...tabPages(t),
  ...appPages,
];

/** The pages whose name or group holds every word typed, in the reader's own language. */
export function findPages(pages: readonly MorePage[], term: string): MorePage[] {
  const words = term.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return pages.filter((page) => {
    const text = `${page.title} ${page.section ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

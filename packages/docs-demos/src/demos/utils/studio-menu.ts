import { flattenCatalogue, MWEB_BUNDLE, STUDIO_MENU_BUNDLE } from '@duncit/i18n';
import {
  STUDIO_SHARED_SECTIONS,
  searchStudio,
  studioMenuSections,
  studioOptionsFor,
  studioSearchEntries,
  type PartnerStudioMode,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface StudioMenuMock {
  /** The studio that is open: VENUE, HOST, CLUB or ECOMM. */
  studio: PartnerStudioMode;
  /** What the person typed into the Studio search. */
  query: string;
  autoPods: boolean;
  /** App flags switched off in Admin, e.g. app_studio_venue_banners — hidden in the apps only. */
  appFlagsOff: string[];
}

const COPY: Record<string, string> = { ...flattenCatalogue(MWEB_BUNDLE), ...flattenCatalogue(STUDIO_MENU_BUNDLE) };
const t = (key: string) => COPY[key] ?? key;
const ROLES = ['HOST', 'VENUE_OWNER', 'CLUB_ADMIN', 'ECOMM_MANAGER'];

export const studioMenuDemos: PackageDemo[] = [
  defineDemo<StudioMenuMock>({
    id: 'studio-menu',
    title: 'studio-options + studio-search — one grouped Studio menu and one search for every surface',
    note:
      'Change studio and the groups change (Venue: Venues, Pods, Requests, Food, Finance). Type payout, dishes, holiday, poster, gig or draft and the synonyms find their pages, the open studio first. Put an app flag in appFlagsOff (e.g. app_studio_venue_banners) and the apps drop that option and its search result; the Partner console never passes flags. The Partner sidebar, its All options page and both apps draw exactly these sections and list exactly these results.',
    mock: { studio: 'VENUE', query: 'payout', autoPods: true, appFlagsOff: [] },
    compute: ({ studio, query, autoPods, appFlagsOff }) => {
      const appFlags = appFlagsOff.map((key) => ({ key, enabled: false }));
      const options = studioOptionsFor(studio, ROLES, { autoPods, appFlags });
      const entries = studioSearchEntries(['VENUE', 'HOST', 'ECOMM', 'CLUB'], ROLES, { autoPods, appFlags, current: studio });
      return {
        sections: studioMenuSections(studio, options).map((section) => ({
          group: section.labelKey ? t(section.labelKey) : '(top row)',
          rows: section.items.map((item) => t(item.labelKey)),
        })),
        everyStudioEndsWith: STUDIO_SHARED_SECTIONS.map((section) => t(section.labelKey ?? section.key)),
        results: searchStudio(entries, query, t).map(
          (entry) => `${t(entry.item.labelKey)} · ${entry.mode ? t(`studioMenu.studio.${entry.mode}`) : t('studioMenu.studio.shared')}`,
        ),
      };
    },
  }),
];

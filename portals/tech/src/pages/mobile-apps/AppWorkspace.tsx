import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Box, Skeleton, Stack } from '@mui/material';
import { useSetBreadcrumbs, useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, type DuncitTabItem } from '@duncit/tabs';
import { QueryGuard } from '@duncit/ui';
import WorkspaceHeader from './WorkspaceHeader';
import InstalledVersions from './installs';
import AppOverview from './overview/AppOverview';
import PlatformSectionView from './platform/PlatformSectionView';
import SettingsSectionView from './settings/SettingsSectionView';
import {
  APP_OF_SLUG,
  APP_TABS,
  appPath,
  MOBILE_APPS_PATH,
  PLATFORM_OF_TAB,
  sectionsOf,
  type AppSlug,
  type AppTab,
  type PlatformSection,
  type SettingsSection,
} from './apps';
import { MOBILE_APPS, type MobileApp } from './queries';

const TAB_KEY: Record<AppTab, string> = {
  overview: 'techMobile.tabOverview',
  android: 'techMobile.android',
  ios: 'techMobile.ios',
  installs: 'techMobile.tabInstalls',
  settings: 'techMobile.tabSettings',
};

const SECTION_KEY: Record<string, string> = {
  builds: 'techMobile.sectionBuilds',
  testing: 'techMobile.sectionTesting',
  testflight: 'techMobile.sectionTestFlight',
  releases: 'techMobile.sectionReleases',
  'store-listing': 'techMobile.sectionStoreListing',
  general: 'techMobile.settingsGeneral',
  environment: 'techMobile.settingsEnvironment',
  credentials: 'techMobile.settingsCredentials',
  signing: 'techMobile.settingsSigning',
  distribution: 'techMobile.settingsDistribution',
  notifications: 'techMobile.settingsNotifications',
  audit: 'techMobile.settingsAudit',
};

interface Place {
  slug: AppSlug;
  tab: AppTab;
  section: string;
}

function SectionBody({ app, place }: Readonly<{ app: MobileApp; place: Place }>) {
  if (place.tab === 'overview') return <AppOverview app={app} />;
  if (place.tab === 'installs') return <InstalledVersions key={place.slug} app={app} />;
  // Keyed by application and section: the two apps render the same shapes, so
  // without a key one app's rows and form state would carry into the other's.
  if (place.tab === 'settings') {
    return <SettingsSectionView key={`${place.slug}:${place.section}`} app={app} section={place.section as SettingsSection} />;
  }
  return (
    <PlatformSectionView
      key={`${place.slug}:${place.tab}:${place.section}`}
      app={app}
      platform={PLATFORM_OF_TAB[place.tab]}
      section={place.section as PlatformSection}
    />
  );
}

/** The tab strips and the page under them, for one application. */
function Workspace({ app, place }: Readonly<{ app: MobileApp; place: Place }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { slug, tab, section } = place;
  const tabItems = useMemo<DuncitTabItem<AppTab>[]>(
    () => APP_TABS.map((value) => ({ value, label: t(TAB_KEY[value]), testId: `mobile-app-tab-${value}` })),
    [t]
  );
  const sectionItems = useMemo<DuncitTabItem<string>[]>(
    () => sectionsOf(tab).map((value) => ({ value, label: t(SECTION_KEY[value]), testId: `mobile-app-section-${value}` })),
    [tab, t]
  );
  useSetBreadcrumbs([
    { label: app.name, to: appPath(slug) },
    { label: t(TAB_KEY[tab]) },
    ...(section ? [{ label: t(SECTION_KEY[section]) }] : []),
  ]);

  return (
    <Stack spacing={2} data-testid={`mobile-app-${slug}`}>
      <WorkspaceHeader app={app} pathname={location.pathname} />
      <DuncitTabs
        items={tabItems}
        value={tab}
        onChange={(next) => navigate(appPath(slug, next, sectionsOf(next)[0]))}
        idPrefix="mobile-app"
        aria-label={t('techMobile.tabsLabel', { vars: { app: app.name } })}
      />
      <Box {...tabPanelProps('mobile-app', tab)}>
        <Stack spacing={2}>
          {section && (
            <DuncitTabs
              items={sectionItems}
              value={section}
              onChange={(next) => navigate(appPath(slug, tab, next))}
              variant="scrollable"
              searchable={false}
              aria-label={t('techMobile.sectionsLabel', { vars: { app: app.name, tab: t(TAB_KEY[tab]) } })}
            />
          )}
          <SectionBody app={app} place={place} />
        </Stack>
      </Box>
    </Stack>
  );
}

/** Where the address points, or where it should have: an unknown part opens the nearest page that exists. */
function usePlace(): Place | string {
  const params = useParams();
  const slug = params.slug as AppSlug;
  if (!APP_OF_SLUG[slug]) return MOBILE_APPS_PATH;
  const tab = (params.tab ?? '') as AppTab;
  if (!APP_TABS.includes(tab)) return appPath(slug);
  const sections = sectionsOf(tab);
  const section = params.section ?? '';
  if (sections.length === 0) return section ? appPath(slug) : { slug, tab, section: '' };
  return sections.includes(section) ? { slug, tab, section } : appPath(slug, tab, sections[0]);
}

/**
 * One application's workspace: Overview, Android, iOS, Installed versions and Settings. The same
 * layout for both, addressed by path so every page can be linked and reloaded.
 * Route: /mobile-apps/:slug/:tab?/:section?
 */
export default function AppWorkspacePage() {
  const place = usePlace();
  const { data, loading, error } = useQuery(MOBILE_APPS, { fetchPolicy: 'cache-and-network' });
  if (typeof place === 'string') return <Navigate to={place} replace />;
  const app = data?.mobileApps.find((row) => row.app === APP_OF_SLUG[place.slug]);
  return (
    <QueryGuard loading={loading && !app} error={error} notFound={!app} skeleton={<Skeleton height={320} />}>
      {() => app && <Workspace app={app} place={place} />}
    </QueryGuard>
  );
}

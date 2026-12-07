import type { AppBuildApp, AppBuildPlatform } from './queries';

type Translate = (key: string) => string;

/** The i18n keys of each application's App Builds headings (the member app's predate the split). */
const HEADING_KEYS: Record<AppBuildApp, Record<AppBuildPlatform, { title: string; subtitle: string }>> = {
  DUNCIT: {
    ANDROID: { title: 'tech.appBuilds.androidTitle', subtitle: 'tech.appBuilds.androidSubtitle' },
    IOS: { title: 'tech.appBuilds.iosTitle', subtitle: 'tech.appBuilds.iosSubtitle' },
  },
  CRM: {
    ANDROID: { title: 'tech.appBuilds.crmTitle', subtitle: 'tech.appBuilds.crmSubtitle' },
    IOS: { title: 'tech.appBuilds.crmIosTitle', subtitle: 'tech.appBuilds.crmIosSubtitle' },
  },
  VENUE: {
    ANDROID: { title: 'tech.appBuilds.venueTitle', subtitle: 'tech.appBuilds.venueSubtitle' },
    IOS: { title: 'tech.appBuilds.venueIosTitle', subtitle: 'tech.appBuilds.venueIosSubtitle' },
  },
};

/** The title and subtitle of one App Builds table: per platform, and per application. */
export function appBuildsHeading(t: Translate, platform: AppBuildPlatform, app: AppBuildApp) {
  const keys = HEADING_KEYS[app][platform];
  return { title: t(keys.title), subtitle: t(keys.subtitle) };
}

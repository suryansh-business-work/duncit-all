import { appEntry } from '../mobile-apps/apps';
import type { AppBuildApp, AppBuildPlatform } from './queries';

type Translate = (key: string, options?: { vars: Record<string, string> }) => string;

type HeadingKeys = Record<AppBuildPlatform, { title: string; subtitle: string }>;

/** The member app's and Duncit CRM's own headings (the member app's predate the split). */
const OWN_HEADING_KEYS: Partial<Record<AppBuildApp, HeadingKeys>> = {
  DUNCIT: {
    ANDROID: { title: 'tech.appBuilds.androidTitle', subtitle: 'tech.appBuilds.androidSubtitle' },
    IOS: { title: 'tech.appBuilds.iosTitle', subtitle: 'tech.appBuilds.iosSubtitle' },
  },
  CRM: {
    ANDROID: { title: 'tech.appBuilds.crmTitle', subtitle: 'tech.appBuilds.crmSubtitle' },
    IOS: { title: 'tech.appBuilds.crmIosTitle', subtitle: 'tech.appBuilds.crmIosSubtitle' },
  },
};

/** Every studio app shares one heading, with its own name in it. */
const STUDIO_HEADING_KEYS: HeadingKeys = {
  ANDROID: { title: 'tech.appBuilds.studioTitle', subtitle: 'tech.appBuilds.studioSubtitle' },
  IOS: { title: 'tech.appBuilds.studioIosTitle', subtitle: 'tech.appBuilds.studioIosSubtitle' },
};

/** The title and subtitle of one App Builds table: per platform, and per application. */
export function appBuildsHeading(t: Translate, platform: AppBuildPlatform, app: AppBuildApp) {
  const keys = (OWN_HEADING_KEYS[app] ?? STUDIO_HEADING_KEYS)[platform];
  const vars = { app: t(appEntry(app).labelKey) };
  return { title: t(keys.title, { vars }), subtitle: t(keys.subtitle, { vars }) };
}

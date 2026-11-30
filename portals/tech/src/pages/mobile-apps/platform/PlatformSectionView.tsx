import AppBuildsPage from '../../app-builds';
import StoreListingPage from '../../app-builds/store-listing';
import type { PlatformSection } from '../apps';
import type { AppBuildPlatform } from '../../app-builds/queries';
import type { MobileApp } from '../queries';
import PlatformReleases from './PlatformReleases';
import PlayTesting from './PlayTesting';
import TestFlightPanel from './TestFlightPanel';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
  section: PlatformSection;
}

/** Builds, testing, releases or the store listing of one application on one platform. */
export default function PlatformSectionView({ app, platform, section }: Readonly<Props>) {
  switch (section) {
    case 'builds':
      return <AppBuildsPage platform={platform} app={app.app} />;
    case 'testing':
      return <PlayTesting app={app} />;
    case 'testflight':
      return <TestFlightPanel app={app} />;
    case 'releases':
      return <PlatformReleases app={app} platform={platform} />;
    default:
      return <StoreListingPage app={app} platform={platform} />;
  }
}

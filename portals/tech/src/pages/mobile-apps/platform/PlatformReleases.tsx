import { useMemo } from 'react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import ReleasesPanel from '../../app-builds/releases/ReleasesPanel';
import type { AppBuildPlatform } from '../../app-builds/queries';
import type { MobileApp } from '../queries';
import PreflightButton from '../checklist/PreflightButton';
import CustomAppGuide from '../release/CustomAppGuide';
import ReleaseHistory from './ReleaseHistory';

type View = 'store' | 'history';

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
}

/** What the store says about every version now, and every push this server made — each its own view. */
export default function PlatformReleases({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<View>[]>(
    () => [
      { value: 'store', label: t('techMobile.releasesStore'), testId: 'releases-view-store' },
      { value: 'history', label: t('techMobile.historyTitle'), testId: 'releases-view-history' },
    ],
    [t]
  );
  const tabs = useTabParam<View>({ items, fallback: 'store', param: 'view' });
  const store = platform === 'IOS' ? 'APP_STORE' : 'GOOGLE_PLAY';
  return (
    <Stack spacing={2}>
      {platform === 'IOS' && <CustomAppGuide app={app} />}
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <PreflightButton app={app} platform={platform} />
      </Stack>
      <DuncitTabs {...tabs} aria-label={t('techMobile.releasesViews')} />
      {tabs.value === 'store' ? <ReleasesPanel app={app} store={store} /> : <ReleaseHistory app={app} platform={platform} />}
    </Stack>
  );
}

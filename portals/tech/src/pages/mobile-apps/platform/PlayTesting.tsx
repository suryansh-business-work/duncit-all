import { useQuery } from '@apollo/client/react';
import { Alert, Link, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import ReleasesTable from '../../app-builds/releases/ReleasesTable';
import { STORE_RELEASES, type StoreReleasePage } from '../../app-builds/releases/queries';
import type { MobileApp, ReleasePreflight } from '../queries';
import PushToTesting from './PushToTesting';

const PRODUCTION = 'production';
/** Google's name for the closed testing track. */
const CLOSED = 'alpha';

/** The testing tracks to offer: internal always, closed only when the store has one. */
const targetsOf = (page: StoreReleasePage): ReleasePreflight['target'][] =>
  page.tracks.includes(CLOSED) ? ['PLAY_INTERNAL', 'PLAY_CLOSED'] : ['PLAY_INTERNAL'];

/** Google Play testing for one application: send a build to testers, and what each track holds now. */
export default function PlayTesting({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const query = useQuery<{ storeReleases: StoreReleasePage }>(STORE_RELEASES, {
    variables: { store: 'GOOGLE_PLAY', app: app.app },
    fetchPolicy: 'network-only',
  });
  if (query.error) return <Alert severity="error">{parseApiError(query.error)}</Alert>;
  const page = query.data?.storeReleases;
  if (!page) return <Skeleton height={320} data-testid="testing-loading" />;
  return (
    <Stack spacing={2} data-testid="play-testing">
      {app.audience === 'ORGANIZATION' && (
        <Alert severity="info">
          {t('techMobile.testingOrganizationOnly')}{' '}
          <Link href="https://support.google.com/work/android/answer/9495634" target="_blank" rel="noreferrer">
            {t('techMobile.guideGooglePrivateApps')}
          </Link>
        </Alert>
      )}
      {!page.configured && <Alert severity="warning">{t('techMobile.storeNotConfiguredHint')}</Alert>}
      {page.error && <Alert severity="error">{page.error}</Alert>}
      <PushToTesting app={app} platform="ANDROID" targets={targetsOf(page)} onPushed={() => query.refetch()} />
      <Typography variant="subtitle1" component="h2">
        {t('techMobile.testingTracks')}
      </Typography>
      <ReleasesTable
        store="GOOGLE_PLAY"
        app={app.app}
        rows={page.rows.filter((row) => row.track !== PRODUCTION)}
        ariaLabel={t('techMobile.testingTracks')}
      />
    </Stack>
  );
}

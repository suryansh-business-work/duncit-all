import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { APP_BUILD_SETTINGS, type AppBuildSettings } from '../../app-builds/queries';
import { CiCredentialsCard } from '../../app-builds/settings';
import { AUDIENCE_KEY, DISTRIBUTION_KEY } from '../labels';
import type { MobileApp } from '../queries';
import OwnershipCard from './OwnershipCard';
import WebsiteScreensCard from './WebsiteScreensCard';

/** What the application is, the CI credential its builds report with, and what only the member app has. */
export default function GeneralSettings({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ appBuildSettings: AppBuildSettings }>(APP_BUILD_SETTINGS, {
    variables: { app: app.app },
    fetchPolicy: 'cache-and-network',
  });
  // The website screens and old-record ownership are the member app's alone, public as Venue Studio is too.
  const isMemberApp = app.app === 'DUNCIT';
  const none = t('techMobile.none');
  return (
    <Stack spacing={2}>
      <Card data-testid="app-identity">
        <CardContent>
          <Stack spacing={0.75}>
            <Typography variant="subtitle1" component="h2">
              {t('techMobile.identityTitle')}
            </Typography>
            <InfoRow variant="split" label={t('techMobile.factApplication')} value={app.name} />
            <InfoRow variant="split" label={t('techMobile.audience')} value={t(AUDIENCE_KEY[app.audience])} />
            <InfoRow variant="split" label={t('techMobile.packageName')} value={app.android.identifier || none} />
            <InfoRow variant="split" label={t('techMobile.bundleId')} value={app.ios.identifier || none} />
            <InfoRow variant="split" label={t('techMobile.androidDistribution')} value={t(DISTRIBUTION_KEY[app.android.distribution])} />
            <InfoRow variant="split" label={t('techMobile.iosDistribution')} value={t(DISTRIBUTION_KEY[app.ios.distribution])} />
          </Stack>
        </CardContent>
      </Card>
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {data && <CiCredentialsCard settings={data.appBuildSettings} />}
      {isMemberApp && <WebsiteScreensCard />}
      {isMemberApp && <OwnershipCard />}
    </Stack>
  );
}

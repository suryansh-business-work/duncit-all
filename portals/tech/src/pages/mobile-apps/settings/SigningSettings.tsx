import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { APP_BUILD_SETTINGS, type AppBuildSettings } from '../../app-builds/queries';
import { AppStoreCard } from '../../app-builds/settings';
import { MOBILE_APP_CONFIG, type MobileApp, type MobileConfigItem } from '../queries';
import ConfigItemList from './ConfigItemList';
import { useOpenEnvironment } from './ConfigSettings';

/** The upload key Android builds are signed with: where it is kept, and the certificate it was last seen as. */
function AndroidSigning({ app, items }: Readonly<{ app: MobileApp; items: MobileConfigItem[] }>) {
  const { t } = useTranslation();
  const openEnvironment = useOpenEnvironment();
  const { signing_fingerprint: fingerprint, signing_fingerprint_build_no: buildNo } = app.android;
  return (
    <Card data-testid="signing-android">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2">
            {t('techMobile.signingAndroid')}
          </Typography>
          {fingerprint ? (
            <Alert severity="success">{t('techMobile.signingSeen', { vars: { build: buildNo } })}</Alert>
          ) : (
            <Alert severity="info">{t('techMobile.signingNotSeen')}</Alert>
          )}
          <InfoRow
            variant="split"
            label={t('techMobile.signingFingerprint')}
            value={fingerprint || t('techMobile.none')}
            valueSx={{ fontFamily: 'monospace', wordBreak: 'break-all' }}
          />
          <InfoRow variant="split" label={t('techMobile.playAppSigning')} value={t('techMobile.playAppSigningHint')} />
          <ConfigItemList items={items} onOpen={openEnvironment} />
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Signing — the Android upload key's references and the iOS identity this application signs with. */
export default function SigningSettings({ app }: Readonly<{ app: MobileApp }>) {
  const config = useQuery(MOBILE_APP_CONFIG, { variables: { app: app.app }, fetchPolicy: 'cache-and-network' });
  const settings = useQuery<{ appBuildSettings: AppBuildSettings }>(APP_BUILD_SETTINGS, {
    variables: { app: app.app },
    fetchPolicy: 'cache-and-network',
  });
  const error = config.error ?? settings.error;
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!config.data || !settings.data) return <Skeleton height={320} data-testid="signing-loading" />;
  return (
    <Stack spacing={2}>
      <AndroidSigning app={app} items={config.data.mobileAppConfig.filter((item) => item.kind === 'CODE_SIGNING')} />
      <AppStoreCard app={app.app} settings={settings.data.appBuildSettings} onGenerated={settings.refetch} />
    </Stack>
  );
}

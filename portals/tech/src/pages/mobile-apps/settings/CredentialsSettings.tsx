import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { MOBILE_APP_CONFIG, MOBILE_APPS, TEST_MOBILE_CONNECTION, type MobileApp, type MobileAppPlatform, type MobileConfigItem } from '../queries';
import ConfigItemList from './ConfigItemList';
import { useOpenEnvironment } from './ConfigSettings';

interface CardProps {
  app: MobileApp;
  platform: MobileAppPlatform;
  items: MobileConfigItem[];
}

/** The store's answer to the last test, or that nobody has asked it yet. */
function ConnectionAlert({ platform }: Readonly<{ platform: MobileAppPlatform }>) {
  const { t } = useTranslation();
  if (!platform.connection_checked_at) return <Alert severity="info">{t('techMobile.connectionNever')}</Alert>;
  return (
    <Alert severity={platform.connection_ok ? 'success' : 'error'}>
      {platform.connection_message}{' '}
      {t('techMobile.connectionBy', { vars: { by: platform.connection_checked_by, when: formatDateTime(platform.connection_checked_at) } })}
    </Alert>
  );
}

/** One store's credentials for one application: what is referenced, and whether the store accepts it. */
function StoreCredentials({ app, platform, items }: Readonly<CardProps>) {
  const { t } = useTranslation();
  const openEnvironment = useOpenEnvironment();
  const [test, { loading }] = useMutation(TEST_MOBILE_CONNECTION, { refetchQueries: [MOBILE_APPS] });
  const android = platform.platform === 'ANDROID';

  const onTest = async () => {
    try {
      const res = await test({ variables: { app: app.app, platform: platform.platform } });
      const result = res.data?.testMobileConnection;
      if (result?.ok) notifySuccess(result.message);
      else notifyError(result?.message ?? t('techMobile.storeFailed'));
    } catch (err) {
      notifyError(parseApiError(err));
    }
  };

  return (
    <Card data-testid={`credentials-${platform.platform.toLowerCase()}`}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="subtitle1" component="h2">
            {t(android ? 'techMobile.credentialsAndroid' : 'techMobile.credentialsIos')}
          </Typography>
          <InfoRow variant="split" label={t(android ? 'techMobile.packageName' : 'techMobile.bundleId')} value={platform.identifier || t('techMobile.none')} />
          {platform.shared_account && <Alert severity="info">{t('techMobile.sharedAccount')}</Alert>}
          <ConnectionAlert platform={platform} />
          <ConfigItemList items={items} onOpen={openEnvironment} />
          <Box>
            <DuncitButton variant="contained" loading={loading} disabled={!platform.store_configured} onClick={onTest}>
              {t('techMobile.testConnection')}
            </DuncitButton>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

/** Credentials — each store's own card, for this application only. */
export default function CredentialsSettings({ app }: Readonly<{ app: MobileApp }>) {
  const { data, error } = useQuery(MOBILE_APP_CONFIG, { variables: { app: app.app }, fetchPolicy: 'cache-and-network' });
  if (error) return <Alert severity="error">{parseApiError(error)}</Alert>;
  if (!data) return <Skeleton height={320} data-testid="credentials-loading" />;
  const items = data.mobileAppConfig.filter((item) => item.kind === 'STORE_CREDENTIAL');
  return (
    <Stack spacing={2}>
      {[app.android, app.ios].map((platform) => (
        <StoreCredentials
          key={platform.platform}
          app={app}
          platform={platform}
          items={items.filter((item) => item.platform === platform.platform)}
        />
      ))}
    </Stack>
  );
}

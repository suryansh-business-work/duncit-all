import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { MobileApp } from '../../queries';
import PlatformDistribution from './PlatformDistribution';

/** Who may install the application. The public one has nothing to set; the private one, organization access per store. */
export default function DistributionSettings({ app }: Readonly<{ app: MobileApp }>) {
  const { t } = useTranslation();
  if (app.audience === 'PUBLIC') {
    return (
      <Alert severity="info" data-testid="distribution-public">
        {t('techMobile.distributionPublicHint', { vars: { app: app.name } })}
      </Alert>
    );
  }
  return (
    <Stack spacing={2}>
      <PlatformDistribution app={app} platform="ANDROID" />
      <PlatformDistribution app={app} platform="IOS" />
    </Stack>
  );
}

import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import AccountsPanel from './accounts/AccountsPanel';
import BrowsePanel from './browse/BrowsePanel';
import { DRIVE_TABS, type DriveTab } from './copy';
import DiagnosticsPanel from './diagnostics/DiagnosticsPanel';
import IdentityBanner from './IdentityBanner';
import InsightsPanel from './insights/InsightsPanel';
import { GOOGLE_DRIVE_STATUS, type DriveStatus } from './queries';
import { drivePowers, type DrivePowers } from './roles';

/** What a tab shows. */
function Panel({ tab, powers, status }: Readonly<{ tab: DriveTab; powers: DrivePowers; status: DriveStatus | null }>) {
  switch (tab) {
    case 'accounts':
      return <AccountsPanel powers={powers} status={status} />;
    case 'insights':
      return <InsightsPanel />;
    case 'diagnostics':
      return <DiagnosticsPanel />;
    default:
      return <BrowsePanel powers={powers} />;
  }
}

/**
 * Marketing › Create › Google Drive: everything the connected Google account
 * (or, without one, the service account) can open — browsed, searched,
 * shared and copied into the Media Library — plus its accounts, what is in
 * it and why it does or does not work. The tab is in the address.
 */
export default function GoogleDrivePage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const powers = drivePowers(user?.roles);
  const statusQuery = useQuery<{ googleDriveStatus: DriveStatus }>(GOOGLE_DRIVE_STATUS, { fetchPolicy: 'cache-and-network', skip: !powers.read });
  const status = statusQuery.data?.googleDriveStatus ?? null;
  const items = useMemo<DuncitTabItem<DriveTab>[]>(() => DRIVE_TABS.map((tab) => ({ value: tab.value, label: t(tab.label), testId: `drive-tab-${tab.value}` })), [t]);
  const tabs = useTabParam({ items, fallback: 'browse' as DriveTab });

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="google-drive-page">
      <PageHeader title={t('marketing.googleDrive.title')} subtitle={t('marketing.googleDrive.subtitle')} />
      {powers.read ? (
        <>
          <IdentityBanner status={status} error={statusQuery.error} onOpenAccounts={() => tabs.onChange('accounts')} />
          <DuncitTabs {...tabs} idPrefix="google-drive" variant="scrollable" scrollButtons="auto" />
          <Box {...tabPanelProps('google-drive', tabs.value)}>
            <Panel tab={tabs.value} powers={powers} status={status} />
          </Box>
        </>
      ) : (
        <Alert severity="info" data-testid="drive-no-access">
          {t('marketing.googleDrive.noAccess')}
        </Alert>
      )}
    </Stack>
  );
}

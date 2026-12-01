import { useMemo } from 'react';
import { Box, Stack } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import ApplicationsPanel from './applications';
import GeneralPanel from './general';

type TabKey = 'general' | 'applications';

/** Simulator Settings: how it behaves for everyone, and the applications it can open. */
export default function SettingsPage() {
  const { t } = useTranslation();
  const items = useMemo(
    () => [
      { value: 'general' as TabKey, label: t('simulatorAdmin.settings.tabGeneral') },
      { value: 'applications' as TabKey, label: t('simulatorAdmin.settings.tabApplications') },
    ],
    [t],
  );
  const tabs = useTabParam<TabKey>({ items, fallback: 'general' });
  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.settings')} subtitle={t('simulatorAdmin.settings.subtitle')} />
      <DuncitTabs {...tabs} idPrefix="simulator-settings" />
      <Box {...tabPanelProps('simulator-settings', tabs.value)}>{tabs.value === 'general' ? <GeneralPanel /> : <ApplicationsPanel />}</Box>
    </Stack>
  );
}

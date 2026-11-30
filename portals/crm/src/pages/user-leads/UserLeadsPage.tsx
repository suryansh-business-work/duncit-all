import { useCallback, useState } from 'react';
import { Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import WaOpsButtons from '../../components/wa-shared/WaOpsButtons';
import BroadcastsTab from './broadcasts/BroadcastsTab';
import LeadsTab from './leads/LeadsTab';
import LeadStatsBar from './LeadStatsBar';
import ListsTab from './lists/ListsTab';

type Tab = 'leads' | 'lists' | 'broadcasts';
const PREFIX = 'wa-leads';

/** WhatsApp Leads: the leads themselves, the lists they are grouped in, and the bulk sends to them. */
export default function UserLeadsPage() {
  const { t } = useTranslation();
  const [reloadKey, setReloadKey] = useState(0);
  const onChanged = useCallback(() => setReloadKey((key) => key + 1), []);
  const tabs = useTabParam<Tab>({
    items: [
      { value: 'leads', label: t('crmWaLeads.page.tabLeads') },
      { value: 'lists', label: t('crmWaLeads.page.tabLists') },
      { value: 'broadcasts', label: t('crmWaLeads.page.tabBroadcasts') },
    ],
    fallback: 'leads',
  });

  return (
    <Stack spacing={2} data-testid="wa-leads-page">
      <PageHeader title={t('shell.nav.whatsappLeads')} subtitle={t('crmWaLeads.page.subtitle')} titleWeight={800} actions={<WaOpsButtons />} />
      <LeadStatsBar reloadKey={reloadKey} />
      <DuncitTabs {...tabs} idPrefix={PREFIX} aria-label={t('crmWaLeads.page.tabsLabel')} />
      <Box {...tabPanelProps(PREFIX, tabs.value)}>
        {tabs.value === 'leads' && <LeadsTab onChanged={onChanged} />}
        {tabs.value === 'lists' && <ListsTab />}
        {tabs.value === 'broadcasts' && <BroadcastsTab />}
      </Box>
    </Stack>
  );
}

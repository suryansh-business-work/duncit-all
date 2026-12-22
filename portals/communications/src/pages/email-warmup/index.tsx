import { useMemo, type ComponentType } from 'react';
import { Stack } from '@mui/material';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import DashboardTab from './DashboardTab';
import DomainsTab from './DomainsTab';
import LogsTab from './LogsTab';
import MailboxesTab from './MailboxesTab';
import WarmupSettingsTab from './settings';

type WarmupTab = 'dashboard' | 'mailboxes' | 'logs' | 'domains' | 'settings';

const PANELS: Record<WarmupTab, ComponentType> = {
  dashboard: DashboardTab,
  mailboxes: MailboxesTab,
  logs: LogsTab,
  domains: DomainsTab,
  settings: WarmupSettingsTab,
};

/**
 * Communications › Email › Warm-up. Company Gmail mailboxes (and Duncit's SMTP
 * sender) send each other AI-written mail on a slow ramp; the receiving
 * mailboxes open it, take it out of Spam, mark it important and answer some,
 * which is what teaches Gmail the senders are wanted. The tab is in the URL
 * (`?selectedtab=`), so Google's connect round trip lands back on Mailboxes.
 */
export default function EmailWarmupPage() {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<WarmupTab>[]>(
    () => (Object.keys(PANELS) as WarmupTab[]).map((value) => ({ value, label: t(`emailWarmup.tab.${value}`) })),
    [t]
  );
  const tabs = useTabParam<WarmupTab>({ items, fallback: 'dashboard' });
  const Panel = PANELS[tabs.value];
  return (
    <Stack spacing={2}>
      <PageHeader title={t('emailWarmup.title')} subtitle={t('emailWarmup.subtitle')} />
      <DuncitTabs {...tabs} aria-label={t('emailWarmup.tabsLabel')} />
      <Panel />
    </Stack>
  );
}

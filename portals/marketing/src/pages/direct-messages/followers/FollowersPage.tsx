import { useCallback, useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, LinearProgress, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader, type PortalTourStep } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { Translate } from '@duncit/shell';
import RunsGuide from '../../activity-page/RunsGuide';
import { canManageChats } from '../roles';
import AccountCards from './accounts/AccountCards';
import FollowersTab from './list/FollowersTab';
import MessageLog from './logs/MessageLog';
import ReadLog from './logs/ReadLog';
import { SOCIAL_FOLLOWERS_SETUP, type SocialFollowersSetup } from './queries';
import SettingsTab from './settings/SettingsTab';

type Tab = 'list' | 'messages' | 'reads' | 'settings';

const TOUR_ID = 'marketing.followers';
/** How often the page looks whether a running update has ended. */
const READING_POLL_MS = 5_000;

const tabItems = (t: Translate): DuncitTabItem<Tab>[] => [
  { value: 'list', label: t('marketing.followers.tabList') },
  { value: 'messages', label: t('marketing.followers.tabMessages') },
  { value: 'reads', label: t('marketing.followers.tabReads') },
  { value: 'settings', label: t('marketing.followers.tabSettings') },
];

const tourSteps = (t: Translate): PortalTourStep[] => [
  { anchor: 'follower-accounts', title: t('marketing.followers.tourAccountsTitle'), body: t('marketing.followers.tourAccountsBody') },
  { anchor: 'follower-list', title: t('marketing.followers.tourListTitle'), body: t('marketing.followers.tourListBody') },
];

/**
 * Marketing → Direct Messages → Followers: who follows each account, by
 * network, and messages to them, one by one or several, with the log of every
 * message and every update of a list. `?selectedtab=` picks the tab, `?network=`
 * the network.
 */
export default function FollowersPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const tabs = useTabParam<Tab>({ items: tabItems(t), fallback: 'list' });
  const { data, loading, error, refetch, startPolling, stopPolling } = useQuery<SocialFollowersSetup>(SOCIAL_FOLLOWERS_SETUP, { fetchPolicy: 'cache-and-network' });
  const manages = canManageChats(user?.roles);
  const accounts = data?.socialFollowerAccounts;
  const settings = data?.socialFollowerSettings;
  const reading = accounts?.some((account) => account.reading) ?? false;

  useEffect(() => {
    if (!reading) return undefined;
    startPolling(READING_POLL_MS);
    return stopPolling;
  }, [reading, startPolling, stopPolling]);

  const refresh = useCallback(() => {
    refetch().catch((err: unknown) => notify(parseApiError(err), 'error'));
  }, [refetch]);
  // A list that ended its update is another list: the tables read again.
  const version = (accounts ?? []).map((account) => account.last_read?.finished_at ?? '').join('|');

  return (
    <Stack spacing={2} sx={{ p: 2 }} data-testid="followers-page">
      <PageHeader title={t('marketing.followers.title')} subtitle={t('marketing.followers.subtitle')} />
      <RunsGuide
        id={TOUR_ID}
        summary={t('marketing.followers.introSummary')}
        steps={[t('marketing.followers.introStep1'), t('marketing.followers.introStep2'), t('marketing.followers.introStep3')]}
        tour={tourSteps(t)}
      />
      {loading && !data && <LinearProgress aria-label={t('marketing.followers.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      <DuncitTabs {...tabs} idPrefix="followers" variant="scrollable" scrollButtons="auto" />
      {accounts && settings && (
        <Box {...tabPanelProps('followers', tabs.value)}>
          {tabs.value === 'list' && (
            <Stack spacing={2}>
              <AccountCards accounts={accounts} canManage={manages} onChanged={refresh} />
              <FollowersTab accounts={accounts} settings={settings} canManage={manages} version={version} onChanged={refresh} />
            </Stack>
          )}
          {tabs.value === 'messages' && <MessageLog accounts={accounts} />}
          {tabs.value === 'reads' && <ReadLog accounts={accounts} version={version} />}
          {tabs.value === 'settings' && <SettingsTab settings={settings} canEdit={manages} onSaved={refresh} />}
        </Box>
      )}
    </Stack>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import { formatCount } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { KpiGrid, type Kpi } from '@/components/KpiGrid';
import { TabBar } from '@/components/TabBar';
import { USER_LEADS_TABS, type UserLeadsTab } from '@/features/wa-leads/tabs';
import { useLeadsView } from '@/features/wa-leads/viewStore';
import { useWaOps } from '@/features/wa/useWaOps';
import { CrmAppUserLeadStatsDocument } from '@/graphql/userLeads';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { AppStackParamList } from '@/navigation/types';
import { WaOpsBar } from '@/screens/wa/WaOpsBar';
import { BroadcastsTab } from './broadcasts/BroadcastsTab';
import { LeadsTab } from './leads/LeadsTab';
import { ListsTab } from './lists/ListsTab';

const NO_VARS = {};
const TAB_LABEL: Record<UserLeadsTab, string> = {
  leads: 'crmWaLeads.page.tabLeads',
  lists: 'crmWaLeads.page.tabLists',
  broadcasts: 'crmWaLeads.page.tabBroadcasts',
};

interface Stats {
  total_leads: number;
  total_communities: number;
  total_groups: number;
  total_contacts: number;
}

const kpis = (t: Translate, s: Stats): Kpi[] => [
  {
    key: 'leads',
    label: t('crmApp.userLeads.leads'),
    value: formatCount(s.total_leads),
    icon: 'person-search',
    tone: 'accentText',
  },
  {
    key: 'communities',
    label: t('crmApp.userLeads.communities'),
    value: formatCount(s.total_communities),
    icon: 'groups',
    tone: 'info',
  },
  {
    key: 'groups',
    label: t('crmApp.userLeads.groups'),
    value: formatCount(s.total_groups),
    icon: 'diversity-3',
    tone: 'success',
  },
  {
    key: 'contacts',
    label: t('crmApp.userLeads.contacts'),
    value: formatCount(s.total_contacts),
    icon: 'contacts',
    tone: 'warning',
  },
];

/**
 * CRM › User Leads › WhatsApp Leads — the portal page on the phone: the leads
 * with their filters and bulk actions, the saved lists, and the bulk sends.
 */
export function UserLeadsScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'UserLeads'>>();
  const asked = params?.tab;
  const [tab, setTab] = useState<string>(asked ?? 'leads');
  const ops = useWaOps();
  const stats = useGqlQuery(CrmAppUserLeadStatsDocument, NO_VARS);
  const { refetch } = stats;
  const refetchStats = useCallback(
    () => fireAndForget(refetch(), logs.crmApp, 'crm-app/UserLeads', 'stats'),
    [refetch],
  );
  useEffect(() => {
    if (asked) setTab(asked);
  }, [asked]);
  useEffect(() => {
    fireAndForget(useLeadsView.getState().restore(), logs.crmApp, 'crm-app/UserLeads', 'restore');
  }, []);

  const top = (
    <YStack gap="$3">
      <Text color="$muted">{t('crmWaLeads.page.subtitle')}</Text>
      <WaOpsBar ops={ops} />
      <TabBar
        tabs={USER_LEADS_TABS.map((key) => ({ key, label: t(TAB_LABEL[key]) }))}
        active={tab}
        onChange={setTab}
        testID="user-leads-tab"
      />
      {stats.data ? <KpiGrid items={kpis(t, stats.data.waLeadStats)} /> : null}
    </YStack>
  );

  return (
    <YStack flex={1} backgroundColor="$background">
      {tab === 'leads' ? <LeadsTab top={top} onChanged={refetchStats} /> : null}
      {tab === 'lists' ? (
        <ListsTab
          top={top}
          onOpen={() => setTab('leads')}
          onSend={(list) =>
            navigation.navigate('WaBulkSend', {
              selection: { all_matching: true, query: { list_id: list.id } },
              count: list.leads_count,
            })
          }
        />
      ) : null}
      {tab === 'broadcasts' ? <BroadcastsTab top={top} /> : null}
    </YStack>
  );
}

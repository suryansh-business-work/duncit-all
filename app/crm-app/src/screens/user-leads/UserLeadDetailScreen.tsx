import { useCallback, useLayoutEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { YStack } from 'tamagui';
import { waPersonName } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { StateView } from '@/components/StateView';
import { TabBar } from '@/components/TabBar';
import { MOBILE } from '@/constants/design';
import { isOptedOut, type LeadDetail } from '@/features/wa-leads/leadRules';
import type { LeadInsight } from '@/features/wa-leads/types';
import { reasonText } from '@/features/wa/reasonText';
import { useWaAction } from '@/features/wa/useWaAction';
import { CrmAppUserLeadDocument, CrmAppUserLeadInsightDocument } from '@/graphql/userLeads';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useReturnFocus } from '@/hooks/useReturnFocus';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { CampaignsPane } from '@/screens/campaigns/CampaignsPane';
import { SocialChats } from '@/screens/lead/tabs/chats/SocialChats';
import { WaChat } from '@/screens/wa/chat/WaChat';
import { gqlRequest } from '@/services/graphql.client';
import { EditTab } from './detail/EditTab';
import { InsightTab } from './detail/InsightTab';
import { LeadActions } from './detail/LeadActions';
import { OverviewTab } from './detail/OverviewTab';

const SCOPE = 'crm-app/UserLeadDetail';
const CHATS_CONTENT = { padding: MOBILE.gutter };
const TABS = [
  { key: 'overview', labelKey: 'crmWaLeads.detail.tabOverview' },
  { key: 'messages', labelKey: 'crmWaLeads.detail.messages' },
  { key: 'insight', labelKey: 'crmWaLeads.detail.tabInsight' },
  { key: 'campaigns', labelKey: 'crm.common.campaigns' },
  { key: 'edit', labelKey: 'shell.common.edit' },
  { key: 'chats', labelKey: 'socialChats.tab' },
] as const;

/** What AI reads in one lead's messages, kept while the lead is open. */
function useInsight(leadId: string) {
  const { run, busy, error } = useWaAction('UserLeadInsight');
  const [insight, setInsight] = useState<LeadInsight | null>(null);
  const ask = () =>
    fireAndForget(
      run('ask', async () => {
        const { waAiLeadInsight } = await gqlRequest(CrmAppUserLeadInsightDocument, {
          id: leadId,
        });
        setInsight(waAiLeadInsight);
      }),
      logs.crmApp,
      SCOPE,
      'insight',
    );
  return { insight, busy: busy !== null, error, ask };
}

function LeadBody({ lead, onChanged }: Readonly<{ lead: LeadDetail; onChanged: () => void }>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [tab, setTab] = useState<string>('overview');
  const [draft, setDraft] = useState('');
  const ai = useInsight(lead.id);
  const name = waPersonName(lead, t('crmWa.common.hiddenNumber'));
  return (
    <YStack flex={1} backgroundColor="$background">
      <TabBar
        tabs={TABS.map(({ key, labelKey }) => ({ key, label: t(labelKey) }))}
        active={tab}
        onChange={setTab}
        testID="user-lead-tab"
      />
      {tab === 'overview' ? (
        <OverviewTab
          lead={lead}
          actions={
            <LeadActions
              lead={lead}
              onEdit={() => setTab('edit')}
              onDeleted={() => navigation.goBack()}
            />
          }
          onChanged={onChanged}
        />
      ) : null}
      {tab === 'messages' ? (
        <WaChat
          phone={lead.phone}
          name={name}
          leadId={lead.id}
          blockedReason={isOptedOut(lead) ? reasonText(t, 'OPTED_OUT') : null}
          initialText={draft || undefined}
        />
      ) : null}
      {tab === 'insight' ? (
        <InsightTab
          insight={ai.insight}
          busy={ai.busy}
          error={ai.error}
          onAsk={ai.ask}
          onUse={(text) => {
            setDraft(text);
            setTab('messages');
          }}
        />
      ) : null}
      {tab === 'campaigns' ? (
        <CampaignsPane person={{ lead_type: 'WA_USER_LEAD', lead_id: lead.id }} />
      ) : null}
      {tab === 'edit' ? <EditTab lead={lead} onChanged={onChanged} /> : null}
      {tab === 'chats' ? (
        <ScrollView contentContainerStyle={CHATS_CONTENT}>
          <SocialChats subject="WA_LEAD" id={lead.id} />
        </ScrollView>
      ) : null}
    </YStack>
  );
}

/**
 * One WhatsApp lead — the portal's lead page: who they are, their messages,
 * what AI reads in them, and everything that can be changed.
 */
export function UserLeadDetailScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'UserLeadDetail'>>();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppUserLeadDocument,
    { id: params.id },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const reload = useCallback(
    () => fireAndForget(refetch(), logs.crmApp, SCOPE, 'refetch'),
    [refetch],
  );
  // Back from changing the number.
  useReturnFocus(reload);
  const lead = data?.waUserLead ?? null;

  useLayoutEffect(() => {
    navigation.setOptions({ title: t('crm.userLeads.whatsappLead') });
  }, [navigation, t]);

  if (!lead) {
    const gone = !loading && !error && data ? t('crmWaLeads.detail.notFound') : null;
    return <StateView loading={loading && !data} error={error ?? gone} onRetry={refetch} />;
  }
  return <LeadBody key={lead.id} lead={lead} onChanged={reload} />;
}

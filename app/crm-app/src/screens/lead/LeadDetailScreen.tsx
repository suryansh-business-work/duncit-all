import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, YStack, useTheme } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { IconButton } from '@/components/mobile/IconButton';
import { StateView } from '@/components/StateView';
import { TabBar } from '@/components/TabBar';
import { MOBILE } from '@/constants/design';
import { trackLeadViewed } from '@/features/analytics/crmEvents';
import { isLeadKind, type LeadKind } from '@/features/leads/leadKinds';
import { useLead } from '@/features/leads/useLead';
import { RefreshSignal, useRefreshSignal } from '@/hooks/refreshSignal';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { LeadOverviewTab } from './LeadOverviewTab';
import { leadPaneFor, leadTabLabel, leadTabsFor } from './leadTabs';
import { useLeadTemplateValues } from './tabs/AskAiLeadValues';
import { LeadContactActions } from './tabs/contacts/LeadContactActions';

const SCOPE = 'crm-app/LeadDetailScreen';
/** The kind line scrolls away; the tab row (child 1) stays pinned under the header. */
const STICKY_TABS = [1];

interface Props {
  kind: LeadKind;
  id: string;
  /** What the page was opened with: a new link to a tab of a lead already open switches to it. */
  opened: Readonly<{ tab?: string }>;
}

function LeadDetail({ kind, id, opened }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [tab, setTab] = useState<string>(opened.tab ?? 'overview');
  const [leadValues, setLeadValues] = useState<Readonly<Record<string, string>>>();
  const { lead, loading, error, refetch } = useLead(kind, id, t('crmApp.common.loadFailed'));
  const reload = useCallback(() => {
    fireAndForget(refetch(), logs.crmApp, SCOPE, 'refetch');
  }, [refetch]);
  const [signal, refreshTab] = useRefreshSignal();
  const shown = useRef(false);
  useEffect(() => trackLeadViewed(kind, id), [kind, id]);

  useEffect(() => {
    if (opened.tab) setTab(opened.tab);
  }, [opened]);
  // Back from Add note / Add reminder / Edit: the card and the open tab are read
  // again, so the change is there. The first time, they are only just loading.
  useFocusEffect(
    useCallback(() => {
      reload();
      if (shown.current) refreshTab();
      shown.current = true;
    }, [reload, refreshTab]),
  );
  useLayoutEffect(() => {
    if (!lead) return;
    navigation.setOptions({
      title: lead.name,
      headerRight: () => (
        <IconButton
          icon={{ name: 'edit' }}
          label={t('crmApp.editor.edit')}
          color={theme.onPrimary?.val}
          onPress={() => navigation.navigate('LeadEditor', { kind, id })}
          testID="lead-edit"
        />
      ),
    });
  }, [lead, navigation, t, theme.onPrimary?.val, kind, id]);

  const Pane = leadPaneFor(kind, tab);
  const active = Pane ? tab : 'overview';
  // The composers are filled from the lead on every tab, so a page opened on a
  // tab other than Overview reads it too (Overview and Ask AI read their own).
  const templateValues = useLeadTemplateValues({
    kind,
    id,
    lead,
    leadValues,
    skip: active === 'overview' || active === 'ask-ai',
    signal,
  });

  if (!lead) {
    return <StateView loading={loading || !error} error={error ?? null} onRetry={refetch} />;
  }
  const props = { kind, id, lead, onChanged: reload };
  // The header already carries the lead's name; this line says what kind it is.
  const kindLine = (
    <Text color="$muted" paddingHorizontal="$4" paddingTop="$3" testID="lead-kind">
      {t(`crmApp.kind.${kind}`)}
    </Text>
  );
  const tabBar = (
    <YStack backgroundColor="$background" paddingHorizontal="$4">
      <TabBar
        tabs={leadTabsFor(kind).map((key) => ({ key, label: leadTabLabel(key, t, lead) }))}
        active={active}
        onChange={setTab}
        testID="lead-tab"
      />
    </YStack>
  );
  // Ask AI is a chat: the header stays, the conversation scrolls on its own and
  // its question box is pinned at the bottom with the keyboard (ChatLayout).
  if (Pane && active === 'ask-ai') {
    return (
      <YStack flex={1} backgroundColor="$background">
        {kindLine}
        {tabBar}
        <RefreshSignal.Provider value={signal}>
          <Pane {...props} leadValues={leadValues} />
        </RefreshSignal.Provider>
      </YStack>
    );
  }
  return (
    <YStack flex={1} backgroundColor="$background">
      <ScrollView
        stickyHeaderIndices={STICKY_TABS}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: MOBILE.gutter }}
      >
        {kindLine}
        {tabBar}
        <YStack padding="$4" gap="$3">
          <RefreshSignal.Provider value={signal}>
            {Pane ? (
              <Pane {...props} leadValues={templateValues} />
            ) : (
              <LeadOverviewTab {...props} onOpenTab={setTab} onLeadValues={setLeadValues} />
            )}
          </RefreshSignal.Provider>
        </YStack>
      </ScrollView>
      {/* Every tab but Ask AI (its composer sits there) keeps the actions under the thumb. */}
      <LeadContactActions
        kind={kind}
        id={id}
        name={lead.name}
        lead={lead}
        leadValues={templateValues}
        onAddNote={() => navigation.navigate('AddNote', { kind, id, name: lead.name })}
        onAddReminder={() => navigation.navigate('AddReminder', { kind, id, name: lead.name })}
      />
    </YStack>
  );
}

/** A lead, opened from a list, search, a reminder, the dialer, the caller ID card or a link to one of its tabs. */
export function LeadDetailScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'LeadDetail'>>();
  // The deep link carries the kind as text; anything the API does not know is "not found".
  if (!isLeadKind(params.kind) || !params.id)
    return <StateView error={t('crmApp.lead.notFound')} />;
  return <LeadDetail kind={params.kind} id={params.id} opened={params} />;
}

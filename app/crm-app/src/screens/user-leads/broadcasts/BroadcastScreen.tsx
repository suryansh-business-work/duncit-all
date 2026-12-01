import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList } from 'react-native';
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';
import { WA_OPS_POLL_MS, waBroadcastStatusView } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import { recipientColumns } from '@/features/wa-leads/columns';
import type { BroadcastRowData } from '@/features/wa-leads/types';
import { useRecipients } from '@/features/wa-leads/useBroadcasts';
import { useWaOps } from '@/features/wa/useWaOps';
import { CrmAppWaBroadcastDocument } from '@/graphql/waBroadcasts';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { usePoll } from '@/hooks/usePoll';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { CodeChip } from '@/screens/wa/CodeChip';
import { EnumChips } from '@/screens/wa/EnumChips';
import { WaListControls } from '@/screens/wa/WaListControls';
import { WaOpsBar } from '@/screens/wa/WaOpsBar';
import { BroadcastActions } from './BroadcastActions';
import { BroadcastSummary } from './BroadcastSummary';
import { RecipientRow } from './RecipientRow';

const SCOPE = 'crm-app/WaBroadcast';

/** Moves with every recipient that is settled, so the people are read again only when it changed. */
const settledOf = (b: BroadcastRowData): number => b.sent + b.failed + b.skipped + b.replied;

type Created = AppStackParamList['WaBroadcast']['created'];
const CREATED_KEY: Record<NonNullable<Created>, string> = {
  started: 'crmWaLeads.send.started',
  drafted: 'crmWaLeads.send.drafted',
};

interface BodyProps {
  broadcast: BroadcastRowData;
  /** Set when it was made a moment ago. */
  created: Created;
  onChanged: (next: BroadcastRowData) => void;
}

function BroadcastBody({ broadcast, created, onChanged }: Readonly<BodyProps>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const ops = useWaOps();
  const recipients = useRecipients(broadcast.id);
  const { list, controls } = recipients;
  const columns = useMemo(() => recipientColumns(t), [t]);
  const { refresh } = list;
  const reload = useCallback(
    () => fireAndForget(refresh(), logs.crmApp, SCOPE, 'recipients'),
    [refresh],
  );
  const settled = settledOf(broadcast);
  const lastSettled = useRef(settled);
  useEffect(() => {
    if (lastSettled.current === settled) return;
    lastSettled.current = settled;
    reload();
  }, [settled, reload]);
  const openLead = useCallback(
    (id: string) => navigation.navigate('UserLeadDetail', { id }),
    [navigation],
  );
  return (
    <FlatList
      style={{ flex: 1 }}
      data={list.rows}
      keyExtractor={(row) => row.id}
      onEndReached={list.loadMore}
      onEndReachedThreshold={0.4}
      refreshing={false}
      onRefresh={reload}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: MOBILE.gutter, gap: 8 }}
      testID="wa-recipients"
      ListHeaderComponent={
        <YStack gap="$3" marginBottom="$2">
          <XStack gap="$2" alignItems="center">
            <Text flex={1} fontSize="$7" fontWeight="800" role="heading">
              {broadcast.name}
            </Text>
            <CodeChip view={waBroadcastStatusView(broadcast.status)} testID="wa-broadcast-chip" />
          </XStack>
          <WaOpsBar ops={ops} />
          {ops.stopped && broadcast.status !== 'DONE' ? (
            <StatusBox tone="danger" message={t('crmWaLeads.send.stopped')} />
          ) : null}
          <BroadcastActions
            broadcast={broadcast}
            stopped={ops.stopped}
            notice={created ? t(CREATED_KEY[created]) : undefined}
            onChanged={onChanged}
          />
          <BroadcastSummary broadcast={broadcast} />
          <Text fontSize="$6" fontWeight="800" role="heading">
            {t('crmWaLeads.broadcast.recipients')}
          </Text>
          <EnumChips
            controls={controls}
            field={columns.find((column) => column.field === 'status')}
            testID="wa-recipients-status"
          />
          <WaListControls
            id="crm-wa-recipients"
            label={t('crmWaLeads.broadcast.recipients')}
            columns={columns}
            state={recipients}
            searchPlaceholder={t('crmWaLeads.broadcast.searchRecipients')}
            testID="wa-recipients"
          />
        </YStack>
      }
      renderItem={({ item }) => <RecipientRow row={item} onOpen={openLead} />}
      ListEmptyComponent={
        <StateView
          loading={list.loading}
          error={list.error}
          empty={t('crmWaLeads.broadcast.noRecipients')}
          onRetry={reload}
        />
      }
      ListFooterComponent={
        list.rows.length > 0 && list.loading ? <StateView loading inline /> : null
      }
    />
  );
}

/** One bulk send: its message, how far it is, what can be done with it, and everyone it covers. */
export function BroadcastScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'WaBroadcast'>>();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppWaBroadcastDocument,
    { id: params.id },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  // An action's own answer shows at once; the next read replaces it.
  const [changed, setChanged] = useState<BroadcastRowData | null>(null);
  useEffect(() => setChanged(null), [data]);
  const broadcast = changed ?? data?.waBroadcast ?? null;
  usePoll(refetch, WA_OPS_POLL_MS, broadcast?.status === 'RUNNING', SCOPE);

  if (!broadcast) {
    const gone = !loading && !error && data ? t('crmWaLeads.broadcast.notFound') : null;
    return (
      <YStack flex={1} padding="$4" backgroundColor="$background">
        <StateView loading={loading && !data} error={error ?? gone} onRetry={refetch} />
      </YStack>
    );
  }
  return (
    <YStack flex={1} backgroundColor="$background">
      <BroadcastBody broadcast={broadcast} created={params.created} onChanged={setChanged} />
    </YStack>
  );
}

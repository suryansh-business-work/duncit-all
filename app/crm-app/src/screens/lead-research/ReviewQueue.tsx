import { useMemo } from 'react';
import { FlatList } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ListControls, useServerList } from '@/components/list-controls';
import { StateView } from '@/components/StateView';
import { ListToolsButton, useRowTicks } from '@/features/list-tools';
import type { TableQueryInput } from '@/generated/graphql/graphql';
import { CrmAppLeadCandidatesDocument } from '@/graphql/leadResearch';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { ApprovalOutcomes } from './ApprovalOutcomes';
import { candidateColumns, candidateFields } from './candidateFields';
import { CandidateRow } from './CandidateRow';
import { DecisionDialogs } from './DecisionDialogs';
import { QueueBulkBar } from './QueueBulkBar';
import { QueueStatusChips } from './QueueStatusChips';
import type { CandidateRowData } from './research.types';
import { useCandidateActions } from './useCandidateActions';

const SCOPE = 'crm-app/ReviewQueue';
const NEWEST_FIRST = { field: 'created_at', dir: 'desc' } as const;

const fetchCandidates = async (query: TableQueryInput) => {
  const { crmLeadCandidatesTable } = await gqlRequest(CrmAppLeadCandidatesDocument, { query });
  return { rows: crmLeadCandidatesTable.rows, total: crmLeadCandidatesTable.total };
};

interface Props {
  /** A discovery the queue is narrowed to (from Discoveries › Show candidates). */
  jobId: string | null;
  onClearJob: () => void;
}

/**
 * The review queue: every researched candidate with its Quality Score,
 * searched, filtered and sorted on the server. A row opens the candidate;
 * ticked rows can be added to the CRM or rejected together.
 */
export function ReviewQueue({ jobId, onClearJob }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const fields = useMemo(() => candidateFields(t), [t]);
  const columns = useMemo(() => candidateColumns(t), [t]);
  const pinned = useMemo(
    () => (jobId ? [{ field: 'job_id', op: 'eq' as const, value: jobId }] : []),
    [jobId],
  );
  const queue = useServerList<CandidateRowData>({
    id: 'crm-lead-candidates',
    label: t('crm.leadResearch.tabQueue'),
    table: 'crmLeadCandidatesTable',
    fetchRows: fetchCandidates,
    columns,
    defaultSort: NEWEST_FIRST,
    pinned,
    scope: SCOPE,
  });
  const { controls, reload } = queue;
  const ticks = useRowTicks(queue.viewKey);
  const actions = useCandidateActions(() => {
    ticks.clear();
    reload();
  });
  const ticked = queue.rows.filter((row) => ticks.has(row.id));

  return (
    <YStack flex={1}>
      <FlatList
        data={queue.rows}
        keyExtractor={(row) => row.id}
        onEndReached={queue.loadMore}
        onEndReachedThreshold={0.4}
        {...queue.pull}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        testID="review-queue"
        ListHeaderComponent={
          <YStack gap="$2" marginBottom="$2">
            {jobId ? (
              <XStack alignItems="center" gap="$2" testID="job-filter">
                <Text flex={1} color="$muted">
                  {t('crm.leadResearch.filteredByJob')}
                </Text>
                <DuncitButton
                  label={t('crm.leadResearch.showAllCandidates')}
                  onPress={onClearJob}
                  variant="ghost"
                  size="sm"
                  testID="job-filter-clear"
                />
              </XStack>
            ) : null}
            <ListControls
              fields={fields}
              controls={controls}
              searchPlaceholder={t('crm.leadResearch.queueSearch')}
              trailing={
                <ListToolsButton source={queue.source} onChanged={reload} testID="queue-tools" />
              }
              testID="queue"
            />
            <QueueStatusChips filters={controls.filters} onChange={controls.setFilters} />
            {actions.rejected === null ? null : (
              <Text color="$success" role="status" aria-live="polite" testID="queue-rejected">
                {t('crm.leadResearch.rejectedCount', { count: actions.rejected })}
              </Text>
            )}
            <ApprovalOutcomes results={actions.results} onDismiss={actions.clearResults} />
          </YStack>
        }
        renderItem={({ item }) => (
          <CandidateRow
            row={item}
            ticked={ticks.has(item.id)}
            onTick={() => ticks.toggle(item.id)}
            onOpen={() => navigation.navigate('Candidate', { id: item.id })}
          />
        )}
        ListEmptyComponent={
          <StateView
            loading={queue.loading}
            error={queue.error}
            empty={t('crm.leadResearch.queueEmpty')}
            onRetry={reload}
          />
        }
        ListFooterComponent={
          queue.rows.length > 0 ? (
            <StateView loading={queue.loading} error={queue.error} onRetry={reload} inline />
          ) : null
        }
      />
      <QueueBulkBar
        ticks={ticks}
        loadedIds={queue.rows.map((row) => row.id)}
        onApprove={() => actions.request('approve', ticked)}
        onReject={() => actions.request('reject', ticked)}
      />
      <DecisionDialogs actions={actions} />
    </YStack>
  );
}

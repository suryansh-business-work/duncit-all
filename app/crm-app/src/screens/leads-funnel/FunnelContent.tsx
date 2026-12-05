import { useMemo } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { Text, YStack, useTheme } from 'tamagui';

import { usePullRefresh } from '@/components/list-controls';
import { EmptyState } from '@/components/mobile/EmptyState';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { MOBILE } from '@/constants/design';
import {
  ALL_TYPES,
  type FunnelChoice,
  type FunnelFilters,
} from '@/features/leads-funnel/funnelFilters';
import { funnelTiles, truncatedAt, type FunnelData } from '@/features/leads-funnel/funnelTiles';
import { useFunnelInsights } from '@/features/leads-funnel/useFunnelInsights';
import { useLeadFunnel } from '@/features/leads-funnel/useLeadFunnel';
import { displayDateTime } from '@/features/reminders/reminderTime';
import type { CrmLeadFunnelInput } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { FunnelByType, FunnelLost, FunnelStageCards } from './FunnelBreakdown';
import { FunnelChart } from './FunnelChart';
import { FunnelInsightsCard } from './FunnelInsightsCard';
import { FunnelTiles } from './FunnelTiles';

/** The banners over a funnel that leaves something out: too many leads read, statuses that are no longer stages. */
function FunnelNotices({ funnel }: Readonly<{ funnel: FunnelData }>) {
  const { t } = useTranslation();
  const unstaged = funnel.totals.unstaged;
  return (
    <>
      {funnel.truncated ? (
        <StatusBox
          tone="warning"
          message={t('crmFunnel.funnel.truncated', { vars: { count: truncatedAt(funnel) } })}
          testID="funnel-truncated"
        />
      ) : null}
      {unstaged > 0 ? (
        <StatusBox
          tone="info"
          message={t('crmFunnel.funnel.unstaged', { count: unstaged })}
          testID="funnel-unstaged"
        />
      ) : null}
    </>
  );
}

/** A funnel with leads: tiles, the chart, AI insights, stage by stage, lost leads and (for All) each type. */
function FunnelBody({
  funnel,
  input,
  all,
}: Readonly<{ funnel: FunnelData; input: CrmLeadFunnelInput; all: boolean }>) {
  const { t } = useTranslation();
  const insights = useFunnelInsights(input, t('crmFunnel.ai.failed'));
  const tiles = useMemo(() => funnelTiles(t, funnel.totals), [t, funnel.totals]);
  return (
    <YStack gap="$3">
      <FunnelTiles tiles={tiles} />
      <FunnelChart stages={funnel.stages} bottleneck={funnel.bottleneck} />
      <FunnelInsightsCard
        insight={insights.insight}
        loading={insights.loading}
        error={insights.error}
        onAsk={insights.ask}
      />
      <FunnelStageCards stages={funnel.stages} />
      <FunnelLost lost={funnel.lost} />
      {all ? <FunnelByType types={funnel.by_type} /> : null}
    </YStack>
  );
}

/**
 * One lead type's funnel (or every type's) for the filters in use: loading,
 * a failed read with a retry, "no leads match", or the funnel — pulled down
 * to read again.
 */
export function FunnelContent({
  choice,
  filters,
}: Readonly<{ choice: FunnelChoice; filters: FunnelFilters }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { funnel, input, loading, error, refetch } = useLeadFunnel(
    choice,
    filters,
    t('crmFunnel.funnel.loadFailed'),
  );
  const pull = usePullRefresh(refetch, 'crm-app/LeadsFunnel');
  const empty = funnel?.totals.leads === 0;
  return (
    <ScrollView
      contentContainerStyle={{ padding: MOBILE.gutter, paddingTop: 0, gap: 12 }}
      refreshControl={<RefreshControl {...pull} tintColor={theme.accentText?.val} />}
      testID="funnel-scroll"
    >
      <Text color="$muted">{t('crmFunnel.funnel.subtitle')}</Text>
      {funnel ? null : <StateView loading={loading && !error} error={error} onRetry={refetch} />}
      {funnel && error ? <StatusBox tone="danger" message={error} testID="funnel-error" /> : null}
      {funnel ? (
        <Text color="$muted" fontSize="$2" testID="funnel-updated">
          {t('crmFunnel.common.updated', { vars: { time: displayDateTime(funnel.generated_at) } })}
        </Text>
      ) : null}
      {funnel ? <FunnelNotices funnel={funnel} /> : null}
      {funnel && empty ? (
        <EmptyState
          icon="filter-alt"
          title={t('crmFunnel.funnel.empty')}
          body={t('crmFunnel.funnel.emptyHint')}
          testID="funnel-empty"
        />
      ) : null}
      {funnel && !empty ? (
        <FunnelBody funnel={funnel} input={input} all={choice === ALL_TYPES} />
      ) : null}
    </ScrollView>
  );
}

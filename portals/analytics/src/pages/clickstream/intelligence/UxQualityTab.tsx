import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamUxScreen } from '@duncit/gql-types';
import { EM_DASH, type DuncitColumn } from '@duncit/table';
import { DistributionCard, SectionCard } from '@duncit/ui';
import { asCount, asShare, type Translate } from '../common/format';
import KpiGrid from '../common/KpiGrid';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_UX_QUALITY } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamUxScreen) => row.screen_name;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamUxScreen>> => [
  { field: 'screen_name', headerName: t('analytics.clickstream.col.screen'), type: 'text', flex: 1, minWidth: 180 },
  { field: 'score', headerName: t('analytics.clickstream.ux.score'), type: 'number', width: 110 },
  { field: 'views', headerName: t('analytics.clickstream.col.views'), type: 'number', width: 110, cellRenderer: (row) => asCount(row.views) },
  { field: 'confidence', headerName: t('analytics.clickstream.ux.confidence'), type: 'number', width: 130, cellRenderer: (row) => asShare(row.confidence) },
];

/** A 0–100 experience score per screen, and where frustration (rage, dead and error taps) concentrates. */
export default function UxQualityTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_UX_QUALITY, { variables: { filter } });
  const ux = data?.getClickstreamUxQuality;
  const frustration = data?.getClickstreamFrustrationAnalysis;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <QueryState loading={loading && !ux} error={error} onRetry={() => run(refetch(), 'UxQualityTab')} testId="clickstream-ux">
      {ux && frustration && (
        <Stack spacing={2} data-testid="clickstream-ux">
          <KpiGrid
            testId="clickstream-ux-kpis"
            tiles={[
              { id: 'overall', label: t('analytics.clickstream.ux.overall'), value: ux.overall ?? EM_DASH },
              { id: 'frustration', label: t('analytics.clickstream.kpi.frustration'), value: asCount(frustration.total) },
              { id: 'rage', label: t('analytics.clickstream.ux.rageRate'), value: asShare(frustration.rage_click_rate) },
            ]}
          />
          <SectionCard title={t('analytics.clickstream.ux.screens')}>
            <RowsTable tableId="clickstream-ux-screens" rows={ux.screens} columns={cols} getRowId={(row) => row.screen_name} searchOf={searchOf} ariaLabel={t('analytics.clickstream.ux.screens')} />
          </SectionCard>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
            <DistributionCard title={t('analytics.clickstream.ux.byKind')} buckets={frustration.by_kind} emptyText={t('analytics.clickstream.state.empty')} />
            <DistributionCard title={t('analytics.clickstream.ux.byScreen')} buckets={frustration.by_screen} emptyText={t('analytics.clickstream.state.empty')} />
            <DistributionCard title={t('analytics.clickstream.ux.byComponent')} buckets={frustration.by_component} emptyText={t('analytics.clickstream.state.empty')} />
          </Stack>
        </Stack>
      )}
    </QueryState>
  );
}

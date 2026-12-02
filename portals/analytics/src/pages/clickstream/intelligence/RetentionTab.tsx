import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { formatDay, useTranslation } from '@duncit/app-settings';
import type { AnalyticsGranularity, ClickstreamFilterInput, ProductCohortBasis } from '@duncit/gql-types';
import { DistributionCard, SectionCard } from '@duncit/ui';
import { cohortColumns, type CohortRow } from '../../product/retention/cohort-columns';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { CLICKSTREAM_RETENTION_COHORTS } from './queries';
import { run } from '../common/run';

const AVERAGE_ID = 'average';
const searchOf = (row: CohortRow) => row.cohort;

/** People coming back by cohort (the Product retention grid on Clickstream data), and the engagement segments. */
export default function RetentionTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [basis, setBasis] = useState<ProductCohortBasis>('FIRST_SEEN');
  const [granularity, setGranularity] = useState<AnalyticsGranularity>('WEEK');
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_RETENTION_COHORTS, { variables: { basis, granularity, filter } });
  const table = data?.getClickstreamRetentionCohorts;
  const segments = data?.getClickstreamCohorts;
  const rows = useMemo<CohortRow[]>(() => {
    if (!table) return [];
    const average = { id: AVERAGE_ID, cohort: AVERAGE_ID, size: table.rows.reduce((sum, row) => sum + row.size, 0), retained: table.average };
    return [average, ...table.rows.map((row) => ({ id: row.cohort, ...row }))];
  }, [table]);
  const columns = useMemo(
    () => cohortColumns(t, theme, table?.offsets ?? [], table?.granularity === 'DAY', (row) => (row.id === AVERAGE_ID ? t('analytics.product.retention.average') : formatDay(row.cohort))),
    [t, theme, table]
  );
  return (
    <Stack spacing={2} data-testid="clickstream-retention">
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <ToggleButtonGroup size="small" exclusive value={basis} onChange={(_e, next: ProductCohortBasis | null) => next && setBasis(next)} aria-label={t('analytics.product.retention.basis')}>
          <ToggleButton value="FIRST_SEEN">{t('analytics.product.retention.firstSeen')}</ToggleButton>
          <ToggleButton value="SIGNED_UP">{t('analytics.product.retention.signedUp')}</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={granularity} onChange={(_e, next: AnalyticsGranularity | null) => next && setGranularity(next)} aria-label={t('analytics.product.retention.granularity')}>
          <ToggleButton value="DAY">{t('analytics.product.retention.byDay')}</ToggleButton>
          <ToggleButton value="WEEK">{t('analytics.product.retention.byWeek')}</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      <QueryState loading={loading && !table} error={error} onRetry={() => run(refetch(), 'RetentionTab')} testId="clickstream-retention-grid">
        {table && segments && (
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
            <SectionCard title={t('analytics.clickstream.retention.cohorts')}>
              <RowsTable
                key={`${table.granularity}-${table.offsets.length}`}
                tableId={`clickstream-retention-${table.granularity.toLowerCase()}`}
                rows={rows}
                columns={columns}
                getRowId={(row) => row.id}
                searchOf={searchOf}
                ariaLabel={t('analytics.clickstream.retention.cohorts')}
              />
            </SectionCard>
            <DistributionCard title={t('analytics.clickstream.retention.segments')} buckets={segments.segments} emptyText={t('analytics.clickstream.state.empty')} />
          </Stack>
        )}
      </QueryState>
    </Stack>
  );
}

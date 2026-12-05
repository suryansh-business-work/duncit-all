import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { OPENWA_COVERAGE } from '../queries';
import { OPENWA_PATHS, useAction } from '../shared';
import CoverageFilterForm from './coverage-filter.form';
import { COVERAGE_FILTER_DEFAULTS, toCoverageFilter, type CoverageFilterValues } from './coverage-filter.types';
import CoverageBreakdown from './CoverageBreakdown';
import CoverageStages from './CoverageStages';
import CoverageTable from './CoverageTable';
import CoverageTotals from './CoverageTotals';
import LiveChecksCard from './LiveChecksCard';

/** Tech › OpenWA › Coverage: the capability matrix, the tool catalogue and the coverage report in one. */
export default function OpenWaCoveragePage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState(() => toCoverageFilter(COVERAGE_FILTER_DEFAULTS));
  const { data, previousData, loading, error, refetch } = useQuery(OPENWA_COVERAGE, { variables: { filter }, fetchPolicy: 'cache-and-network' });
  const coverage = (data ?? previousData)?.openwaCoverage;
  const { run } = useAction();
  const apply = (values: CoverageFilterValues) => setFilter(toCoverageFilter(values));
  return (
    <Stack spacing={2.5}>
      <PageHeader
        title={t('openwa.coverage.title')}
        subtitle={t('openwa.coverage.subtitle')}
        actions={
          <DuncitButton variant="outlined" component={RouterLink} to={OPENWA_PATHS.run}>
            {t('openwa.coverage.openRun')}
          </DuncitButton>
        }
      />
      <QueryGuard loading={loading && !coverage} error={coverage ? undefined : error} errorText={parseApiError(error)}>
        {coverage ? (
          <Stack spacing={2.5}>
            <CoverageStages coverage={coverage} />
            <CoverageTotals coverage={coverage} />
            <CoverageBreakdown coverage={coverage} />
            <LiveChecksCard
              onDone={() => fireAndForget(run('reload', () => refetch(), ''), logs.portal.tech, 'OpenWaCoverage', 'reload')}
            />
            <CoverageFilterForm areas={coverage.by_area.map((bucket) => bucket.key)} onApply={apply} />
            <Card variant="outlined">
              <CardContent>
                <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
                  {t('openwa.coverage.matrixCount', { vars: { count: coverage.returned, total: coverage.total } })}
                </Typography>
                <CoverageTable rows={coverage.rows} />
              </CardContent>
            </Card>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
